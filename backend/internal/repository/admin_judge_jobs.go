package repository

import (
	"context"
	"database/sql"
	"time"

	"github.com/jackc/pgx/v5"
)

type AdminJudgeJob struct {
	ID               int64
	SubmissionID     int64
	Status           string
	Priority         int
	Attempts         int
	LockedBy         sql.NullString
	LockedAt         sql.NullTime
	CreatedAt        time.Time
	UpdatedAt        time.Time
	SubmissionStatus string
	Username         string
	ProblemTitle     string
	ErrorMessage     sql.NullString
}

type AdminJudgeJobFilter struct {
	Status       string
	SubmissionID int64
	Limit        int
	Offset       int
}

const adminJudgeJobColumns = `
j.id, j.submission_id, j.status, j.priority, j.attempts, j.locked_by, j.locked_at,
j.created_at, j.updated_at, s.status, u.username, p.title
`

const adminJudgeJobJoins = `
FROM judge_jobs j
JOIN submissions s ON s.id = j.submission_id
JOIN users u ON u.id = s.user_id
JOIN problems p ON p.id = s.problem_id
`

func (s *Store) ListAdminJudgeJobs(ctx context.Context, filter AdminJudgeJobFilter) ([]AdminJudgeJob, error) {
	rows, err := s.pool.Query(ctx, `SELECT `+adminJudgeJobColumns+adminJudgeJobJoins+`
WHERE ($1::text = '' OR j.status = $1)
  AND ($2::bigint = 0 OR j.submission_id = $2)
ORDER BY j.created_at DESC, j.id DESC
LIMIT $3 OFFSET $4`, filter.Status, filter.SubmissionID, filter.Limit, filter.Offset)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (AdminJudgeJob, error) {
		return scanAdminJudgeJob(row, false)
	})
}

func (s *Store) GetAdminJudgeJob(ctx context.Context, id int64) (AdminJudgeJob, error) {
	row := s.pool.QueryRow(ctx, `SELECT `+adminJudgeJobColumns+`,
(SELECT r.error_message
 FROM submission_results r
 WHERE j.status = 'failed' AND r.submission_id = j.submission_id
   AND r.status = 'IE' AND r.error_message IS NOT NULL
 ORDER BY r.id DESC LIMIT 1)
`+adminJudgeJobJoins+`
WHERE j.id = $1`, id)
	return scanAdminJudgeJob(row, true)
}

func scanAdminJudgeJob(row submissionScanner, includeError bool) (AdminJudgeJob, error) {
	var job AdminJudgeJob
	fields := []any{
		&job.ID,
		&job.SubmissionID,
		&job.Status,
		&job.Priority,
		&job.Attempts,
		&job.LockedBy,
		&job.LockedAt,
		&job.CreatedAt,
		&job.UpdatedAt,
		&job.SubmissionStatus,
		&job.Username,
		&job.ProblemTitle,
	}
	if includeError {
		fields = append(fields, &job.ErrorMessage)
	}
	err := row.Scan(fields...)
	return job, err
}
