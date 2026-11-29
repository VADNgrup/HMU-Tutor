package api

import (
	"fmt"
	"net/http"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"
	"go.mongodb.org/mongo-driver/bson"

	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
	_ "hmu/api-advisor/docs"

	"hmu/api-advisor/internal/agent"
	"hmu/api-advisor/internal/kafka"
	"hmu/api-advisor/internal/retrieval"
	"hmu/api-advisor/internal/storage"
)

type Router struct {
	engine       *gin.Engine
	retriever    *retrieval.Retriever
	agentEngine  *agent.Engine
	orchestrator *agent.OrchestratorAgent
	mongo        *storage.MongoDB
	kafkaProd    *kafka.Producer
}

func NewRouter(
	r *retrieval.Retriever,
	ae *agent.Engine,
	orch *agent.OrchestratorAgent,
	m *storage.MongoDB,
	kp *kafka.Producer,
) *Router {
	router := gin.Default()

	corsConfig := cors.DefaultConfig()
	corsConfig.AllowAllOrigins = true
	corsConfig.AllowHeaders = []string{"Origin", "Content-Type", "Accept", "Authorization"}
	router.Use(cors.New(corsConfig))

	rt := &Router{
		engine:       router,
		retriever:    r,
		agentEngine:  ae,
		orchestrator: orch,
		mongo:        m,
		kafkaProd:    kp,
	}

	rt.setupRoutes()
	return rt
}

func (r *Router) setupRoutes() {
	r.engine.GET("/healthz", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok", "service": "api-advisor"})
	})

	// Swagger UI docs
	r.engine.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))
	r.engine.GET("/docs", func(c *gin.Context) {
		c.Redirect(http.StatusMovedPermanently, "/swagger/index.html")
	})

	apiV1 := r.engine.Group("/api/v1", r.authenticate)
	{
		apiV1.POST("/search", r.handleSearch)
		apiV1.POST("/agent/run", r.handleAgentRun)
		apiV1.POST("/orchestrator/consult", r.handleOrchestratorConsult)
		apiV1.GET("/documents", r.handleListDocuments)
		apiV1.GET("/sessions", r.handleGetOrCreateSession)
		apiV1.GET("/sessions/list", r.handleListSessions)
		apiV1.POST("/sessions", r.handleCreateSession)
		apiV1.PATCH("/sessions/:session_id", r.handleUpdateSession)
		apiV1.DELETE("/sessions/:session_id", r.handleDeleteSession)
		apiV1.GET("/sessions/:session_id/messages", r.handleListSessionMessages)
	}
}

func (r *Router) handleSearch(c *gin.Context) {
	var req SearchRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	results, err := r.retriever.Search(req.Query, req.Limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"query":   req.Query,
		"results": results,
		"count":   len(results),
	})
}

func (r *Router) handleAgentRun(c *gin.Context) {
	var req agent.ReasoningRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	res, err := r.agentEngine.RunClinicalReasoning(&req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

// @Summary Hoi dap co van lam sang (API chinh tich hop LMS)
// @Description Gui cau hoi va nhan cau tra loi tu co van AI. Tu dong tao session neu khong truyen session_id.
// @Tags LMS Integration
// @Accept json
// @Produce json
// @Param request body agent.MultiAgentConsultationRequest true "Thong tin cau hoi"
// @Success 200 {object} agent.MultiAgentConsultationResponse
// @Router /orchestrator/consult [post]
func (r *Router) handleOrchestratorConsult(c *gin.Context) {
	var req agent.MultiAgentConsultationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	req.UserID = c.GetString("user_id")
	if req.SessionID != "" {
		if !r.ownsSession(c, req.SessionID) {
			return
		}
	} else {
		now := time.Now()
		req.SessionID = fmt.Sprintf("sess_%d", now.UnixNano())
		_, err := r.mongo.Sessions.InsertOne(c.Request.Context(), storage.ChatSession{
			ID: req.SessionID, UserID: req.UserID, Title: req.Question, CreatedAt: now, UpdatedAt: now,
		})
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Session creation failed"})
			return
		}
	}

	if req.Stream {
		r.streamConsult(c, &req)
		return
	}

	ctx := c.Request.Context()
	sessID := req.SessionID
	if sessID == "" {
		sessID = fmt.Sprintf("sess_%d", time.Now().UnixNano())
		req.SessionID = sessID
	}

	userMsg := storage.ChatMessage{
		ID:        fmt.Sprintf("msg_%d_user", time.Now().UnixNano()),
		SessionID: sessID,
		UserID:    req.UserID,
		Sender:    "user",
		Text:      req.Question,
		CreatedAt: time.Now(),
	}
	_, _ = r.mongo.Messages.InsertOne(ctx, userMsg)

	res, err := r.orchestrator.Consult(&req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	aiMsg := storage.ChatMessage{
		ID:             fmt.Sprintf("msg_%d_ai", time.Now().UnixNano()),
		SessionID:      sessID,
		UserID:         req.UserID,
		Sender:         "ai",
		Text:           res.AdvisorAnalysis,
		GraphRelations: res.GraphRelations,
		DatabaseChunks: res.DatabaseChunks,
		CreatedAt:      time.Now(),
	}
	if res.ThirdPartyMCP != nil && res.ThirdPartyMCP.Result != nil {
		aiMsg.MCPFindings = res.ThirdPartyMCP.Result["findings"]
	}
	_, _ = r.mongo.Messages.InsertOne(ctx, aiMsg)

	now := time.Now()
	_, _ = r.mongo.Sessions.UpdateOne(ctx,
		bson.M{"_id": sessID, "user_id": req.UserID},
		bson.M{"$set": bson.M{"updated_at": now}},
	)

	if r.kafkaProd != nil {
		_ = r.kafkaProd.PublishEvent(ctx, "hmu.advisor.consultation.logged", sessID, map[string]interface{}{
			"session_id": sessID,
			"user_id":    req.UserID,
			"question":   req.Question,
			"mode":       req.Mode,
			"timestamp":  now.Format(time.RFC3339),
		})
	}

	c.JSON(http.StatusOK, res)
}

func (r *Router) streamConsult(c *gin.Context, req *agent.MultiAgentConsultationRequest) {
	ctx := c.Request.Context()
	sessID := req.SessionID
	if sessID == "" {
		sessID = fmt.Sprintf("sess_%d", time.Now().UnixNano())
		req.SessionID = sessID
	}

	userMsg := storage.ChatMessage{
		ID:        fmt.Sprintf("msg_%d_user", time.Now().UnixNano()),
		SessionID: sessID,
		UserID:    req.UserID,
		Sender:    "user",
		Text:      req.Question,
		CreatedAt: time.Now(),
	}
	_, _ = r.mongo.Messages.InsertOne(ctx, userMsg)

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("Transfer-Encoding", "chunked")
	c.Writer.Flush()

	emit := func(eventType string, data interface{}) error {
		c.SSEvent(eventType, data)
		c.Writer.Flush()
		return nil
	}

	res, err := r.orchestrator.ConsultStream(req, emit)
	if err != nil {
		_ = emit("error", map[string]string{"message": err.Error()})
		return
	}

	aiMsg := storage.ChatMessage{
		ID:             fmt.Sprintf("msg_%d_ai", time.Now().UnixNano()),
		SessionID:      sessID,
		UserID:         req.UserID,
		Sender:         "ai",
		Text:           res.AdvisorAnalysis,
		GraphRelations: res.GraphRelations,
		DatabaseChunks: res.DatabaseChunks,
		CreatedAt:      time.Now(),
	}
	if res.ThirdPartyMCP != nil && res.ThirdPartyMCP.Result != nil {
		aiMsg.MCPFindings = res.ThirdPartyMCP.Result["findings"]
	}
	_, _ = r.mongo.Messages.InsertOne(ctx, aiMsg)

	now := time.Now()
	_, _ = r.mongo.Sessions.UpdateOne(ctx,
		bson.M{"_id": sessID, "user_id": req.UserID},
		bson.M{"$set": bson.M{"updated_at": now}},
	)

	if r.kafkaProd != nil {
		_ = r.kafkaProd.PublishEvent(ctx, "hmu.advisor.consultation.logged", sessID, map[string]interface{}{
			"session_id": sessID,
			"user_id":    req.UserID,
			"question":   req.Question,
			"mode":       req.Mode,
			"timestamp":  now.Format(time.RFC3339),
		})
	}
}

func (r *Router) handleGetOrCreateSession(c *gin.Context) {
	ctx := c.Request.Context()
	userID := c.GetString("user_id")

	opts := options.FindOne().SetSort(bson.D{{Key: "updated_at", Value: -1}})
	var session storage.ChatSession
	err := r.mongo.Sessions.FindOne(ctx, bson.M{"user_id": userID}, opts).Decode(&session)
	if err == mongo.ErrNoDocuments {
		now := time.Now()
		newSession := storage.ChatSession{
			ID:        fmt.Sprintf("sess_%d", now.UnixNano()),
			UserID:    userID,
			Title:     "Tư vấn lâm sàng",
			CreatedAt: now,
			UpdatedAt: now,
		}
		_, err := r.mongo.Sessions.InsertOne(ctx, newSession)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusOK, newSession)
		return
	} else if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, session)
}

// @Summary Danh sach phien chat
// @Description Lay danh sach cac phien hoi dap cua user
// @Tags Chat Sessions
// @Produce json
// @Param user_id query string false "Ma nguoi dung"
// @Success 200 {object} map[string]interface{}
// @Router /sessions/list [get]
func (r *Router) handleListSessions(c *gin.Context) {
	ctx := c.Request.Context()
	userID := c.GetString("user_id")

	opts := options.Find().SetSort(bson.D{{Key: "updated_at", Value: -1}}).SetLimit(30)
	cursor, err := r.mongo.Sessions.Find(ctx, bson.M{"user_id": userID}, opts)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer cursor.Close(ctx)

	var sessions []storage.ChatSession
	if err := cursor.All(ctx, &sessions); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if sessions == nil {
		sessions = []storage.ChatSession{}
	}

	c.JSON(http.StatusOK, gin.H{
		"sessions": sessions,
		"count":    len(sessions),
	})
}

// @Summary Tao phien chat moi
// @Description Tao mot phien hoi dap moi cho user
// @Tags Chat Sessions
// @Accept json
// @Produce json
// @Param request body CreateSessionRequest true "Thong tin phien moi"
// @Success 201 {object} storage.ChatSession
// @Router /sessions [post]
func (r *Router) handleCreateSession(c *gin.Context) {
	ctx := c.Request.Context()
	var req CreateSessionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	req.UserID = c.GetString("user_id")
	if req.Title == "" {
		req.Title = "Tư vấn lâm sàng mới"
	}

	now := time.Now()
	newSession := storage.ChatSession{
		ID:        fmt.Sprintf("sess_%d", now.UnixNano()),
		UserID:    req.UserID,
		Title:     req.Title,
		CreatedAt: now,
		UpdatedAt: now,
	}
	_, err := r.mongo.Sessions.InsertOne(ctx, newSession)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, newSession)
}

// @Summary Lich su tin nhan cua phien
// @Description Lay toan bo tin nhan trong mot phien hoi dap
// @Tags Chat Sessions
// @Produce json
// @Param session_id path string true "Ma phien chat"
// @Success 200 {object} map[string]interface{}
// @Router /sessions/{session_id}/messages [get]
func (r *Router) handleListSessionMessages(c *gin.Context) {
	ctx := c.Request.Context()
	sessID := c.Param("session_id")
	if !r.ownsSession(c, sessID) {
		return
	}

	opts := options.Find().SetSort(bson.D{{Key: "created_at", Value: 1}})
	cursor, err := r.mongo.Messages.Find(ctx, bson.M{"session_id": sessID, "user_id": c.GetString("user_id")}, opts)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer cursor.Close(ctx)

	var msgs []storage.ChatMessage
	if err := cursor.All(ctx, &msgs); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if msgs == nil {
		msgs = []storage.ChatMessage{}
	}

	c.JSON(http.StatusOK, gin.H{
		"session_id": sessID,
		"messages":   msgs,
		"count":      len(msgs),
	})
}

// @Summary Doi ten phien chat
// @Description Cap nhat tieu de cho mot phien hoi dap
// @Tags Chat Sessions
// @Accept json
// @Produce json
// @Param session_id path string true "Ma phien chat"
// @Param request body UpdateSessionRequest true "Tieu de moi"
// @Success 200 {object} map[string]interface{}
// @Router /sessions/{session_id} [patch]
func (r *Router) handleUpdateSession(c *gin.Context) {
	ctx := c.Request.Context()
	sessID := c.Param("session_id")
	if sessID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "session_id is required"})
		return
	}

	var req UpdateSessionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	update := bson.M{
		"$set": bson.M{
			"title":      req.Title,
			"updated_at": time.Now(),
		},
	}
	res, err := r.mongo.Sessions.UpdateOne(ctx, bson.M{"_id": sessID, "user_id": c.GetString("user_id")}, update)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if res.MatchedCount == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "session not found"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "ok", "session_id": sessID, "title": req.Title})
}

// @Summary Xoa phien chat
// @Description Xoa mot phien hoi dap va toan bo tin nhan ben trong
// @Tags Chat Sessions
// @Produce json
// @Param session_id path string true "Ma phien chat can xoa"
// @Success 200 {object} map[string]interface{}
// @Router /sessions/{session_id} [delete]
func (r *Router) handleDeleteSession(c *gin.Context) {
	ctx := c.Request.Context()
	sessID := c.Param("session_id")
	if sessID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "session_id is required"})
		return
	}

	result, err := r.mongo.Sessions.DeleteOne(ctx, bson.M{"_id": sessID, "user_id": c.GetString("user_id")})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	if result.DeletedCount == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Session not found"})
		return
	}
	_, err = r.mongo.Messages.DeleteMany(ctx, bson.M{"session_id": sessID, "user_id": c.GetString("user_id")})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Message deletion failed"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "deleted", "session_id": sessID})
}

func (r *Router) handleListDocuments(c *gin.Context) {
	ctx := c.Request.Context()
	cursor, err := r.mongo.Documents.Find(ctx, map[string]interface{}{})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer cursor.Close(ctx)

	var docs []storage.KnowledgeDocument
	if err := cursor.All(ctx, &docs); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"documents": docs,
		"count":     len(docs),
	})
}

func (r *Router) Run(addr string) error {
	return r.engine.Run(addr)
}
