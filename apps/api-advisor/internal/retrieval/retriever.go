package retrieval

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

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
		ChunkID       string          `json:"chunk_id"`
		DocumentID    string          `json:"document_id"`
		DocumentTitle string          `json:"document_title"`
		Header        string          `json:"header"`
		SectionTitle  string          `json:"section_title"`
		PageNumber    int             `json:"page_number"`
		Images        []DocumentImage `json:"images"`
		Content       string          `json:"content"`
		Score         float64         `json:"score"`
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
		page := res.PageNumber
		if page <= 0 {
			page = 1
		}

		images := make([]DocumentImage, 0, len(res.Images))
		for _, img := range res.Images {
			u := img.URL
			if strings.HasPrefix(u, "/") {
				u = r.tutorURL + u
			}
			images = append(images, DocumentImage{
				URL:      u,
				Filename: img.Filename,
				Caption:  img.Caption,
			})
		}

		results = append(results, SearchResult{
			ChunkID:       res.ChunkID,
			DocumentID:    res.DocumentID,
			DocumentTitle: res.DocumentTitle,
			Content:       res.Content,
			SectionTitle:  section,
			PageNumber:    page,
			Images:        images,
			Score:         res.Score,
		})
	}

	return results, nil
}
