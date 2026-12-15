package repository

import "context"

type AdminSubmissionFilter struct {
	Username string
	Problem  string
	Status   string
	Limit    int
	Offset   int
}

func (s *Store) ListAdminSubmissions(ctx context.Context, filter AdminSubmissionFilter) ([]SubmissionHistoryEntry, error) {
	return collectSubmissionHistory(s.pool.Query(ctx, `SELECT `+submissionHistoryColumns+submissionHistoryJoins+`
WHERE ($1::text = '' OR strpos(lower(u.username), lower($1)) > 0)
  AND ($2::text = '' OR strpos(lower(p.title), lower($2)) > 0 OR strpos(lower(p.slug), lower($2)) > 0)
  AND ($3::text = '' OR s.status = $3)
ORDER BY s.submitted_at DESC, s.id DESC
LIMIT $4 OFFSET $5`, filter.Username, filter.Problem, filter.Status, filter.Limit, filter.Offset))
}
