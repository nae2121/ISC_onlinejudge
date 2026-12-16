package service

import (
	"context"
	"database/sql"
	"encoding/json"
	"log"
	"time"

	"onlinejudge/backend/internal/repository"
)

type adminProblemChange struct {
	before repository.AdminProblem
	after  repository.AdminProblem
	files  []string
}

func (s *ProblemService) auditAdminProblem(ctx context.Context, actorUserID int64, action string, apply func(*repository.Store, *adminProblemChange) error) (repository.AdminProblem, error) {
	var change adminProblemChange
	err := s.store.WithTransaction(ctx, func(tx *repository.Store) (err error) {
		defer func() {
			if err != nil && len(change.files) > 0 {
				s.removeStagedAdminTestCases(ctx, change.files)
			}
		}()

		if err := apply(tx, &change); err != nil {
			return err
		}
		oldValue, err := adminProblemAuditValue(change.before)
		if err != nil {
			return err
		}
		newValue, err := adminProblemAuditValue(change.after)
		if err != nil {
			return err
		}
		return tx.InsertAdminAuditLog(ctx, repository.AdminAuditLogParams{
			ActorUserID:     actorUserID,
			TargetProblemID: change.after.ID,
			Action:          action,
			OldValue:        oldValue,
			NewValue:        newValue,
		})
	})
	if err != nil {
		return repository.AdminProblem{}, err
	}
	return change.after, nil
}

func (s *ProblemService) removeStagedAdminTestCases(ctx context.Context, files []string) {
	cleanupCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	for _, path := range files {
		if err := s.storage.Delete(cleanupCtx, path); err != nil {
			log.Printf("remove staged test case file %s: %v", path, err)
		}
	}
}

func adminProblemAuditValue(problem repository.AdminProblem) (sql.NullString, error) {
	if problem.ID == 0 {
		return sql.NullString{}, nil
	}
	value, err := json.Marshal(struct {
		ID              int64  `json:"id"`
		Title           string `json:"title"`
		Slug            string `json:"slug"`
		ProblemCode     string `json:"problem_code"`
		Status          string `json:"status"`
		TimeLimitMS     int    `json:"time_limit_ms"`
		MemoryLimitKB   int    `json:"memory_limit_kb"`
		Score           int    `json:"score"`
		TestCaseCount   int    `json:"test_case_count"`
		SampleCaseCount int    `json:"sample_case_count"`
	}{
		ID:              problem.ID,
		Title:           problem.Title,
		Slug:            problem.Slug,
		ProblemCode:     problem.ProblemCode,
		Status:          problem.Status,
		TimeLimitMS:     problem.TimeLimitMS,
		MemoryLimitKB:   problem.MemoryLimitKB,
		Score:           problem.Score,
		TestCaseCount:   problem.TestCaseCount,
		SampleCaseCount: problem.SampleCaseCount,
	})
	return sql.NullString{String: string(value), Valid: err == nil}, err
}
