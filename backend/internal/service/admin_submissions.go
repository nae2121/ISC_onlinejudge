package service

import (
	"context"

	"onlinejudge/backend/internal/repository"
)

func (s *SubmissionService) ListAdminSubmissions(ctx context.Context, filter repository.AdminSubmissionFilter) ([]repository.SubmissionHistoryEntry, error) {
	return s.store.ListAdminSubmissions(ctx, filter)
}
