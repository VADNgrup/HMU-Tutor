package api

import (
	"net/http"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"

	"hmu/api-advisor/internal/agent"
	"hmu/api-advisor/internal/retrieval"
	"hmu/api-advisor/internal/storage"
)

type Router struct {
	engine       *gin.Engine
	retriever    *retrieval.Retriever
	agentEngine  *agent.Engine
	orchestrator *agent.OrchestratorAgent
	mongo        *storage.MongoDB
}

func NewRouter(
	r *retrieval.Retriever,
	ae *agent.Engine,
	orch *agent.OrchestratorAgent,
	m *storage.MongoDB,
) *Router {
	router := gin.Default()

	corsConfig := cors.DefaultConfig()
	corsConfig.AllowAllOrigins = true
	corsConfig.AllowHeaders = []string{"Origin", "Content-Type", "Accept", "Authorization"}
	router.Use(cors.New(corsConfig))

	rt := &Router{
		engine:       router,
		retriever:    r,
		agentEngine:  ae,
		orchestrator: orch,
		mongo:        m,
	}

	rt.setupRoutes()
	return rt
}

func (r *Router) setupRoutes() {
	r.engine.GET("/healthz", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok", "service": "api-advisor"})
	})

	apiV1 := r.engine.Group("/api/v1")
	{
		apiV1.POST("/search", r.handleSearch)
		apiV1.POST("/agent/run", r.handleAgentRun)
		apiV1.POST("/orchestrator/consult", r.handleOrchestratorConsult)
		apiV1.GET("/documents", r.handleListDocuments)
	}
}

func (r *Router) handleSearch(c *gin.Context) {
	var req struct {
		Query string `json:"query" binding:"required"`
		Limit int    `json:"limit"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	results, err := r.retriever.Search(req.Query, req.Limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"query":   req.Query,
		"results": results,
		"count":   len(results),
	})
}

func (r *Router) handleAgentRun(c *gin.Context) {
	var req agent.ReasoningRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	res, err := r.agentEngine.RunClinicalReasoning(&req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (r *Router) handleOrchestratorConsult(c *gin.Context) {
	var req agent.MultiAgentConsultationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	res, err := r.orchestrator.Consult(&req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (r *Router) handleListDocuments(c *gin.Context) {
	ctx := c.Request.Context()
	cursor, err := r.mongo.Documents.Find(ctx, map[string]interface{}{})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer cursor.Close(ctx)

	var docs []storage.KnowledgeDocument
	if err := cursor.All(ctx, &docs); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"documents": docs,
		"count":     len(docs),
	})
}

func (r *Router) Run(addr string) error {
	return r.engine.Run(addr)
}
