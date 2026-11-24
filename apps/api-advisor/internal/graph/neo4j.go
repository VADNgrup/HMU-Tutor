package graph

import (
	"context"
	"fmt"
	"strings"
	"time"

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
	Title           string   `json:"title"`
	Summary         string   `json:"summary"`
	ContentMarkdown string   `json:"content_markdown"`
	WhyReason       string   `json:"why_reason"`
	Prerequisites   []string `json:"prerequisites"`
	MinioURL        string   `json:"minio_url"`
}

type KnowledgeGraphAgent struct {
	driver neo4j.DriverWithContext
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
			src, _ := record.Get("src")
			rel, _ := record.Get("rel")
			tgt, _ := record.Get("tgt")

			relations = append(relations, GraphRelation{
				Source:   fmt.Sprintf("%v", src),
				Relation: fmt.Sprintf("%v", rel),
				Target:   fmt.Sprintf("%v", tgt),
			})
		}
		return relations, nil
	})

	if err != nil {
		return nil, err
	}

	return res.([]GraphRelation), nil
}

func (k *KnowledgeGraphAgent) MultiHopSearch(query string) ([]GraphRelation, error) {
	tokens := strings.Fields(query)
	var allRelations []GraphRelation
	visited := make(map[string]bool)

	for _, token := range tokens {
		if len([]rune(token)) < 2 {
			continue
		}
		rels, err := k.QueryRelations(token, 3)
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

func (k *KnowledgeGraphAgent) SearchWikipages(query string, limit int) ([]WikipageEntity, error) {
	if limit <= 0 {
		limit = 3
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	session := k.driver.NewSession(ctx, neo4j.SessionConfig{AccessMode: neo4j.AccessModeRead})
	defer session.Close(ctx)

	cypher := `
		MATCH (w:Wikipage)
		WHERE toLower(w.title) CONTAINS toLower($q)
		   OR toLower(w.summary) CONTAINS toLower($q)
		   OR toLower(w.topic_id) CONTAINS toLower($q)
		RETURN w.id AS id, w.topic_id AS topic_id, w.title AS title,
		       w.summary AS summary, w.why_reason AS why_reason,
		       w.prerequisites AS prerequisites, w.minio_url AS minio_url,
		       w.content_markdown AS content
		LIMIT $limit
	`

	res, err := session.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (interface{}, error) {
		result, err := tx.Run(ctx, cypher, map[string]interface{}{
			"q":     query,
			"limit": limit,
		})
		if err != nil {
			return nil, err
		}

		var list []WikipageEntity
		for result.Next(ctx) {
			rec := result.Record()
			id, _ := rec.Get("id")
			topId, _ := rec.Get("topic_id")
			title, _ := rec.Get("title")
			summary, _ := rec.Get("summary")
			why, _ := rec.Get("why_reason")
			minio, _ := rec.Get("minio_url")
			content, _ := rec.Get("content")

			var prereqs []string
			if rawPrereqs, ok := rec.Get("prerequisites"); ok && rawPrereqs != nil {
				if arr, ok := rawPrereqs.([]interface{}); ok {
					for _, item := range arr {
						prereqs = append(prereqs, fmt.Sprintf("%v", item))
					}
				}
			}

			list = append(list, WikipageEntity{
				ID:              fmt.Sprintf("%v", id),
				TopicID:         fmt.Sprintf("%v", topId),
				Title:           fmt.Sprintf("%v", title),
				Summary:         fmt.Sprintf("%v", summary),
				WhyReason:       fmt.Sprintf("%v", why),
				Prerequisites:   prereqs,
				MinioURL:        fmt.Sprintf("%v", minio),
				ContentMarkdown: fmt.Sprintf("%v", content),
			})
		}
		return list, nil
	})

	if err != nil {
		return nil, err
	}
	return res.([]WikipageEntity), nil
}
