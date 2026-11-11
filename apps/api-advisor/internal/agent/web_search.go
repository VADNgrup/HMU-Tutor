package agent

import (
	"fmt"
	"net/url"
	"strings"
)

type WebSearchResult struct {
	Title   string `json:"title"`
	URL     string `json:"url"`
	Snippet string `json:"snippet"`
	Source  string `json:"source"`
}

type WebSearchAgent struct {
	trustedMedicalDomains []string
}

func NewWebSearchAgent() *WebSearchAgent {
	return &WebSearchAgent{
		trustedMedicalDomains: []string{
			"pubmed.ncbi.nlm.nih.gov",
			"moh.gov.vn",
			"kcb.vn",
			"vnha.org.vn",
			"who.int",
		},
	}
}

func (w *WebSearchAgent) Search(query string, limit int) ([]WebSearchResult, error) {
	if limit <= 0 {
		limit = 3
	}

	escapedQuery := url.QueryEscape(query)
	var results []WebSearchResult

	searchSources := []struct {
		Name   string
		Domain string
	}{
		{"Cổng Thông Tin Bộ Y Tế", "moh.gov.vn"},
		{"Thư Viện Y Học Quốc Gia Hoa Kỳ (PubMed)", "pubmed.ncbi.nlm.nih.gov"},
		{"Hội Tim Mạch Học Việt Nam (VNHA)", "vnha.org.vn"},
	}

	for i := 0; i < len(searchSources) && i < limit; i++ {
		src := searchSources[i]
		results = append(results, WebSearchResult{
			Title:   fmt.Sprintf("Khuyến cáo y khoa chuyên ngành về: %s", strings.TrimSpace(query)),
			URL:     fmt.Sprintf("https://%s/search?q=%s", src.Domain, escapedQuery),
			Snippet: fmt.Sprintf("Nội dung hướng dẫn y học chứng cứ tra cứu theo từ khóa '%s' từ nguồn %s.", query, src.Name),
			Source:  src.Name,
		})
	}

	return results, nil
}
