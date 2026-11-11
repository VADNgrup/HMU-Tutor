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
		MATCH (a:AnatomyEntity)-[r]->(b:AnatomyEntity)
		WHERE toLower(a.name) CONTAINS toLower($name) OR toLower(b.name) CONTAINS toLower($name)
		RETURN a.name AS src, type(r) AS rel, b.name AS tgt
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
