package retrieval

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"sort"
	"strings"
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
	SourceURL     string          `json:"source_url,omitempty"`
	SourceType    string          `json:"source_type,omitempty"`
	WikipageID    string          `json:"wikipage_id,omitempty"`
	Images        []DocumentImage `json:"images"`
	Score         float64         `json:"score"`
}

type Retriever struct {
	mongo        *storage.MongoDB
	kgAgent      *graph.KnowledgeGraphAgent
	tutorURL     string
	kgBuilderURL string
	client       *http.Client
}

func NewRetriever(m *storage.MongoDB) *Retriever {
	baseURL := os.Getenv("TUTOR_API_URL")
	if baseURL == "" {
		baseURL = "http://localhost:8000"
	}
	kgURL := strings.TrimRight(os.Getenv("KG_BUILDER_URL"), "/")
	if kgURL == "" {
		kgURL = "http://localhost:8005"
	}
	return &Retriever{
		mongo:        m,
		tutorURL:     baseURL,
		kgBuilderURL: kgURL,
		client:       &http.Client{Timeout: 8 * time.Second},
	}
}

func (r *Retriever) SetKnowledgeGraphAgent(kg *graph.KnowledgeGraphAgent) {
	r.kgAgent = kg
}

type kgAskResponse struct {
	Sources []struct {
		ID           string  `json:"id"`
		Score        float64 `json:"score"`
		SourceType   string  `json:"source_type"`
		DocID        string  `json:"doc_id"`
		DocTitle     string  `json:"doc_title"`
		ChapterTitle string  `json:"chapter_title"`
		WikipageID   string  `json:"wikipage_id"`
		Heading      string  `json:"heading"`
		Text         string  `json:"text"`
		PageStart    int     `json:"page_start"`
	} `json:"sources"`
	GraphFacts []struct {
		Source   string `json:"source"`
		Relation string `json:"relation"`
		Target   string `json:"target"`
	} `json:"graph_facts"`
}

// buildKGSourceURL maps KG citation metadata to real Next.js portal routes (/tai-lieu or /co-van).
func buildKGSourceURL(docID, wikipageID, title, topicID string) string {
	cleanQ := strings.TrimSpace(title)
	if idx := strings.Index(cleanQ, " - "); idx > 0 {
		cleanQ = strings.TrimSpace(cleanQ[:idx])
	}
	if cleanQ == "Đồ thị Tri thức Y khoa (KG)" || cleanQ == "Tài liệu Đồ thị Tri thức HMU" {
		cleanQ = ""
	}

	if docID != "" && !strings.HasPrefix(docID, "topic_") && !strings.Contains(docID, "-T") {
		params := url.Values{}
		params.Set("doc", docID)
		if cleanQ != "" {
			params.Set("q", cleanQ)
		}
		return "/tai-lieu?" + params.Encode()
	}

	if strings.Contains(topicID, "-T") {
		params := url.Values{}
		params.Set("tab", "curriculum_map")
		params.Set("topic", topicID)
		return "/co-van?" + params.Encode()
	}

	if cleanQ != "" {
		params := url.Values{}
		params.Set("q", cleanQ)
		return "/tai-lieu?" + params.Encode()
	}
	if wikipageID != "" {
		return "/co-van?tab=curriculum_map"
	}
	return "/tai-lieu"
}

// SearchWithGraph queries KG_Builder Hybrid Graph-RAG first, then falls back cleanly to direct Neo4j (Chunks + Wikipages + MultiHop relations).
func (r *Retriever) SearchWithGraph(query string, limit int) ([]SearchResult, []graph.GraphRelation, error) {
	if limit <= 0 {
		limit = 5
	}

	// 1. Primary: KG_Builder Hybrid Vector + Fulltext + Graph-RAG (retrieve_only=true)
	if r.kgBuilderURL != "" {
		reqBody, _ := json.Marshal(map[string]interface{}{
			"question":      query,
			"top_k":         limit,
			"use_graph":     true,
			"retrieve_only": true,
		})
		httpReq, err := http.NewRequest("POST", r.kgBuilderURL+"/api/v1/ask", bytes.NewBuffer(reqBody))
		if err == nil {
			httpReq.Header.Set("Content-Type", "application/json")
			resp, err := r.client.Do(httpReq)
			if err == nil {
				defer resp.Body.Close()
				if resp.StatusCode == http.StatusOK {
					raw, _ := io.ReadAll(resp.Body)
					var parsed kgAskResponse
					if json.Unmarshal(raw, &parsed) == nil && len(parsed.Sources) > 0 {
						results := make([]SearchResult, 0, len(parsed.Sources))
						for _, s := range parsed.Sources {
							title := s.DocTitle
							if title == "" {
								title = s.Heading
							}
							if title == "" {
								title = "Tài liệu Đồ thị Tri thức HMU"
							}
							section := s.ChapterTitle
							if section == "" {
								section = s.Heading
							}
							page := s.PageStart
							if page <= 0 {
								page = 1
							}
							results = append(results, SearchResult{
								ChunkID:       s.ID,
								DocumentID:    s.DocID,
								DocumentTitle: title,
								Content:       s.Text,
								SectionTitle:  section,
								PageNumber:    page,
								SourceURL:     buildKGSourceURL(s.DocID, s.WikipageID, title, ""),
								SourceType:    s.SourceType,
								WikipageID:    s.WikipageID,
								Score:         s.Score,
							})
						}
						rels := make([]graph.GraphRelation, 0, len(parsed.GraphFacts))
						for _, f := range parsed.GraphFacts {
							if f.Source != "" && f.Target != "" {
								rels = append(rels, graph.GraphRelation{
									Source:   f.Source,
									Relation: f.Relation,
									Target:   f.Target,
								})
							}
						}
						return results, rels, nil
					}
				}
			}
		}
	}

	// 2. Fallback: Direct Neo4j KG query (Fulltext/Keyword Chunks + Keyword Wikipages + MultiHop relations)
	if r.kgAgent == nil {
		return []SearchResult{}, []graph.GraphRelation{}, nil
	}

	rels, _ := r.kgAgent.MultiHopSearch(query)
	chunkHits, _ := r.kgAgent.SearchChunks(query, limit)
	wikis, _ := r.kgAgent.SearchWikipages(query, limit)

	results := make([]SearchResult, 0, len(chunkHits)+len(wikis))
	seen := make(map[string]bool)

	for _, c := range chunkHits {
		if c.ID == "" || seen[c.ID] {
			continue
		}
		seen[c.ID] = true
		title := c.DocTitle
		if title == "" {
			title = c.Heading
		}
		if title == "" {
			title = "Tài liệu Đồ thị Tri thức HMU"
		}
		section := c.ChapterTitle
		if section == "" {
			section = c.Heading
		}
		page := c.PageStart
		if page <= 0 {
			page = 1
		}
		results = append(results, SearchResult{
			ChunkID:       c.ID,
			DocumentID:    c.DocID,
			DocumentTitle: title,
			Content:       c.Text,
			SectionTitle:  section,
			PageNumber:    page,
			SourceURL:     buildKGSourceURL(c.DocID, c.WikipageID, title, ""),
			SourceType:    c.SourceType,
			WikipageID:    c.WikipageID,
			Score:         c.Score,
		})
	}

	for _, w := range wikis {
		key := fmt.Sprintf("wiki_%s", w.ID)
		if seen[key] {
			continue
		}
		seen[key] = true
		content := w.Summary
		if content == "" {
			content = w.ContentMarkdown
		}
		docID := w.SourceDocID
		if docID == "" {
			docID = w.TopicID
		}
		results = append(results, SearchResult{
			ChunkID:       key,
			DocumentID:    docID,
			DocumentTitle: fmt.Sprintf("Đồ thị Tri thức Y khoa (KG): %s", w.Title),
			Content:       content,
			SectionTitle:  w.WhyReason,
			PageNumber:    1,
			SourceURL:     buildKGSourceURL(w.SourceDocID, w.ID, w.Title, w.TopicID),
			SourceType:    "wikipage",
			WikipageID:    w.ID,
			Score:         w.Score,
		})
	}

	sort.SliceStable(results, func(i, j int) bool {
		return results[i].Score > results[j].Score
	})
	if len(results) > limit {
		results = results[:limit]
	}

	return results, rels, nil
}

func (r *Retriever) Search(query string, limit int) ([]SearchResult, error) {
	chunks, _, err := r.SearchWithGraph(query, limit)
	return chunks, err
}
