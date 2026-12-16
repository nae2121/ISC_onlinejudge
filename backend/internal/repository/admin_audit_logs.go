package repository

import (
	"context"
	"database/sql"
	"time"

	"github.com/jackc/pgx/v5"
)

type AdminAuditLog struct {
	ID             int64
	ActorUserID    sql.NullInt64
	ActorUsername  sql.NullString
	TargetUserID   sql.NullInt64
	TargetUsername sql.NullString
	TargetType     string
	TargetID       sql.NullInt64
	TargetLabel    sql.NullString
	Action         string
	OldValue       sql.NullString
	NewValue       sql.NullString
	CreatedAt      time.Time
}

type AdminAuditLogFilter struct {
	Actor      string
	Action     string
	TargetType string
	Limit      int
	Offset     int
}

func (s *Store) ListAdminAuditLogs(ctx context.Context, filter AdminAuditLogFilter) ([]AdminAuditLog, error) {
	rows, err := s.pool.Query(ctx, `
SELECT l.id, l.actor_user_id, actor.username, l.target_user_id, target.username,
       subject.target_type, COALESCE(l.target_problem_id, l.target_user_id),
       COALESCE(problem.title, target.username), l.action, l.old_value, l.new_value, l.created_at
FROM admin_audit_logs l
LEFT JOIN users actor ON actor.id = l.actor_user_id
LEFT JOIN users target ON target.id = l.target_user_id
LEFT JOIN problems problem ON problem.id = l.target_problem_id
CROSS JOIN LATERAL (
  SELECT CASE
    WHEN l.target_problem_id IS NOT NULL OR l.action LIKE 'problem.%' THEN 'problem'
    WHEN l.target_user_id IS NOT NULL OR l.action LIKE 'user.%' THEN 'user'
    ELSE ''
  END AS target_type
) subject
WHERE ($1::text = '' OR strpos(lower(actor.username), lower($1)) > 0)
  AND ($2::text = '' OR l.action = $2)
  AND ($3::text = '' OR subject.target_type = $3)
ORDER BY l.created_at DESC, l.id DESC
LIMIT $4 OFFSET $5`, filter.Actor, filter.Action, filter.TargetType, filter.Limit, filter.Offset)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (AdminAuditLog, error) {
		var entry AdminAuditLog
		err := row.Scan(
			&entry.ID, &entry.ActorUserID, &entry.ActorUsername, &entry.TargetUserID, &entry.TargetUsername,
			&entry.TargetType, &entry.TargetID, &entry.TargetLabel, &entry.Action, &entry.OldValue,
			&entry.NewValue, &entry.CreatedAt,
		)
		return entry, err
	})
}
