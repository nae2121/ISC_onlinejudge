package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"onlinejudge/backend/internal/repository"
	"onlinejudge/backend/internal/service"
)

type contestResponse struct {
	ID            int64     `json:"id"`
	Slug          string    `json:"slug"`
	Title         string    `json:"title"`
	Description   string    `json:"description"`
	StartAt       time.Time `json:"start_at"`
	EndAt         time.Time `json:"end_at"`
	IsPublic      bool      `json:"is_public"`
	AllowAfterEnd bool      `json:"allow_after_end"`
	Status        string    `json:"status"`
	Registered    bool      `json:"is_registered"`
	CanViewTasks  bool      `json:"can_view_tasks"`
	CanSubmit     bool      `json:"can_submit"`
}

func toContestResponse(contest repository.PublicContest) contestResponse {
	return contestResponse{
		ID: contest.ID, Slug: contest.Slug, Title: contest.Title, Description: contest.Description,
		StartAt: contest.StartAt, EndAt: contest.EndAt, IsPublic: true, AllowAfterEnd: contest.AllowAfterEnd,
		Status: contest.Phase, Registered: contest.Registered, CanViewTasks: service.ContestCanViewTasks(contest),
		CanSubmit: service.ContestCanSubmit(contest),
	}
}

type contestTaskResponse struct {
	ID         int64  `json:"id"`
	ProblemID  int64  `json:"problem_id"`
	Label      string `json:"label"`
	OrderIndex int    `json:"order_index"`
	Score      int    `json:"score"`
	Title      string `json:"title"`
	Slug       string `json:"slug"`
}

func toContestTaskResponse(task repository.ContestTask) contestTaskResponse {
	return contestTaskResponse{
		ID: task.ID, ProblemID: task.ProblemID, Label: task.Label, OrderIndex: task.OrderIndex,
		Score: task.Score, Title: task.Title, Slug: task.Slug,
	}
}

func contestTaskResponses(tasks []repository.ContestTask) []contestTaskResponse {
	rows := make([]contestTaskResponse, 0, len(tasks))
	for _, task := range tasks {
		rows = append(rows, toContestTaskResponse(task))
	}
	return rows
}

func (s *Server) handleContests(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	user, _ := currentUserFromRequest(r)
	contests, err := s.contests.ListPublic(r.Context(), user.ID)
	if err != nil {
		writeContestError(w, err)
		return
	}
	rows := make([]contestResponse, 0, len(contests))
	for _, contest := range contests {
		rows = append(rows, toContestResponse(contest))
	}
	writeJSON(w, http.StatusOK, map[string]any{"contests": rows})
}

func (s *Server) handleContest(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	parts, ok := pathParts(r.URL.Path, "/api/contests/")
	if !ok || len(parts) == 0 {
		writeError(w, http.StatusNotFound, "contest route not found")
		return
	}
	ctx := r.Context()
	user, signedIn := currentUserFromRequest(r)
	slug := parts[0]
	if len(parts) == 1 {
		if r.Method != http.MethodGet {
			writeError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		contest, err := s.contests.GetPublic(ctx, slug, user.ID)
		if err != nil {
			writeContestError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, toContestResponse(contest))
		return
	}
	if !signedIn {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return
	}
	if len(parts) == 2 && parts[1] == "register" {
		if r.Method != http.MethodPost {
			writeError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		contest, err := s.contests.Register(ctx, slug, user.ID)
		if err != nil {
			writeContestError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, toContestResponse(contest))
		return
	}

	contest, err := s.contests.GetForParticipant(ctx, slug, user.ID)
	if err != nil {
		writeContestError(w, err)
		return
	}
	switch {
	case parts[1] == "tasks":
		s.handleContestTasks(w, r, contest, user.ID, parts[2:])
	case parts[1] == "submissions" && len(parts) <= 3:
		s.handleContestSubmissions(w, r, contest, user.ID, parts[2:])
	case parts[1] == "standings" && len(parts) == 2:
		s.handleContestStandings(w, r, contest.ID)
	default:
		writeError(w, http.StatusNotFound, "contest route not found")
	}
}

func (s *Server) handleContestTasks(w http.ResponseWriter, r *http.Request, contest repository.PublicContest, userID int64, parts []string) {
	ctx := r.Context()
	if len(parts) == 0 && r.Method == http.MethodGet {
		tasks, err := s.contests.ListTasks(ctx, contest.ID)
		if err != nil {
			writeContestError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"tasks": contestTaskResponses(tasks)})
		return
	}
	if len(parts) == 0 || len(parts) > 2 || (len(parts) == 2 && parts[1] != "submissions") {
		writeError(w, http.StatusNotFound, "contest task route not found")
		return
	}
	task, err := s.contests.GetTask(ctx, contest.ID, parts[0])
	if err != nil {
		writeContestError(w, err)
		return
	}
	if len(parts) == 2 {
		s.submitContestTask(w, r, contest, task, userID)
		return
	}
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	problem, cases, err := s.problems.ContestProblemWithSamples(ctx, task)
	if err != nil {
		writeContestError(w, err)
		return
	}
	detail := toProblemDetailResponse(problem, cases)
	writeJSON(w, http.StatusOK, struct {
		problemDetailResponse
		Contest contestResponse     `json:"contest"`
		Task    contestTaskResponse `json:"task"`
	}{detail, toContestResponse(contest), toContestTaskResponse(task)})
}

func (s *Server) submitContestTask(w http.ResponseWriter, r *http.Request, contest repository.PublicContest, task repository.ContestTask, userID int64) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	if !service.ContestCanSubmit(contest) {
		writeContestError(w, service.ErrContestSubmitClosed)
		return
	}
	var req struct {
		LanguageID int64  `json:"language_id"`
		SourceCode string `json:"source_code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if req.LanguageID <= 0 || strings.TrimSpace(req.SourceCode) == "" {
		writeError(w, http.StatusBadRequest, "language_id and source_code are required")
		return
	}
	submission, err := s.submissions.SubmitContest(r.Context(), service.CreateSubmissionInput{
		UserID: userID, LanguageID: req.LanguageID, SourceCode: req.SourceCode,
	}, contest.ID, task)
	if err != nil {
		writeContestError(w, err)
		return
	}
	writeJSON(w, http.StatusAccepted, toSubmissionResponse(submission, nil))
}

func (s *Server) handleContestSubmissions(w http.ResponseWriter, r *http.Request, contest repository.PublicContest, userID int64, parts []string) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	if len(parts) == 1 {
		id, err := strconv.ParseInt(parts[0], 10, 64)
		if err != nil || id <= 0 {
			writeError(w, http.StatusNotFound, "submission not found")
			return
		}
		entry, results, err := s.submissions.GetContestSubmissionHistory(r.Context(), contest.ID, userID, id)
		writeSubmissionHistoryDetail(w, entry, results, err, false)
		return
	}
	limit := parseQueryInt(r, "limit", 50)
	offset := parseQueryInt(r, "offset", 0)
	label := r.URL.Query().Get("label")
	entries, more, err := s.submissions.ListContestSubmissionHistory(r.Context(), contest.ID, userID, label, limit, offset)
	if err != nil {
		writeContestError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, submissionHistoryPage{Submissions: toSubmissionHistoryList(entries), HasMore: more})
}

func (s *Server) handleContestStandings(w http.ResponseWriter, r *http.Request, contestID int64) {
	if r.Method != http.MethodGet {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	tasks, err := s.contests.ListTasks(r.Context(), contestID)
	if err != nil {
		writeContestError(w, err)
		return
	}
	results, err := s.contests.Standings(r.Context(), contestID)
	if err != nil {
		writeContestError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"tasks": contestTaskResponses(tasks), "standings": results})
}

func writeContestError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, service.ErrContestRegistrationRequired), errors.Is(err, service.ErrContestRegistrationClosed),
		errors.Is(err, service.ErrContestAccessClosed), errors.Is(err, service.ErrContestSubmitClosed):
		writeError(w, http.StatusForbidden, err.Error())
	default:
		writeServiceError(w, err)
	}
}
