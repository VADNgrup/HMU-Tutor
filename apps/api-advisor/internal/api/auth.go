package api

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

// Validate the same login session as Tutor (supports Authorization Bearer header, X-API-Token, and session_id cookie).
func (r *Router) authenticate(c *gin.Context) {
	var token string

	// 1. Check Authorization: Bearer <token>
	authHeader := c.GetHeader("Authorization")
	if authHeader != "" {
		parts := strings.SplitN(authHeader, " ", 2)
		if len(parts) == 2 && strings.EqualFold(parts[0], "bearer") {
			token = strings.TrimSpace(parts[1])
		} else {
			token = strings.TrimSpace(authHeader)
		}
	}

	// 2. Check X-API-Key or X-API-Token header
	if token == "" {
		token = strings.TrimSpace(c.GetHeader("X-API-Key"))
	}
	if token == "" {
		token = strings.TrimSpace(c.GetHeader("X-API-Token"))
	}

	// 3. Fallback to session_id Cookie
	if token == "" {
		cookieToken, err := c.Cookie("session_id")
		if err == nil {
			token = strings.TrimSpace(cookieToken)
		}
	}

	if token == "" {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Not authenticated. Missing API Key or session token"})
		return
	}

	// 4. Check if token is the Partner API Key
	if token == "hmu-advisor" {
		partnerUserID := c.GetHeader("X-User-Id")
		if partnerUserID == "" {
			partnerUserID = "partner_hmu_advisor"
		}
		c.Set("user_id", partnerUserID)
		c.Next()
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Second)
	defer cancel()

	var session struct {
		UserID primitive.ObjectID `bson:"user_id"`
	}
	err := r.mongo.Database.Collection("refresh_tokens").FindOne(ctx, bson.M{
		"token": token, "is_revoked": false, "expires_at": bson.M{"$gt": time.Now()},
	}).Decode(&session)
	if err == nil {
		err = r.mongo.Database.Collection("users").FindOne(ctx, bson.M{
			"_id": session.UserID, "is_active": true,
		}).Err()
	}
	if err != nil {
		status, message := http.StatusServiceUnavailable, "Authentication unavailable"
		if errors.Is(err, mongo.ErrNoDocuments) {
			status, message = http.StatusUnauthorized, "Invalid or expired session"
		}
		c.AbortWithStatusJSON(status, gin.H{"error": message})
		return
	}
	c.Set("user_id", session.UserID.Hex())
	c.Next()
}

func (r *Router) ownsSession(c *gin.Context, sessionID string) bool {
	err := r.mongo.Sessions.FindOne(c.Request.Context(), bson.M{
		"_id": sessionID, "user_id": c.GetString("user_id"),
	}).Err()
	if err != nil {
		status, message := http.StatusInternalServerError, "Session lookup failed"
		if errors.Is(err, mongo.ErrNoDocuments) {
			status, message = http.StatusNotFound, "Session not found"
		}
		c.AbortWithStatusJSON(status, gin.H{"error": message})
		return false
	}
	return true
}
