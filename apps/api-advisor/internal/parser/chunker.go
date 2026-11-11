package parser

import (
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
)

type Chunk struct {
	ID           string
	Index        int
	Content      string
	SectionTitle string
}

func ChunkText(text string, chunkSize int, overlap int) []Chunk {
	if chunkSize <= 0 {
		chunkSize = 600
	}
	if overlap < 0 || overlap >= chunkSize {
		overlap = 100
	}

	paragraphs := strings.Split(text, "\n\n")
	var chunks []Chunk
	var currentChunk strings.Builder
	chunkIndex := 0

	for _, para := range paragraphs {
		trimmed := strings.TrimSpace(para)
		if trimmed == "" {
			continue
		}

		if utf8.RuneCountInString(currentChunk.String())+utf8.RuneCountInString(trimmed) > chunkSize && currentChunk.Len() > 0 {
			chunks = append(chunks, Chunk{
				ID:      uuid.New().String(),
				Index:   chunkIndex,
				Content: currentChunk.String(),
			})
			chunkIndex++
			currentChunk.Reset()
		}

		if currentChunk.Len() > 0 {
			currentChunk.WriteString("\n\n")
		}
		currentChunk.WriteString(trimmed)
	}

	if currentChunk.Len() > 0 {
		chunks = append(chunks, Chunk{
			ID:      uuid.New().String(),
			Index:   chunkIndex,
			Content: currentChunk.String(),
		})
	}

	return chunks
}
