package repository

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

type AdminContest struct {
	ID            int64     `json:"id"`
	Title         string    `json:"title"`
	Slug          string    `json:"slug"`
	Description   string    `json:"description"`
	StartAt       time.Time `json:"start_at"`
	EndAt         time.Time `json:"end_at"`
	IsPublic      bool      `json:"is_public"`
	AllowAfterEnd bool      `json:"allow_after_end"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type AdminContestProblem struct {
	ID         int64  `json:"id"`
	ContestID  int64  `json:"contest_id"`
	ProblemID  int64  `json:"problem_id"`
	Label      string `json:"label"`
	OrderIndex int32  `json:"order_index"`
	Score      int32  `json:"score"`
	Title      string `json:"title"`
	Slug       string `json:"slug"`
	IsPublic   bool   `json:"is_public"`
}

const adminContestColumns = `id, title, slug, description, start_at, end_at,
	is_public, allow_after_end, created_at, updated_at`

const adminContestProblemColumns = `cp.id, cp.contest_id, cp.problem_id, cp.label,
	cp.order_index, cp.score, p.title, p.slug, p.is_public`

func (s *Store) ListAdminContests(ctx context.Context) ([]AdminContest, error) {
	rows, err := s.pool.Query(ctx, `SELECT `+adminContestColumns+`
		FROM contests ORDER BY start_at DESC, id DESC`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (AdminContest, error) {
		return scanAdminContest(row)
	})
}

func (s *Store) GetAdminContest(ctx context.Context, id int64) (AdminContest, error) {
	return scanAdminContest(s.pool.QueryRow(ctx, `SELECT `+adminContestColumns+` FROM contests WHERE id = $1`, id))
}

func (s *Store) LockAdminContest(ctx context.Context, id int64) (AdminContest, error) {
	return scanAdminContest(s.pool.QueryRow(ctx, `SELECT `+adminContestColumns+` FROM contests WHERE id = $1 FOR UPDATE`, id))
}

func (s *Store) CreateAdminContest(ctx context.Context, contest AdminContest) (AdminContest, error) {
	return scanAdminContest(s.pool.QueryRow(ctx, `INSERT INTO contests
		(title, slug, description, start_at, end_at, is_public, allow_after_end)
		VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING `+adminContestColumns,
		contest.Title, contest.Slug, contest.Description, contest.StartAt, contest.EndAt,
		contest.IsPublic, contest.AllowAfterEnd,
	))
}

func (s *Store) UpdateAdminContest(ctx context.Context, contest AdminContest) (AdminContest, error) {
	return scanAdminContest(s.pool.QueryRow(ctx, `UPDATE contests SET title = $2,
		slug = $3, description = $4, start_at = $5, end_at = $6, is_public = $7,
		allow_after_end = $8, updated_at = now() WHERE id = $1 RETURNING `+adminContestColumns,
		contest.ID, contest.Title, contest.Slug, contest.Description, contest.StartAt, contest.EndAt,
		contest.IsPublic, contest.AllowAfterEnd,
	))
}

func (s *Store) ListAdminContestProblems(ctx context.Context, contestID int64) ([]AdminContestProblem, error) {
	rows, err := s.pool.Query(ctx, `SELECT `+adminContestProblemColumns+`
		FROM contest_problems cp JOIN problems p ON p.id = cp.problem_id
		WHERE cp.contest_id = $1 ORDER BY cp.order_index, cp.id`, contestID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (AdminContestProblem, error) {
		return scanAdminContestProblem(row)
	})
}

func (s *Store) AddAdminContestProblem(ctx context.Context, contestID, problemID int64, label string, orderIndex int32, score *int32) (AdminContestProblem, error) {
	return scanAdminContestProblem(s.pool.QueryRow(ctx, `WITH added AS (
		INSERT INTO contest_problems (contest_id, problem_id, label, order_index, score)
		SELECT $1, p.id, $3, $4, COALESCE($5::integer, p.score)
		FROM problems p WHERE p.id = $2
		RETURNING id, contest_id, problem_id, label, order_index, score
	)
	SELECT `+adminContestProblemColumns+` FROM added cp JOIN problems p ON p.id = cp.problem_id`,
		contestID, problemID, label, orderIndex, score,
	))
}

func (s *Store) DeleteAdminContestProblem(ctx context.Context, contestID, id int64) error {
	tag, err := s.pool.Exec(ctx, `DELETE FROM contest_problems WHERE contest_id = $1 AND id = $2`, contestID, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (s *Store) ReorderAdminContestProblems(ctx context.Context, contestID int64, problems []AdminContestProblem) error {
	ids := make([]int64, 0, len(problems))
	labels := make([]string, 0, len(problems))
	scores := make([]int32, 0, len(problems))
	for _, problem := range problems {
		ids = append(ids, problem.ID)
		labels = append(labels, problem.Label)
		scores = append(scores, problem.Score)
	}

	_, err := s.pool.Exec(ctx, `UPDATE contest_problems cp SET label = ordered.label,
		order_index = ordered.position - 1, score = ordered.score
		FROM unnest($2::bigint[], $3::text[], $4::integer[]) WITH ORDINALITY AS ordered(id, label, score, position)
		WHERE cp.contest_id = $1 AND cp.id = ordered.id`, contestID, ids, labels, scores)
	return err
}

func scanAdminContest(row pgx.Row) (AdminContest, error) {
	var contest AdminContest
	err := row.Scan(&contest.ID, &contest.Title, &contest.Slug, &contest.Description, &contest.StartAt,
		&contest.EndAt, &contest.IsPublic, &contest.AllowAfterEnd, &contest.CreatedAt, &contest.UpdatedAt)
	return contest, err
}

func scanAdminContestProblem(row pgx.Row) (AdminContestProblem, error) {
	var problem AdminContestProblem
	err := row.Scan(&problem.ID, &problem.ContestID, &problem.ProblemID, &problem.Label,
		&problem.OrderIndex, &problem.Score, &problem.Title, &problem.Slug, &problem.IsPublic)
	return problem, err
}
