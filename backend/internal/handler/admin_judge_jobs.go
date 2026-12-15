package handler

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"onlinejudge/backend/internal/repository"
)

type adminJudgeJobResponse struct {
	ID               int64      `json:"id"`
	SubmissionID     int64      `json:"submission_id"`
	Status           string     `json:"status"`
	Priority         int        `json:"priority"`
	Attempts         int        `json:"attempts"`
	LockedBy         string     `json:"locked_by,omitempty"`
	LockedAt         *time.Time `json:"locked_at,omitempty"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`
	SubmissionStatus string     `json:"submission_status"`
	Username         string     `json:"username"`
	ProblemTitle     string     `json:"problem_title"`
	ErrorMessage     string     `json:"error_message,omitempty"`
}

func (s *Server) handleAdminJudgeJobs(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	query := r.URL.Query()
	status := strings.TrimSpace(query.Get("status"))
	switch status {
	case "", repository.JobQueued, repository.JobRunning, repository.JobCompleted, repository.JobFailed:
	default:
		writeError(w, http.StatusBadRequest, "invalid judge job status")
		return
	}

	filter := repository.AdminJudgeJobFilter{
		Status: status,
		Limit:  parseQueryInt(r, "limit", 50),
		Offset: parseQueryInt(r, "offset", 0),
	}
	if rawID := strings.TrimSpace(query.Get("submission_id")); rawID != "" {
		id, err := strconv.ParseInt(rawID, 10, 64)
		if err != nil || id <= 0 {
			writeError(w, http.StatusBadRequest, "invalid submission id")
			return
		}
		filter.SubmissionID = id
	}

	jobs, hasMore, err := s.submissions.ListAdminJudgeJobs(r.Context(), filter)
	if err != nil {
		log.Printf("list admin judge jobs: %v", err)
		writeError(w, http.StatusInternalServerError, "failed to load judge jobs")
		return
	}
	entries := make([]adminJudgeJobResponse, 0, len(jobs))
	for _, job := range jobs {
		entries = append(entries, toAdminJudgeJobResponse(job))
	}
	writeJSON(w, http.StatusOK, struct {
		Jobs    []adminJudgeJobResponse `json:"jobs"`
		HasMore bool                    `json:"has_more"`
	}{Jobs: entries, HasMore: hasMore})
}

func (s *Server) handleAdminJudgeJobDetail(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	parts, ok := pathParts(r.URL.Path, "/api/admin/judge-jobs/")
	if !ok || len(parts) != 1 {
		writeError(w, http.StatusNotFound, "judge job not found")
		return
	}
	id, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusNotFound, "judge job not found")
		return
	}

	job, err := s.submissions.GetAdminJudgeJob(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "judge job not found")
		return
	}
	if err != nil {
		log.Printf("get admin judge job %d: %v", id, err)
		writeError(w, http.StatusInternalServerError, "failed to load judge job")
		return
	}
	writeJSON(w, http.StatusOK, toAdminJudgeJobResponse(job))
}

func toAdminJudgeJobResponse(job repository.AdminJudgeJob) adminJudgeJobResponse {
	return adminJudgeJobResponse{
		ID:               job.ID,
		SubmissionID:     job.SubmissionID,
		Status:           job.Status,
		Priority:         job.Priority,
		Attempts:         job.Attempts,
		LockedBy:         nullString(job.LockedBy),
		LockedAt:         nullTime(job.LockedAt),
		CreatedAt:        job.CreatedAt,
		UpdatedAt:        job.UpdatedAt,
		SubmissionStatus: job.SubmissionStatus,
		Username:         job.Username,
		ProblemTitle:     job.ProblemTitle,
		ErrorMessage:     nullString(job.ErrorMessage),
	}
}
