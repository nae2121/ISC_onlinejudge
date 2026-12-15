package service

import (
	"context"

	"onlinejudge/backend/internal/repository"
)

func (s *UserService) ListAdminAuditLogs(ctx context.Context, filter repository.AdminAuditLogFilter) ([]repository.AdminAuditLog, bool, error) {
	limit := min(max(filter.Limit, 1), 100)
	filter.Limit = limit + 1
	filter.Offset = max(filter.Offset, 0)
	logs, err := s.store.ListAdminAuditLogs(ctx, filter)
	if err != nil {
		return nil, false, err
	}
	if len(logs) > limit {
		return logs[:limit], true, nil
	}
	return logs, false, nil
}
