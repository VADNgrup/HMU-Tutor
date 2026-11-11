package retrieval

import (
	"context"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo/options"

	"hmu/api-advisor/internal/storage"
)

type SearchResult struct {
	ChunkID       string  `json:"chunk_id"`
	DocumentID    string  `json:"document_id"`
	DocumentTitle string  `json:"document_title"`
	Content       string  `json:"content"`
	SectionTitle  string  `json:"section_title"`
	PageNumber    int     `json:"page_number"`
	Score         float64 `json:"score"`
}

type Retriever struct {
	mongo *storage.MongoDB
}

func NewRetriever(m *storage.MongoDB) *Retriever {
	return &Retriever{mongo: m}
}

func (r *Retriever) Search(query string, limit int) ([]SearchResult, error) {
	if limit <= 0 {
		limit = 5
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	filter := bson.M{
		"$text": bson.M{"$search": query},
	}

	opts := options.Find().
		SetLimit(int64(limit)).
		SetProjection(bson.M{
			"score": bson.M{"$meta": "textScore"},
		}).
		SetSort(bson.D{{Key: "score", Value: bson.M{"$meta": "textScore"}}})

	cursor, err := r.mongo.Chunks.Find(ctx, filter, opts)
	if err != nil {
		optsFallback := options.Find().SetLimit(int64(limit))
		regexFilter := bson.M{
			"content": bson.M{"$regex": query, "$options": "i"},
		}
		cursor, err = r.mongo.Chunks.Find(ctx, regexFilter, optsFallback)
		if err != nil {
			return []SearchResult{}, nil
		}
	}
	defer cursor.Close(ctx)

	var results []SearchResult
	for cursor.Next(ctx) {
		var chunk storage.KnowledgeChunk
		if err := cursor.Decode(&chunk); err != nil {
			continue
		}

		var doc storage.KnowledgeDocument
		_ = r.mongo.Documents.FindOne(ctx, bson.M{"_id": chunk.DocumentID}).Decode(&doc)

		results = append(results, SearchResult{
			ChunkID:       chunk.ID,
			DocumentID:    chunk.DocumentID,
			DocumentTitle: doc.Title,
			Content:       chunk.Content,
			SectionTitle:  chunk.SectionTitle,
			PageNumber:    chunk.PageNumber,
			Score:         1.0,
		})
	}

	return results, nil
}
