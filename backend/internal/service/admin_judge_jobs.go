package service

import (
	"context"

	"onlinejudge/backend/internal/repository"
)

func (s *SubmissionService) ListAdminJudgeJobs(ctx context.Context, filter repository.AdminJudgeJobFilter) ([]repository.AdminJudgeJob, bool, error) {
	limit := min(max(filter.Limit, 1), 100)
	filter.Limit = limit + 1
	filter.Offset = max(filter.Offset, 0)
	jobs, err := s.store.ListAdminJudgeJobs(ctx, filter)
	if err != nil {
		return nil, false, err
	}
	if len(jobs) > limit {
		return jobs[:limit], true, nil
	}
	return jobs, false, nil
}

func (s *SubmissionService) GetAdminJudgeJob(ctx context.Context, id int64) (repository.AdminJudgeJob, error) {
	return s.store.GetAdminJudgeJob(ctx, id)
}
