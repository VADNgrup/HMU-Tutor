package retrieval

import (
	"fmt"
	"net/http"
	"os"
	"time"

	"hmu/api-advisor/internal/graph"
	"hmu/api-advisor/internal/storage"
)

type DocumentImage struct {
	URL      string `json:"url"`
	Filename string `json:"filename"`
	Caption  string `json:"caption"`
}

type SearchResult struct {
	ChunkID       string          `json:"chunk_id"`
	DocumentID    string          `json:"document_id"`
	DocumentTitle string          `json:"document_title"`
	Content       string          `json:"content"`
	SectionTitle  string          `json:"section_title"`
	PageNumber    int             `json:"page_number"`
	Images        []DocumentImage `json:"images"`
	Score         float64         `json:"score"`
}

type Retriever struct {
	mongo    *storage.MongoDB
	kgAgent  *graph.KnowledgeGraphAgent
	tutorURL string
	client   *http.Client
}

func NewRetriever(m *storage.MongoDB) *Retriever {
	baseURL := os.Getenv("TUTOR_API_URL")
	if baseURL == "" {
		baseURL = "http://localhost:8000"
	}
	return &Retriever{
		mongo:    m,
		tutorURL: baseURL,
		client:   &http.Client{Timeout: 5 * time.Second},
	}
}

func (r *Retriever) SetKnowledgeGraphAgent(kg *graph.KnowledgeGraphAgent) {
	r.kgAgent = kg
}

func (r *Retriever) Search(query string, limit int) ([]SearchResult, error) {
	if limit <= 0 {
		limit = 5
	}

	if r.kgAgent == nil {
		return []SearchResult{}, nil
	}

	wikis, err := r.kgAgent.SearchWikipages(query, limit)
	if err != nil || len(wikis) == 0 {
		return []SearchResult{}, nil
	}

	results := make([]SearchResult, 0, len(wikis))
	for idx, w := range wikis {
		content := w.Summary
		if content == "" {
			content = w.ContentMarkdown
		}
		results = append(results, SearchResult{
			ChunkID:       fmt.Sprintf("wiki_%s", w.ID),
			DocumentID:    w.TopicID,
			DocumentTitle: fmt.Sprintf("Bách khoa Y học (Wiki): %s", w.Title),
			Content:       content,
			SectionTitle:  w.WhyReason,
			PageNumber:    1,
			Score:         1.0 - float64(idx)*0.05,
		})
	}
	return results, nil
}
