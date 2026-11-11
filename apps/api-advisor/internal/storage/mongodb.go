package storage

import (
	"context"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

type MongoDB struct {
	Client    *mongo.Client
	Database  *mongo.Database
	Documents *mongo.Collection
	Chunks    *mongo.Collection
	Sessions  *mongo.Collection
	Messages  *mongo.Collection
}

type KnowledgeDocument struct {
	ID        string    `bson:"_id" json:"id"`
	Title     string    `bson:"title" json:"title"`
	FilePath  string    `bson:"file_path" json:"file_path"`
	FileType  string    `bson:"file_type" json:"file_type"`
	CreatedAt time.Time `bson:"created_at" json:"created_at"`
}

type KnowledgeChunk struct {
	ID           string    `bson:"_id" json:"id"`
	DocumentID   string    `bson:"document_id" json:"document_id"`
	ChunkIndex   int       `bson:"chunk_index" json:"chunk_index"`
	Content      string    `bson:"content" json:"content"`
	SectionTitle string    `bson:"section_title" json:"section_title"`
	PageNumber   int       `bson:"page_number" json:"page_number"`
	CreatedAt    time.Time `bson:"created_at" json:"created_at"`
}

type ChatSession struct {
	ID        string    `bson:"_id" json:"id"`
	UserID    string    `bson:"user_id" json:"user_id"`
	Title     string    `bson:"title" json:"title"`
	CreatedAt time.Time `bson:"created_at" json:"created_at"`
	UpdatedAt time.Time `bson:"updated_at" json:"updated_at"`
}

type ChatMessage struct {
	ID             string                 `bson:"_id" json:"id"`
	SessionID      string                 `bson:"session_id" json:"session_id"`
	UserID         string                 `bson:"user_id" json:"user_id"`
	Sender         string                 `bson:"sender" json:"sender"`
	Text           string                 `bson:"text" json:"text"`
	GraphRelations interface{}            `bson:"graph_relations,omitempty" json:"graph_relations,omitempty"`
	DatabaseChunks interface{}            `bson:"database_chunks,omitempty" json:"database_chunks,omitempty"`
	MCPFindings    interface{}            `bson:"mcp_findings,omitempty" json:"mcp_findings,omitempty"`
	CreatedAt      time.Time              `bson:"created_at" json:"created_at"`
}

func InitMongoDB(uri, dbName string) (*MongoDB, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	clientOpts := options.Client().ApplyURI(uri)
	client, err := mongo.Connect(ctx, clientOpts)
	if err != nil {
		return nil, err
	}

	if err := client.Ping(ctx, nil); err != nil {
		return nil, err
	}

	db := client.Database(dbName)
	docsColl := db.Collection("knowledge_documents")
	chunksColl := db.Collection("knowledge_chunks")
	sessionsColl := db.Collection("agent_sessions")
	messagesColl := db.Collection("agent_messages")

	indexModel := mongo.IndexModel{
		Keys: bson.D{
			{Key: "content", Value: "text"},
			{Key: "section_title", Value: "text"},
		},
	}
	_, _ = chunksColl.Indexes().CreateOne(ctx, indexModel)

	return &MongoDB{
		Client:    client,
		Database:  db,
		Documents: docsColl,
		Chunks:    chunksColl,
		Sessions:  sessionsColl,
		Messages:  messagesColl,
	}, nil
}
