package handler

import (
	"database/sql"
	"log"
	"net/http"
	"strings"
	"time"

	"onlinejudge/backend/internal/repository"
)

type adminAuditLogResponse struct {
	ID             int64     `json:"id"`
	ActorUserID    *int64    `json:"actor_user_id,omitempty"`
	ActorUsername  string    `json:"actor_username,omitempty"`
	TargetUserID   *int64    `json:"target_user_id,omitempty"`
	TargetUsername string    `json:"target_username,omitempty"`
	TargetType     string    `json:"target_type,omitempty"`
	TargetID       *int64    `json:"target_id,omitempty"`
	TargetLabel    string    `json:"target_label,omitempty"`
	Action         string    `json:"action"`
	OldValue       *string   `json:"old_value,omitempty"`
	NewValue       *string   `json:"new_value,omitempty"`
	CreatedAt      time.Time `json:"created_at"`
}

func (s *Server) handleAdminAuditLogs(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	query := r.URL.Query()
	filter := repository.AdminAuditLogFilter{
		Actor:      strings.TrimPrefix(strings.TrimSpace(query.Get("actor")), "@"),
		Action:     strings.TrimSpace(query.Get("action")),
		TargetType: strings.TrimSpace(query.Get("target_type")),
		Limit:      parseQueryInt(r, "limit", 50),
		Offset:     parseQueryInt(r, "offset", 0),
	}
	if filter.TargetType != "" && filter.TargetType != "user" && filter.TargetType != "problem" {
		writeError(w, http.StatusBadRequest, "invalid audit log target type")
		return
	}

	logs, hasMore, err := s.users.ListAdminAuditLogs(r.Context(), filter)
	if err != nil {
		log.Printf("list admin audit logs: %v", err)
		writeError(w, http.StatusInternalServerError, "failed to load admin audit logs")
		return
	}
	entries := make([]adminAuditLogResponse, 0, len(logs))
	for _, entry := range logs {
		entries = append(entries, adminAuditLogResponse{
			ID:             entry.ID,
			ActorUserID:    nullInt64(entry.ActorUserID),
			ActorUsername:  nullString(entry.ActorUsername),
			TargetUserID:   nullInt64(entry.TargetUserID),
			TargetUsername: nullString(entry.TargetUsername),
			TargetType:     entry.TargetType,
			TargetID:       nullInt64(entry.TargetID),
			TargetLabel:    nullString(entry.TargetLabel),
			Action:         entry.Action,
			OldValue:       auditLogValue(entry.OldValue),
			NewValue:       auditLogValue(entry.NewValue),
			CreatedAt:      entry.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, struct {
		Logs    []adminAuditLogResponse `json:"logs"`
		HasMore bool                    `json:"has_more"`
	}{Logs: entries, HasMore: hasMore})
}

func auditLogValue(value sql.NullString) *string {
	if value.Valid {
		return &value.String
	}
	return nil
}
