package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo/options"

	"hmu/api-advisor/internal/storage"
)

// CurriculumTool reads training_curriculums, training_competency_frameworks, and training_knowledge_topics from MongoDB.
type CurriculumTool struct {
	BaseTool
	mongo *storage.MongoDB
}

func NewCurriculumTool(m *storage.MongoDB) *CurriculumTool {
	schema := json.RawMessage(`{
		"type": "object",
		"properties": {
			"specialty_code": {"type": "string", "description": "Mã chuyên khoa (vd: RESP, CARD, NEURO). Để trống để lấy tất cả."},
			"keyword": {"type": "string", "description": "Từ khóa lọc tên học phần hoặc chuyên đề"}
		}
	}`)
	return &CurriculumTool{
		BaseTool: NewBaseTool("get_curriculum_and_topics", "Tra cứu chương trình đào tạo, danh sách học phần, chuyên đề và khung năng lực từ MongoDB", schema),
		mongo:    m,
	}
}

func (t *CurriculumTool) Execute(ctx context.Context, args map[string]interface{}) (interface{}, error) {
	if t.mongo == nil || t.mongo.Database == nil {
		return map[string]interface{}{"error": "MongoDB not connected"}, nil
	}
	qCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()

	specialty, _ := args["specialty_code"].(string)
	keyword, _ := args["keyword"].(string)
	lowerKw := strings.ToLower(strings.TrimSpace(keyword))

	// 1. Load topic lookup map
	topicMap := make(map[string]string)
	if cur, err := t.mongo.Database.Collection("training_knowledge_topics").Find(qCtx, bson.M{}); err == nil {
		defer cur.Close(qCtx)
		for cur.Next(qCtx) {
			var doc bson.M
			if cur.Decode(&doc) == nil {
				code, _ := doc["code"].(string)
				name, _ := doc["name"].(string)
				if name == "" {
					name, _ = doc["title"].(string)
				}
				if code != "" {
					topicMap[code] = name
				}
			}
		}
	}

	// 2. Load curriculums
	filter := bson.M{}
	if strings.TrimSpace(specialty) != "" {
		filter["specialty_code"] = specialty
	}
	curriculums := []map[string]interface{}{}
	if cur, err := t.mongo.Database.Collection("training_curriculums").Find(qCtx, filter); err == nil {
		defer cur.Close(qCtx)
		for cur.Next(qCtx) {
			var doc bson.M
			if cur.Decode(&doc) != nil {
				continue
			}
			title, _ := doc["title"].(string)
			if title == "" {
				title, _ = doc["name"].(string)
			}
			specCode, _ := doc["specialty_code"].(string)
			coursesOut := []map[string]interface{}{}
			if courses, ok := doc["courses"].(primitive.A); ok {
				for _, c := range courses {
					cm, ok := c.(bson.M)
					if !ok {
						continue
					}
					cName, _ := cm["name"].(string)
					if cName == "" {
						cName, _ = cm["title"].(string)
					}
					topicsOut := []string{}
					if tCodes, ok := cm["topic_codes"].(primitive.A); ok {
						for _, tc := range tCodes {
							code, _ := tc.(string)
							tName := topicMap[code]
							entry := code
							if tName != "" {
								entry = fmt.Sprintf("%s - %s", code, tName)
							}
							if lowerKw == "" || strings.Contains(strings.ToLower(entry), lowerKw) || strings.Contains(strings.ToLower(cName), lowerKw) {
								topicsOut = append(topicsOut, entry)
							}
						}
					}
					if lowerKw == "" || len(topicsOut) > 0 || strings.Contains(strings.ToLower(cName), lowerKw) {
						coursesOut = append(coursesOut, map[string]interface{}{
							"course_name": cName,
							"topics":      topicsOut,
						})
					}
				}
			}
			curriculums = append(curriculums, map[string]interface{}{
				"title":          title,
				"specialty_code": specCode,
				"courses":        coursesOut,
				"url":            "/co-van?tab=curriculum_map",
			})
		}
	}

	return map[string]interface{}{
		"curriculums":  curriculums,
		"total_topics": len(topicMap),
	}, nil
}

// LearnerRoadmapTool reads tutor_learning_profiles + training_curriculums and computes exact mastery & next unlocked topic.
type LearnerRoadmapTool struct {
	BaseTool
	mongo *storage.MongoDB
}

func NewLearnerRoadmapTool(m *storage.MongoDB) *LearnerRoadmapTool {
	schema := json.RawMessage(`{
		"type": "object",
		"properties": {
			"user_id": {"type": "string", "description": "ID của học viên"}
		},
		"required": ["user_id"]
	}`)
	return &LearnerRoadmapTool{
		BaseTool: NewBaseTool("get_learner_roadmap", "Tra cứu hồ sơ năng lực, tiến độ lộ trình tổng quan (khóa/mở tuần tự) và các bước lộ trình học tập đề xuất của học viên", schema),
		mongo:    m,
	}
}

func (t *LearnerRoadmapTool) Execute(ctx context.Context, args map[string]interface{}) (interface{}, error) {
	if t.mongo == nil || t.mongo.Database == nil {
		return map[string]interface{}{"error": "MongoDB not connected"}, nil
	}
	qCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()

	userID, _ := args["user_id"].(string)
	var filter bson.M
	if oid, err := primitive.ObjectIDFromHex(userID); err == nil {
		filter = bson.M{"user_id": oid}
	} else if strings.TrimSpace(userID) != "" && userID != "guest_learner" {
		filter = bson.M{"user_id": userID}
	}
	if len(filter) == 0 {
		return map[string]interface{}{"has_profile": false, "message": "Chưa xác định được học viên"}, nil
	}

	var profile bson.M
	if err := t.mongo.Database.Collection("tutor_learning_profiles").FindOne(qCtx, filter).Decode(&profile); err != nil {
		return map[string]interface{}{"has_profile": false, "message": "Học viên chưa có hồ sơ năng lực (cần làm bài đánh giá đầu vào)"}, nil
	}

	specialty, _ := profile["specialty_code"].(string)

	// Extract max level per topic_code from framework_progress
	topicLevels := make(map[string]float64)
	if fp, ok := profile["framework_progress"].(primitive.A); ok {
		for _, dom := range fp {
			dm, ok := dom.(bson.M)
			if !ok {
				continue
			}
			if comps, ok := dm["competencies"].(primitive.A); ok {
				for _, comp := range comps {
					cm, ok := comp.(bson.M)
					if !ok {
						continue
					}
					if tps, ok := cm["topic_progress"].(primitive.A); ok {
						for _, tp := range tps {
							tm, ok := tp.(bson.M)
							if !ok {
								continue
							}
							code, _ := tm["topic_code"].(string)
							lvl := toFloat64(tm["level"])
							if code != "" && lvl > topicLevels[code] {
								topicLevels[code] = lvl
							}
						}
					}
				}
			}
		}
	}

	// Extract recommended path_steps
	pathSteps := []map[string]interface{}{}
	if steps, ok := profile["path_steps"].(primitive.A); ok {
		for _, st := range steps {
			if sm, ok := st.(bson.M); ok {
				stepInfo := map[string]interface{}{
					"status": sm["status"],
				}
				if content, ok := sm["content"].(bson.M); ok {
					stepInfo["title"] = content["title"]
					stepInfo["topic"] = content["topic"]
					stepInfo["description"] = content["description"]
				}
				pathSteps = append(pathSteps, stepInfo)
			}
		}
	}

	// Load topic names
	topicNames := make(map[string]string)
	if cur, err := t.mongo.Database.Collection("training_knowledge_topics").Find(qCtx, bson.M{}); err == nil {
		defer cur.Close(qCtx)
		for cur.Next(qCtx) {
			var doc bson.M
			if cur.Decode(&doc) == nil {
				code, _ := doc["code"].(string)
				name, _ := doc["name"].(string)
				if name == "" {
					name, _ = doc["title"].(string)
				}
				if code != "" {
					topicNames[code] = name
				}
			}
		}
	}

	// Compute sequential unlock & next recommended topic from training_curriculums
	mastered := []string{}
	inProgress := []string{}
	nextRecommended := []string{}
	totalTopics := 0
	currFilter := bson.M{}
	if specialty != "" {
		currFilter["specialty_code"] = specialty
	}
	var currDoc bson.M
	if err := t.mongo.Database.Collection("training_curriculums").FindOne(qCtx, currFilter).Decode(&currDoc); err == nil {
		if courses, ok := currDoc["courses"].(primitive.A); ok {
			for _, c := range courses {
				cm, ok := c.(bson.M)
				if !ok {
					continue
				}
				if tCodes, ok := cm["topic_codes"].(primitive.A); ok {
					prevMastered := true
					for idx, tc := range tCodes {
						code, _ := tc.(string)
						if code == "" {
							continue
						}
						totalTopics++
						lvl := topicLevels[code]
						label := code
						if n := topicNames[code]; n != "" {
							label = fmt.Sprintf("%s (%s)", code, n)
						}
						isUnlocked := idx == 0 || prevMastered
						if lvl >= 3 {
							mastered = append(mastered, label)
							prevMastered = true
						} else {
							if lvl > 0 {
								inProgress = append(inProgress, fmt.Sprintf("%s - Mức %.1f/5", label, lvl))
							}
							if isUnlocked && len(nextRecommended) < 3 {
								nextRecommended = append(nextRecommended, label)
							}
							prevMastered = false
						}
					}
				}
			}
		}
	}

	return map[string]interface{}{
		"has_profile":       true,
		"specialty_code":    specialty,
		"total_topics":      totalTopics,
		"mastered_count":    len(mastered),
		"mastered_topics":   mastered,
		"in_progress":       inProgress,
		"next_recommended":  nextRecommended,
		"path_steps":        pathSteps,
		"roadmap_url":       "/co-van?tab=learning_path",
		"overview_url":      "/co-van?tab=curriculum_map",
	}, nil
}

// TextbookListTool lists textbooks / documents stored in MongoDB knowledge_documents with direct URLs.
type TextbookListTool struct {
	BaseTool
	mongo *storage.MongoDB
}

func NewTextbookListTool(m *storage.MongoDB) *TextbookListTool {
	schema := json.RawMessage(`{
		"type": "object",
		"properties": {
			"keyword": {"type": "string", "description": "Từ khóa tìm tên giáo trình hoặc chuyên khoa"}
		}
	}`)
	return &TextbookListTool{
		BaseTool: NewBaseTool("list_course_textbooks", "Liệt kê danh sách giáo trình, tài liệu học tập trong Kho học liệu HMU kèm đường dẫn", schema),
		mongo:    m,
	}
}

func (t *TextbookListTool) Execute(ctx context.Context, args map[string]interface{}) (interface{}, error) {
	if t.mongo == nil || t.mongo.Documents == nil {
		return map[string]interface{}{"documents": []interface{}{}}, nil
	}
	qCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()

	keyword, _ := args["keyword"].(string)
	lowerKw := strings.ToLower(strings.TrimSpace(keyword))

	cur, err := t.mongo.Documents.Find(qCtx, bson.M{}, options.Find().SetLimit(20))
	if err != nil {
		return map[string]interface{}{"documents": []interface{}{}}, nil
	}
	defer cur.Close(qCtx)

	docs := []map[string]interface{}{}
	for cur.Next(qCtx) {
		var d bson.M
		if cur.Decode(&d) != nil {
			continue
		}
		idStr := fmt.Sprintf("%v", d["_id"])
		if oid, ok := d["_id"].(primitive.ObjectID); ok {
			idStr = oid.Hex()
		}
		title, _ := d["title"].(string)
		if title == "" {
			title, _ = d["filename"].(string)
		}
		fileType, _ := d["file_type"].(string)
		if lowerKw != "" && !strings.Contains(strings.ToLower(title), lowerKw) {
			continue
		}
		docs = append(docs, map[string]interface{}{
			"id":        idStr,
			"title":     title,
			"file_type": fileType,
			"url":       fmt.Sprintf("/tai-lieu?doc=%s", idStr),
		})
	}
	return map[string]interface{}{"documents": docs}, nil
}

func toFloat64(v interface{}) float64 {
	switch val := v.(type) {
	case float64:
		return val
	case float32:
		return float64(val)
	case int:
		return float64(val)
	case int32:
		return float64(val)
	case int64:
		return float64(val)
	default:
		return 0
	}
}
