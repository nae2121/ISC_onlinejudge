package service

import (
	"context"
	"database/sql"
	"errors"

	"github.com/jackc/pgx/v5"

	"onlinejudge/backend/internal/repository"
)

var ErrProblemReferenceRequired = errors.New("problem_id or problem_slug is required")

type SubmissionService struct {
	store           *repository.Store
	defaultPriority int
}

type CreateSubmissionInput struct {
	UserID      int64
	ProblemID   int64
	ProblemSlug string
	LanguageID  int64
	SourceCode  string
	Priority    int
}

type SubmissionWithResults struct {
	Submission repository.Submission
	Results    []repository.SubmissionResult
}

func NewSubmissionService(store *repository.Store, defaultPriority int) *SubmissionService {
	return &SubmissionService{
		store:           store,
		defaultPriority: defaultPriority,
	}
}

func (s *SubmissionService) Submit(ctx context.Context, input CreateSubmissionInput) (repository.Submission, error) {
	problemID := input.ProblemID
	if problemID == 0 {
		if input.ProblemSlug == "" {
			return repository.Submission{}, ErrProblemReferenceRequired
		}
		problem, err := s.store.GetProblemBySlug(ctx, input.ProblemSlug)
		if err != nil {
			return repository.Submission{}, err
		}
		problemID = problem.ID
	}

	input.ProblemID = problemID
	return s.submit(ctx, input, sql.NullInt64{}, sql.NullInt64{})
}

func (s *SubmissionService) SubmitContest(ctx context.Context, input CreateSubmissionInput, contestID int64, task repository.ContestTask) (repository.Submission, error) {
	input.ProblemID = task.ProblemID
	return s.submit(ctx, input, sql.NullInt64{Int64: contestID, Valid: true}, sql.NullInt64{Int64: task.ID, Valid: true})
}

func (s *SubmissionService) submit(ctx context.Context, input CreateSubmissionInput, contestID, contestProblemID sql.NullInt64) (repository.Submission, error) {
	lang, err := s.store.GetLanguageByID(ctx, input.LanguageID)
	if err != nil {
		return repository.Submission{}, err
	}
	if !lang.IsActive {
		return repository.Submission{}, pgx.ErrNoRows
	}

	priority := input.Priority
	if priority == 0 {
		priority = s.defaultPriority
	}

	return s.store.CreateSubmissionWithJob(ctx, repository.CreateSubmissionParams{
		UserID:           input.UserID,
		ProblemID:        input.ProblemID,
		LanguageID:       input.LanguageID,
		SourceCode:       input.SourceCode,
		Priority:         priority,
		ContestID:        contestID,
		ContestProblemID: contestProblemID,
	})
}

func (s *SubmissionService) Get(ctx context.Context, id, viewerID int64) (SubmissionWithResults, error) {
	submission, err := s.store.GetOrdinarySubmission(ctx, id, viewerID)
	if err != nil {
		return SubmissionWithResults{}, err
	}
	results, err := s.store.ListSubmissionResults(ctx, id)
	if err != nil {
		return SubmissionWithResults{}, err
	}
	return SubmissionWithResults{Submission: submission, Results: results}, nil
}

func (s *SubmissionService) ListUserSubmissionHistory(ctx context.Context, userID int64, limit, offset int) ([]repository.SubmissionHistoryEntry, error) {
	return s.store.ListUserSubmissionHistory(ctx, userID, submissionHistoryLimit(limit), max(0, offset))
}

func (s *SubmissionService) GetSubmissionHistory(ctx context.Context, id, userID int64) (repository.SubmissionHistoryEntry, []repository.SubmissionResult, error) {
	entry, err := s.store.GetSubmissionHistory(ctx, id, userID)
	if err != nil {
		return repository.SubmissionHistoryEntry{}, nil, err
	}
	results, err := s.submissionHistoryResults(ctx, entry)
	return entry, results, err
}

func (s *SubmissionService) ListVisibleSubmissionHistory(ctx context.Context, viewerID int64, includeOwn bool, limit, offset int) ([]repository.SubmissionHistoryEntry, bool, error) {
	limit = submissionHistoryLimit(limit)
	entries, err := s.store.ListVisibleSubmissionHistory(ctx, viewerID, includeOwn, limit+1, max(0, offset))
	return submissionHistoryPage(entries, limit, err)
}

func (s *SubmissionService) ListContestSubmissionHistory(ctx context.Context, contestID, userID int64, label string, limit, offset int) ([]repository.SubmissionHistoryEntry, bool, error) {
	limit = submissionHistoryLimit(limit)
	entries, err := s.store.ListContestSubmissionHistory(ctx, contestID, userID, label, limit+1, max(0, offset))
	return submissionHistoryPage(entries, limit, err)
}

func submissionHistoryPage(entries []repository.SubmissionHistoryEntry, limit int, err error) ([]repository.SubmissionHistoryEntry, bool, error) {
	if err != nil {
		return nil, false, err
	}
	if len(entries) > limit {
		return entries[:limit], true, nil
	}
	return entries, false, nil
}

func (s *SubmissionService) GetContestSubmissionHistory(ctx context.Context, contestID, userID, id int64) (repository.SubmissionHistoryEntry, []repository.SubmissionResult, error) {
	entry, err := s.store.GetContestSubmissionHistory(ctx, contestID, userID, id)
	if err != nil {
		return repository.SubmissionHistoryEntry{}, nil, err
	}
	results, err := s.submissionHistoryResults(ctx, entry)
	return entry, results, err
}

func (s *SubmissionService) GetSharedSubmissionHistory(ctx context.Context, id, viewerID int64) (repository.SubmissionHistoryEntry, []repository.SubmissionResult, error) {
	entry, err := s.store.GetSharedSubmissionHistory(ctx, id, viewerID)
	if err != nil {
		return repository.SubmissionHistoryEntry{}, nil, err
	}
	results, err := s.submissionHistoryResults(ctx, entry)
	return entry, results, err
}

func (s *SubmissionService) submissionHistoryResults(ctx context.Context, entry repository.SubmissionHistoryEntry) ([]repository.SubmissionResult, error) {
	if entry.Status == repository.SubmissionWaitingJudge {
		return nil, nil
	}
	return s.store.ListSubmissionResults(ctx, entry.ID)
}

func submissionHistoryLimit(limit int) int {
	if limit <= 0 || limit > 100 {
		return 50
	}
	return limit
}
