package retrieval

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"time"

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
	mongo    *storage.MongoDB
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

func (r *Retriever) Search(query string, limit int) ([]SearchResult, error) {
	if limit <= 0 {
		limit = 5
	}

	searchURL := fmt.Sprintf("%s/api/v1/documents/search?query=%s&limit=%d",
		r.tutorURL, url.QueryEscape(query), limit)

	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, searchURL, nil)
	if err != nil {
		return []SearchResult{}, nil
	}

	resp, err := r.client.Do(req)
	if err != nil {
		return []SearchResult{}, nil
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return []SearchResult{}, nil
	}

	var apiResults []struct {
		ChunkID       string  `json:"chunk_id"`
		DocumentID    string  `json:"document_id"`
		DocumentTitle string  `json:"document_title"`
		Header        string  `json:"header"`
		SectionTitle  string  `json:"section_title"`
		Content       string  `json:"content"`
		Score         float64 `json:"score"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&apiResults); err != nil {
		return []SearchResult{}, nil
	}

	results := make([]SearchResult, 0, len(apiResults))
	for _, res := range apiResults {
		section := res.SectionTitle
		if section == "" {
			section = res.Header
		}
		results = append(results, SearchResult{
			ChunkID:       res.ChunkID,
			DocumentID:    res.DocumentID,
			DocumentTitle: res.DocumentTitle,
			Content:       res.Content,
			SectionTitle:  section,
			Score:         res.Score,
		})
	}

	return results, nil
}
