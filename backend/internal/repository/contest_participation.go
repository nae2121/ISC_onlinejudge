package repository

import (
	"context"
	"database/sql"
	"time"

	"github.com/jackc/pgx/v5"
)

type PublicContest struct {
	ID            int64
	Slug          string
	Title         string
	Description   string
	StartAt       time.Time
	EndAt         time.Time
	AllowAfterEnd bool
	Registered    bool
	Phase         string
}

type ContestTask struct {
	ID         int64
	ProblemID  int64
	Label      string
	OrderIndex int
	Score      int
	Title      string
	Slug       string
}

type ContestTaskLocation struct {
	ContestSlug string
	Label       string
}

type ContestStandingResult struct {
	UserID      int64
	Username    string
	DisplayName string
	Label       sql.NullString
	MaxScore    int
	Attempts    int
	AcceptedAt  sql.NullTime
	Status      string
}

const publicContestColumns = `
c.id, c.slug, c.title, c.description, c.start_at, c.end_at, c.allow_after_end,
EXISTS (
  SELECT 1 FROM contest_participants participant
  WHERE participant.contest_id = c.id AND participant.user_id = $1
    AND participant.status = 'registered'
),
CASE WHEN statement_timestamp() < c.start_at THEN 'upcoming'
     WHEN statement_timestamp() < c.end_at THEN 'running'
     ELSE 'ended' END
`

func (s *Store) ListPublicContests(ctx context.Context, userID int64) ([]PublicContest, error) {
	rows, err := s.pool.Query(ctx, `SELECT `+publicContestColumns+`
FROM contests c
WHERE c.is_public
ORDER BY c.start_at DESC, c.id DESC`, userID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (PublicContest, error) {
		return scanPublicContest(row)
	})
}

func (s *Store) GetPublicContest(ctx context.Context, userID int64, slug string) (PublicContest, error) {
	return scanPublicContest(s.pool.QueryRow(ctx, `SELECT `+publicContestColumns+`
FROM contests c
WHERE c.is_public AND c.slug = $2`, userID, slug))
}

func scanPublicContest(row submissionScanner) (PublicContest, error) {
	var contest PublicContest
	err := row.Scan(&contest.ID, &contest.Slug, &contest.Title, &contest.Description,
		&contest.StartAt, &contest.EndAt, &contest.AllowAfterEnd, &contest.Registered, &contest.Phase)
	return contest, err
}

func (s *Store) RegisterContestParticipant(ctx context.Context, contestID, userID int64) error {
	var id int64
	return s.pool.QueryRow(ctx, `
INSERT INTO contest_participants (contest_id, user_id, status)
SELECT c.id, $2, 'registered'
FROM contests c
WHERE c.id = $1 AND c.is_public AND statement_timestamp() < c.end_at
FOR SHARE OF c
ON CONFLICT (contest_id, user_id) DO UPDATE
SET status = 'registered',
    registered_at = CASE WHEN contest_participants.status = 'cancelled' THEN now()
                         ELSE contest_participants.registered_at END
WHERE contest_participants.status <> 'banned'
RETURNING id`, contestID, userID).Scan(&id)
}

const contestTaskColumns = `cp.id, cp.problem_id, cp.label, cp.order_index, cp.score, p.title, p.slug`
const contestTaskJoins = ` FROM contest_problems cp JOIN problems p ON p.id = cp.problem_id `

func (s *Store) ListContestTasks(ctx context.Context, contestID int64) ([]ContestTask, error) {
	rows, err := s.pool.Query(ctx, `SELECT `+contestTaskColumns+contestTaskJoins+`
WHERE cp.contest_id = $1 ORDER BY cp.order_index, cp.id`, contestID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (ContestTask, error) {
		return scanContestTask(row)
	})
}

func (s *Store) GetContestTask(ctx context.Context, contestID int64, label string) (ContestTask, error) {
	return scanContestTask(s.pool.QueryRow(ctx, `SELECT `+contestTaskColumns+contestTaskJoins+`
WHERE cp.contest_id = $1 AND cp.label = $2`, contestID, label))
}

func scanContestTask(row submissionScanner) (ContestTask, error) {
	var task ContestTask
	err := row.Scan(&task.ID, &task.ProblemID, &task.Label, &task.OrderIndex, &task.Score, &task.Title, &task.Slug)
	return task, err
}

const activeContestMembership = `
FROM contest_problems task
JOIN contests contest ON contest.id = task.contest_id
JOIN contest_participants participant ON participant.contest_id = contest.id
WHERE contest.is_public
  AND contest.start_at <= statement_timestamp() AND statement_timestamp() < contest.end_at
  AND participant.status = 'registered'
`

func (s *Store) FindActiveContestTask(ctx context.Context, userID int64, slug string) (ContestTaskLocation, error) {
	var location ContestTaskLocation
	err := s.pool.QueryRow(ctx, `SELECT contest.slug, task.label `+activeContestMembership+`
  AND participant.user_id = $1
  AND task.problem_id = (SELECT id FROM problems WHERE slug = $2)
ORDER BY contest.start_at DESC, contest.id DESC
LIMIT 1`, userID, slug).Scan(&location.ContestSlug, &location.Label)
	return location, err
}

// Ordinary histories hide each problem that the viewer is tackling in an active contest.
func outsideActiveContest(problemRef, viewerRef string) string {
	return `NOT EXISTS (SELECT 1 ` + activeContestMembership +
		`AND task.problem_id = ` + problemRef + ` AND participant.user_id = ` + viewerRef + `)`
}

func (s *Store) ListContestStandingResults(ctx context.Context, contestID int64) ([]ContestStandingResult, error) {
	rows, err := s.pool.Query(ctx, `
WITH task_results AS (
  SELECT s.user_id, s.contest_problem_id, count(*)::integer AS attempts,
         min(s.submitted_at) FILTER (WHERE s.status = 'AC') AS accepted_at,
         (array_agg(s.status ORDER BY s.submitted_at DESC, s.id DESC))[1] AS status
  FROM submissions s
  WHERE s.contest_id = $1
  GROUP BY s.user_id, s.contest_problem_id
)
SELECT u.id, u.username, u.display_name, cp.label, COALESCE(cp.score, 0),
       COALESCE(results.attempts, 0), results.accepted_at, COALESCE(results.status, '')
FROM contest_participants participant
JOIN users u ON u.id = participant.user_id
LEFT JOIN contest_problems cp ON cp.contest_id = participant.contest_id
LEFT JOIN task_results results ON results.user_id = u.id AND results.contest_problem_id = cp.id
WHERE participant.contest_id = $1 AND participant.status = 'registered'
ORDER BY u.id, cp.order_index, cp.id`, contestID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (ContestStandingResult, error) {
		var item ContestStandingResult
		err := row.Scan(&item.UserID, &item.Username, &item.DisplayName, &item.Label, &item.MaxScore,
			&item.Attempts, &item.AcceptedAt, &item.Status)
		return item, err
	})
}
