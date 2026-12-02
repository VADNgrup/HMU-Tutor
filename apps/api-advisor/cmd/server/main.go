package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"

	"hmu/api-advisor/config"
	"hmu/api-advisor/internal/agent"
	"hmu/api-advisor/internal/api"
	"hmu/api-advisor/internal/graph"
	"hmu/api-advisor/internal/kafka"
	"hmu/api-advisor/internal/retrieval"
	"hmu/api-advisor/internal/storage"
)

// @title HMU Advisor API
// @version 1.0
// @description API co van hoc tap va hoi dap lam sang
// @host localhost:8002
// @BasePath /api/v1

func main() {
	cfg := config.LoadConfig()

	gin.SetMode(cfg.GinMode)

	mongoStorage, err := storage.InitMongoDB(cfg.MongoURI, cfg.MongoDBName)
	if err != nil {
		log.Fatalf("Failed to initialize MongoDB: %v", err)
	}
	defer func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = mongoStorage.Client.Disconnect(ctx)
	}()

	retriever := retrieval.NewRetriever(mongoStorage)

	kgAgent, err := graph.NewKnowledgeGraphAgent(cfg.Neo4jURI, cfg.Neo4jUser, cfg.Neo4jPassword)
	if err != nil {
		log.Printf("Warning: Neo4j not connected: %v", err)
	} else {
		retriever.SetKnowledgeGraphAgent(kgAgent)
		defer func() {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			_ = kgAgent.Close(ctx)
		}()
	}

	clinicalAdvisor := agent.NewEngine(
		retriever,
		cfg.OpenAIBaseURL,
		cfg.OpenAIAPIKey,
		cfg.ModelName,
	)
	clinicalAdvisor.SetMongo(mongoStorage)

	moderator := agent.NewQuestionModerationAgent(
		cfg.OpenAIBaseURL,
		cfg.OpenAIAPIKey,
		cfg.ModelName,
	)
	moderator.SetMongo(mongoStorage)
	tutorRouter := agent.NewTutorRouter(
		cfg.OpenAIBaseURL,
		cfg.OpenAIAPIKey,
		cfg.ModelName,
	)
	answerVerifier := agent.NewAnswerVerifier(
		cfg.OpenAIBaseURL,
		cfg.OpenAIAPIKey,
		cfg.ModelName,
	)
	webAgent := agent.NewWebSearchAgent()
	mcpAgent := agent.NewMCPAgent()

	orchestrator := agent.NewOrchestratorAgent(
		moderator,
		tutorRouter,
		answerVerifier,
		kgAgent,
		retriever,
		webAgent,
		mcpAgent,
		clinicalAdvisor,
		mongoStorage,
	)

	var kafkaProd *kafka.Producer
	if cfg.KafkaBrokers != "" {
		kafkaProd = kafka.NewProducer([]string{cfg.KafkaBrokers})
		defer func() {
			_ = kafkaProd.Close()
		}()
	}

	router := api.NewRouter(retriever, clinicalAdvisor, orchestrator, mongoStorage, kafkaProd)

	addr := fmt.Sprintf(":%s", cfg.Port)
	log.Printf("api-advisor starting on port %s", cfg.Port)

	go func() {
		if err := router.Run(addr); err != nil {
			log.Fatalf("Server failed to run: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("Shutting down api-advisor...")
}
