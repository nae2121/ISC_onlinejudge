package repository

import (
	"context"

	"github.com/jackc/pgx/v5"
)

type SubmissionHistoryEntry struct {
	Submission
	Username      string
	ProblemSlug   string
	ProblemTitle  string
	ProblemPublic bool
	Language      string
}

const submissionHistoryColumns = `
s.id, s.user_id, s.problem_id, s.language_id, s.status, s.score,
s.max_time_ms, s.max_memory_kb, s.submitted_at, s.judged_at,
u.username, p.slug, p.title, p.is_public, l.name
`

const submissionHistoryJoins = `
FROM submissions s
JOIN users u ON u.id = s.user_id
JOIN problems p ON p.id = s.problem_id
JOIN languages l ON l.id = s.language_id
`

const sharedSubmissionFilter = `u.share_submissions AND u.is_active AND p.is_public`

func (s *Store) ListUserSubmissionHistory(ctx context.Context, userID int64, limit, offset int) ([]SubmissionHistoryEntry, error) {
	return collectSubmissionHistory(s.pool.Query(ctx, `SELECT `+submissionHistoryColumns+submissionHistoryJoins+`
WHERE s.user_id = $1
ORDER BY s.submitted_at DESC, s.id DESC
LIMIT $2 OFFSET $3`, userID, limit, offset))
}

// GetSubmissionHistory restricts the lookup to the given user when userID is nonzero.
func (s *Store) GetSubmissionHistory(ctx context.Context, id, userID int64) (SubmissionHistoryEntry, error) {
	row := s.pool.QueryRow(ctx, `SELECT `+submissionHistoryColumns+`, s.source_code`+submissionHistoryJoins+`
WHERE s.id = $1 AND ($2::bigint = 0 OR s.user_id = $2)`, id, userID)
	return scanSubmissionHistory(row, true)
}

func (s *Store) ListVisibleSubmissionHistory(ctx context.Context, viewerID *int64, limit, offset int) ([]SubmissionHistoryEntry, error) {
	return collectSubmissionHistory(s.pool.Query(ctx, `SELECT `+submissionHistoryColumns+submissionHistoryJoins+`
WHERE s.user_id = $1 OR (`+sharedSubmissionFilter+`)
ORDER BY s.submitted_at DESC, s.id DESC
LIMIT $2 OFFSET $3`, viewerID, limit, offset))
}

func collectSubmissionHistory(rows pgx.Rows, err error) ([]SubmissionHistoryEntry, error) {
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (SubmissionHistoryEntry, error) {
		return scanSubmissionHistory(row, false)
	})
}

func (s *Store) GetSharedSubmissionHistory(ctx context.Context, id int64) (SubmissionHistoryEntry, error) {
	row := s.pool.QueryRow(ctx, `SELECT `+submissionHistoryColumns+`, s.source_code`+submissionHistoryJoins+`
WHERE s.id = $1 AND `+sharedSubmissionFilter, id)
	return scanSubmissionHistory(row, true)
}

func scanSubmissionHistory(row submissionScanner, includeSource bool) (SubmissionHistoryEntry, error) {
	var entry SubmissionHistoryEntry
	fields := []any{
		&entry.ID,
		&entry.UserID,
		&entry.ProblemID,
		&entry.LanguageID,
		&entry.Status,
		&entry.Score,
		&entry.MaxTimeMS,
		&entry.MaxMemoryKB,
		&entry.SubmittedAt,
		&entry.JudgedAt,
		&entry.Username,
		&entry.ProblemSlug,
		&entry.ProblemTitle,
		&entry.ProblemPublic,
		&entry.Language,
	}
	if includeSource {
		fields = append(fields, &entry.SourceCode)
	}
	err := row.Scan(fields...)
	return entry, err
}
