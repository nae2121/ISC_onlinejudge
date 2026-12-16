package handler

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"

	"onlinejudge/backend/internal/repository"
)

type submissionHistoryResponse struct {
	submissionResponse
	Username      string  `json:"username"`
	ProblemSlug   string  `json:"problem_slug"`
	ProblemTitle  string  `json:"problem_title"`
	ProblemPublic bool    `json:"problem_public"`
	Language      string  `json:"language"`
	TaskLabel     string  `json:"task_label,omitempty"`
	SourceCode    *string `json:"source_code,omitempty"`
}

type submissionHistoryPage struct {
	Submissions []submissionHistoryResponse `json:"submissions"`
	HasMore     bool                        `json:"has_more"`
}

func toSubmissionHistoryResponse(entry repository.SubmissionHistoryEntry) submissionHistoryResponse {
	return submissionHistoryResponse{
		submissionResponse: toSubmissionResponse(entry.Submission, nil),
		Username:           entry.Username,
		ProblemSlug:        entry.ProblemSlug,
		ProblemTitle:       entry.ProblemTitle,
		ProblemPublic:      entry.ProblemPublic,
		Language:           entry.Language,
		TaskLabel:          entry.TaskLabel,
	}
}

func toSubmissionHistoryList(entries []repository.SubmissionHistoryEntry) []submissionHistoryResponse {
	resp := make([]submissionHistoryResponse, 0, len(entries))
	for _, entry := range entries {
		resp = append(resp, toSubmissionHistoryResponse(entry))
	}
	return resp
}

func (s *Server) handleMeSubmissions(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	user, ok := currentUserFromRequest(r)
	if !ok {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return
	}

	limit := parseQueryInt(r, "limit", 50)
	offset := parseQueryInt(r, "offset", 0)
	entries, err := s.submissions.ListUserSubmissionHistory(r.Context(), user.ID, limit, offset)
	if err != nil {
		writeServiceError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, toSubmissionHistoryList(entries))
}

func (s *Server) handleMeSubmissionDetail(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	user, ok := currentUserFromRequest(r)
	if !ok || user.ID <= 0 {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return
	}
	rawID := strings.TrimPrefix(r.URL.Path, "/api/me/submissions/")
	id, err := strconv.ParseInt(rawID, 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusNotFound, "submission not found")
		return
	}
	entry, results, err := s.submissions.GetSubmissionHistory(r.Context(), id, user.ID)
	writeSubmissionHistoryDetail(w, entry, results, err, false)
}

func (s *Server) handleVisibleSubmissions(w http.ResponseWriter, r *http.Request) {
	s.writeVisibleSubmissionHistory(w, r, true)
}

func (s *Server) handleSharedSubmissions(w http.ResponseWriter, r *http.Request) {
	s.writeVisibleSubmissionHistory(w, r, false)
}

func (s *Server) writeVisibleSubmissionHistory(w http.ResponseWriter, r *http.Request, includeOwn bool) {
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	user, _ := currentUserFromRequest(r)
	limit := parseQueryInt(r, "limit", 50)
	offset := parseQueryInt(r, "offset", 0)
	entries, hasMore, err := s.submissions.ListVisibleSubmissionHistory(r.Context(), user.ID, includeOwn, limit, offset)
	if err != nil {
		writeServiceError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, submissionHistoryPage{
		Submissions: toSubmissionHistoryList(entries),
		HasMore:     hasMore,
	})
}

func (s *Server) handleSharedSubmissionDetail(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	rawID := strings.TrimPrefix(r.URL.Path, "/api/submissions/shared/")
	id, err := strconv.ParseInt(rawID, 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusNotFound, "submission not found")
		return
	}
	user, _ := currentUserFromRequest(r)
	entry, results, err := s.submissions.GetSharedSubmissionHistory(r.Context(), id, user.ID)
	writeSubmissionHistoryDetail(w, entry, results, err, false)
}

func writeSubmissionHistoryDetail(w http.ResponseWriter, entry repository.SubmissionHistoryEntry, results []repository.SubmissionResult, err error, includeDiagnostics bool) {
	w.Header().Set("Cache-Control", "private, no-store")
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "submission not found")
		return
	}
	if err != nil {
		writeServiceError(w, err)
		return
	}

	resp := toSubmissionHistoryResponse(entry)
	resp.SourceCode = &entry.SourceCode
	for _, result := range results {
		item := submissionResultResponse{
			ID:              result.ID,
			Status:          result.Status,
			ExecutionTimeMS: result.ExecutionTimeMS,
			MemoryKB:        result.MemoryKB,
		}
		if includeDiagnostics {
			item.TestCaseID = nullInt64(result.TestCaseID)
			item.ErrorMessage = nullString(result.ErrorMessage)
		}
		resp.Results = append(resp.Results, item)
	}
	writeJSON(w, http.StatusOK, resp)
}
