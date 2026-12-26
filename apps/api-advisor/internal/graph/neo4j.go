package graph

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

type GraphRelation struct {
	Source   string `json:"source"`
	Relation string `json:"relation"`
	Target   string `json:"target"`
}

type WikipageEntity struct {
	ID              string   `json:"id"`
	TopicID         string   `json:"topic_id"`
	SourceDocID     string   `json:"source_doc_id"`
	Title           string   `json:"title"`
	Summary         string   `json:"summary"`
	ContentMarkdown string   `json:"content_markdown"`
	WhyReason       string   `json:"why_reason"`
	Prerequisites   []string `json:"prerequisites"`
	MinioURL        string   `json:"minio_url"`
	Score           float64  `json:"score"`
}

type ChunkEntity struct {
	ID           string  `json:"id"`
	DocID        string  `json:"doc_id"`
	DocTitle     string  `json:"doc_title"`
	ChapterTitle string  `json:"chapter_title"`
	WikipageID   string  `json:"wikipage_id"`
	Heading      string  `json:"heading"`
	Text         string  `json:"text"`
	PageStart    int     `json:"page_start"`
	SourceType   string  `json:"source_type"`
	MinioURL     string  `json:"minio_url"`
	Score        float64 `json:"score"`
}

type KnowledgeGraphAgent struct {
	driver neo4j.DriverWithContext
}

var viStopWords = map[string]bool{
	"là": true, "và": true, "của": true, "có": true, "các": true, "những": true,
	"nào": true, "gì": true, "sao": true, "thế": true, "như": true, "về": true,
	"trong": true, "cho": true, "với": true, "từ": true, "đến": true, "theo": true,
	"bị": true, "gây": true, "ra": true, "khi": true, "nên": true, "cần": true,
	"được": true, "làm": true, "gồm": true, "nhiều": true, "hiện": true, "tại": true,
	"tôi": true, "bạn": true, "mình": true, "hỏi": true, "biết": true, "xem": true,
	"liên": true, "quan": true, "tình": true, "huống": true, "trên": true, "dưới": true,
	"sau": true, "trước": true, "này": true, "đó": true, "một": true, "hai": true,
	"ba": true, "bốn": true, "không": true, "chưa": true, "đã": true, "sẽ": true,
}

func safeNeoStr(v interface{}) string {
	if v == nil {
		return ""
	}
	s := strings.TrimSpace(fmt.Sprintf("%v", v))
	if s == "<nil>" {
		return ""
	}
	return s
}

func safeNeoInt(v interface{}) int {
	switch n := v.(type) {
	case int64:
		return int(n)
	case int32:
		return int(n)
	case int:
		return n
	case float64:
		return int(n)
	default:
		return 0
	}
}

func extractQueryKeywords(query string) []string {
	var tokens []string
	var cur strings.Builder
	for _, r := range strings.ToLower(query) {
		if unicode.IsLetter(r) || unicode.IsDigit(r) || r == '-' || r == '_' {
			cur.WriteRune(r)
		} else if cur.Len() > 0 {
			tok := strings.Trim(cur.String(), "-_")
			if len([]rune(tok)) >= 2 && !viStopWords[tok] {
				tokens = append(tokens, tok)
			}
			cur.Reset()
		}
	}
	if cur.Len() > 0 {
		tok := strings.Trim(cur.String(), "-_")
		if len([]rune(tok)) >= 2 && !viStopWords[tok] {
			tokens = append(tokens, tok)
		}
	}

	seen := make(map[string]bool, len(tokens))
	out := make([]string, 0, len(tokens))
	for _, t := range tokens {
		if !seen[t] {
			seen[t] = true
			out = append(out, t)
		}
	}
	return out
}

func NewKnowledgeGraphAgent(uri, username, password string) (*KnowledgeGraphAgent, error) {
	driver, err := neo4j.NewDriverWithContext(uri, neo4j.BasicAuth(username, password, ""))
	if err != nil {
		return nil, err
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := driver.VerifyConnectivity(ctx); err != nil {
		return nil, err
	}

	return &KnowledgeGraphAgent{driver: driver}, nil
}

func (k *KnowledgeGraphAgent) Close(ctx context.Context) error {
	if k.driver != nil {
		return k.driver.Close(ctx)
	}
	return nil
}

func (k *KnowledgeGraphAgent) QueryRelations(entityName string, limit int) ([]GraphRelation, error) {
	if limit <= 0 {
		limit = 5
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	session := k.driver.NewSession(ctx, neo4j.SessionConfig{AccessMode: neo4j.AccessModeRead})
	defer session.Close(ctx)

	cypher := `
		MATCH (a)-[r]->(b)
		WHERE (toLower(coalesce(a.name, a.title, '')) CONTAINS toLower($name)
		   OR toLower(coalesce(b.name, b.title, '')) CONTAINS toLower($name))
		  AND type(r) <> 'HAS_CHUNK'
		RETURN coalesce(a.name, a.title, a.id) AS src, type(r) AS rel, coalesce(b.name, b.title, b.id) AS tgt
		LIMIT $limit
	`

	res, err := session.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (interface{}, error) {
		result, err := tx.Run(ctx, cypher, map[string]interface{}{
			"name":  entityName,
			"limit": limit,
		})
		if err != nil {
			return nil, err
		}

		var relations []GraphRelation
		for result.Next(ctx) {
			record := result.Record()
			src := safeNeoStr(record.Values[0])
			rel := safeNeoStr(record.Values[1])
			tgt := safeNeoStr(record.Values[2])
			if src != "" && tgt != "" {
				relations = append(relations, GraphRelation{
					Source:   src,
					Relation: rel,
					Target:   tgt,
				})
			}
		}
		return relations, nil
	})

	if err != nil {
		return nil, err
	}

	return res.([]GraphRelation), nil
}

func (k *KnowledgeGraphAgent) MultiHopSearch(query string) ([]GraphRelation, error) {
	keywords := extractQueryKeywords(query)
	if len(keywords) == 0 {
		return nil, nil
	}

	// Prefer adjacent 2-word medical phrases before single tokens for sharper matches.
	var terms []string
	for i := 0; i+1 < len(keywords); i++ {
		terms = append(terms, keywords[i]+" "+keywords[i+1])
	}
	for _, kw := range keywords {
		if len([]rune(kw)) >= 3 {
			terms = append(terms, kw)
		}
	}

	var allRelations []GraphRelation
	visited := make(map[string]bool)

	for _, term := range terms {
		rels, err := k.QueryRelations(term, 3)
		if err == nil {
			for _, r := range rels {
				key := fmt.Sprintf("%s-%s-%s", r.Source, r.Relation, r.Target)
				if !visited[key] {
					visited[key] = true
					allRelations = append(allRelations, r)
				}
			}
		}
		if len(allRelations) >= 8 {
			break
		}
	}

	return allRelations, nil
}

func (k *KnowledgeGraphAgent) SearchChunks(query string, limit int) ([]ChunkEntity, error) {
	if limit <= 0 {
		limit = 5
	}
	keywords := extractQueryKeywords(query)
	if len(keywords) == 0 {
		return []ChunkEntity{}, nil
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	session := k.driver.NewSession(ctx, neo4j.SessionConfig{AccessMode: neo4j.AccessModeRead})
	defer session.Close(ctx)

	ftQuery := strings.Join(keywords, " OR ")
	res, err := session.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (interface{}, error) {
		var list []ChunkEntity
		// 1. Try Neo4j FULLTEXT index `chunk_text` (instant & BM25-ranked, no OpenAI embedding call needed)
		ftCypher := `
			CALL db.index.fulltext.queryNodes('chunk_text', $ftQuery) YIELD node, score
			WITH node, score,
			     size([kw IN $keywords WHERE toLower(coalesce(node.heading, '') + ' ' + coalesce(node.text, '')) CONTAINS kw]) AS hits
			WHERE hits >= $minHits
			RETURN node.id AS id, node.doc_id AS doc_id, node.doc_title AS doc_title,
			       node.chapter_title AS chapter_title, node.wikipage_id AS wikipage_id,
			       node.heading AS heading, node.text AS text, node.page_start AS page_start,
			       node.source_type AS source_type, node.minio_url AS minio_url, score + toFloat(hits) AS score
			ORDER BY hits DESC, score DESC
			LIMIT $limit
		`
		minHits := 1
		if len(keywords) >= 4 {
			minHits = 3
		} else if len(keywords) >= 2 {
			minHits = 2
		}
		if result, ftErr := tx.Run(ctx, ftCypher, map[string]interface{}{
			"ftQuery":  ftQuery,
			"keywords": keywords,
			"minHits":  minHits,
			"limit":    limit,
		}); ftErr == nil {
			for result.Next(ctx) {
				rec := result.Record()
				id, _ := rec.Get("id")
				docID, _ := rec.Get("doc_id")
				docTitle, _ := rec.Get("doc_title")
				chapTitle, _ := rec.Get("chapter_title")
				wikiID, _ := rec.Get("wikipage_id")
				heading, _ := rec.Get("heading")
				text, _ := rec.Get("text")
				pageStart, _ := rec.Get("page_start")
				srcType, _ := rec.Get("source_type")
				minioURL, _ := rec.Get("minio_url")
				sc, _ := rec.Get("score")
				scoreVal, _ := sc.(float64)
				list = append(list, ChunkEntity{
					ID:           safeNeoStr(id),
					DocID:        safeNeoStr(docID),
					DocTitle:     safeNeoStr(docTitle),
					ChapterTitle: safeNeoStr(chapTitle),
					WikipageID:   safeNeoStr(wikiID),
					Heading:      safeNeoStr(heading),
					Text:         safeNeoStr(text),
					PageStart:    safeNeoInt(pageStart),
					SourceType:   safeNeoStr(srcType),
					MinioURL:     safeNeoStr(minioURL),
					Score:        scoreVal,
				})
			}
			if len(list) > 0 {
				return list, nil
			}
		}

		// 2. Token keyword fallback if fulltext index unavailable or returned nothing
		tokCypher := `
			MATCH (c:Chunk)
			WITH c,
			     size([kw IN $keywords WHERE toLower(coalesce(c.heading, '') + ' ' + coalesce(c.text, '')) CONTAINS kw]) AS hits
			WHERE hits >= $minHits
			RETURN c.id AS id, c.doc_id AS doc_id, c.doc_title AS doc_title,
			       c.chapter_title AS chapter_title, c.wikipage_id AS wikipage_id,
			       c.heading AS heading, c.text AS text, c.page_start AS page_start,
			       c.source_type AS source_type, c.minio_url AS minio_url, toFloat(hits) AS score
			ORDER BY hits DESC
			LIMIT $limit
		`
		result, err := tx.Run(ctx, tokCypher, map[string]interface{}{
			"keywords": keywords,
			"minHits":  minHits,
			"limit":    limit,
		})
		if err != nil {
			return list, nil
		}
		for result.Next(ctx) {
			rec := result.Record()
			id, _ := rec.Get("id")
			docID, _ := rec.Get("doc_id")
			docTitle, _ := rec.Get("doc_title")
			chapTitle, _ := rec.Get("chapter_title")
			wikiID, _ := rec.Get("wikipage_id")
			heading, _ := rec.Get("heading")
			text, _ := rec.Get("text")
			pageStart, _ := rec.Get("page_start")
			srcType, _ := rec.Get("source_type")
			minioURL, _ := rec.Get("minio_url")
			sc, _ := rec.Get("score")
			scoreVal, _ := sc.(float64)
			list = append(list, ChunkEntity{
				ID:           safeNeoStr(id),
				DocID:        safeNeoStr(docID),
				DocTitle:     safeNeoStr(docTitle),
				ChapterTitle: safeNeoStr(chapTitle),
				WikipageID:   safeNeoStr(wikiID),
				Heading:      safeNeoStr(heading),
				Text:         safeNeoStr(text),
				PageStart:    safeNeoInt(pageStart),
				SourceType:   safeNeoStr(srcType),
				MinioURL:     safeNeoStr(minioURL),
				Score:        scoreVal,
			})
		}
		return list, nil
	})

	if err != nil {
		return nil, err
	}
	return res.([]ChunkEntity), nil
}

func (k *KnowledgeGraphAgent) SearchWikipages(query string, limit int) ([]WikipageEntity, error) {
	if limit <= 0 {
		limit = 3
	}
	keywords := extractQueryKeywords(query)
	if len(keywords) == 0 {
		return []WikipageEntity{}, nil
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	session := k.driver.NewSession(ctx, neo4j.SessionConfig{AccessMode: neo4j.AccessModeRead})
	defer session.Close(ctx)

	cypher := `
		MATCH (w:Wikipage)
		WITH w,
		     size([kw IN $keywords WHERE toLower(coalesce(w.title, '')) CONTAINS kw]) * 3 +
		     size([kw IN $keywords WHERE toLower(coalesce(w.summary, '') + ' ' + coalesce(w.topic_id, '') + ' ' + coalesce(w.content_markdown, '')) CONTAINS kw]) AS score
		WHERE score > 0
		RETURN w.id AS id, w.topic_id AS topic_id, w.source_doc_id AS source_doc_id, w.title AS title,
		       w.summary AS summary, w.why_reason AS why_reason,
		       w.prerequisites AS prerequisites, w.minio_url AS minio_url,
		       w.content_markdown AS content, toFloat(score) AS score
		ORDER BY score DESC
		LIMIT $limit
	`

	res, err := session.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (interface{}, error) {
		result, err := tx.Run(ctx, cypher, map[string]interface{}{
			"keywords": keywords,
			"limit":    limit,
		})
		if err != nil {
			return nil, err
		}

		var list []WikipageEntity
		for result.Next(ctx) {
			rec := result.Record()
			id, _ := rec.Get("id")
			topID, _ := rec.Get("topic_id")
			srcDocID, _ := rec.Get("source_doc_id")
			title, _ := rec.Get("title")
			summary, _ := rec.Get("summary")
			why, _ := rec.Get("why_reason")
			minio, _ := rec.Get("minio_url")
			content, _ := rec.Get("content")
			sc, _ := rec.Get("score")
			scoreVal, _ := sc.(float64)

			var prereqs []string
			if rawPrereqs, ok := rec.Get("prerequisites"); ok && rawPrereqs != nil {
				if arr, ok := rawPrereqs.([]interface{}); ok {
					for _, item := range arr {
						if s := safeNeoStr(item); s != "" {
							prereqs = append(prereqs, s)
						}
					}
				}
			}

			list = append(list, WikipageEntity{
				ID:              safeNeoStr(id),
				TopicID:         safeNeoStr(topID),
				SourceDocID:     safeNeoStr(srcDocID),
				Title:           safeNeoStr(title),
				Summary:         safeNeoStr(summary),
				WhyReason:       safeNeoStr(why),
				Prerequisites:   prereqs,
				MinioURL:        safeNeoStr(minio),
				ContentMarkdown: safeNeoStr(content),
				Score:           scoreVal,
			})
		}
		return list, nil
	})

	if err != nil {
		return nil, err
	}
	return res.([]WikipageEntity), nil
}
