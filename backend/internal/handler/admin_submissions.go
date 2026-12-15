package handler

import (
	"log"
	"net/http"
	"strconv"
	"strings"

	"onlinejudge/backend/internal/repository"
)

func (s *Server) handleAdminSubmissions(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	query := r.URL.Query()
	status := strings.TrimSpace(query.Get("status"))
	switch status {
	case "", repository.SubmissionWaitingJudge, repository.SubmissionAccepted,
		repository.SubmissionWrongAnswer, repository.SubmissionTLE, repository.SubmissionMLE,
		repository.SubmissionRuntimeError, repository.SubmissionCompileError,
		repository.SubmissionOutputLimit, repository.SubmissionInternalErr:
	default:
		writeError(w, http.StatusBadRequest, "invalid submission status")
		return
	}

	limit := min(max(parseQueryInt(r, "limit", 50), 1), 100)
	submissions, err := s.submissions.ListAdminSubmissions(r.Context(), repository.AdminSubmissionFilter{
		Username: strings.TrimPrefix(strings.TrimSpace(query.Get("username")), "@"),
		Problem:  strings.TrimSpace(query.Get("problem")),
		Status:   status,
		Limit:    limit + 1,
		Offset:   max(parseQueryInt(r, "offset", 0), 0),
	})
	if err != nil {
		log.Printf("list admin submissions: %v", err)
		writeError(w, http.StatusInternalServerError, "failed to load submissions")
		return
	}

	hasMore := len(submissions) > limit
	if hasMore {
		submissions = submissions[:limit]
	}
	writeJSON(w, http.StatusOK, submissionHistoryPage{
		Submissions: toSubmissionHistoryList(submissions),
		HasMore:     hasMore,
	})
}

func (s *Server) handleAdminSubmissionDetail(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	parts, ok := pathParts(r.URL.Path, "/api/admin/submissions/")
	if !ok || len(parts) != 1 {
		writeError(w, http.StatusNotFound, "submission not found")
		return
	}
	id, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusNotFound, "submission not found")
		return
	}
	entry, results, err := s.submissions.GetSubmissionHistory(r.Context(), id, 0)
	writeSubmissionHistoryDetail(w, entry, results, err, true)
}
