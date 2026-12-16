package repository

import (
	"context"
	"database/sql"
	"time"
)

func (s *Store) CreateSubmissionWithJob(ctx context.Context, params CreateSubmissionParams) (Submission, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Submission{}, err
	}
	defer tx.Rollback(ctx)

	var submission Submission
	prefix := `INSERT INTO submissions (user_id, problem_id, language_id, source_code, status, contest_id, contest_problem_id)`
	returning := ` RETURNING id, user_id, problem_id, language_id, source_code, status, score,
	  max_time_ms, max_memory_kb, submitted_at, judged_at, contest_id, contest_problem_id`
	if params.ContestID.Valid {
		// Lock the checked contest, task and membership until the matching job commits.
		submission, err = scanSubmission(tx.QueryRow(ctx, prefix+`
SELECT $1, task.problem_id, $3, $4, 'WJ', contest.id, task.id
FROM contests contest
JOIN contest_problems task ON task.contest_id = contest.id
JOIN contest_participants participant ON participant.contest_id = contest.id
WHERE task.problem_id = $2 AND contest.id = $5 AND task.id = $6
  AND participant.user_id = $1 AND participant.status = 'registered'
  AND contest.is_public
  AND contest.start_at <= clock_timestamp() AND clock_timestamp() < contest.end_at
FOR SHARE OF contest, task, participant`+returning,
			params.UserID, params.ProblemID, params.LanguageID, params.SourceCode,
			params.ContestID.Int64, params.ContestProblemID.Int64))
	} else {
		submission, err = scanSubmission(tx.QueryRow(ctx, prefix+`
SELECT $1, problem.id, $3, $4, 'WJ', NULL, NULL
FROM problems problem
WHERE problem.id = $2 AND problem.is_public AND `+outsideActiveContest("problem.id", "$1")+`
FOR SHARE OF problem`+returning,
			params.UserID, params.ProblemID, params.LanguageID, params.SourceCode))
	}
	if err != nil {
		return Submission{}, err
	}

	_, err = tx.Exec(ctx, `
INSERT INTO judge_jobs (submission_id, status, priority)
VALUES ($1, 'queued', $2)`,
		submission.ID,
		params.Priority,
	)
	if err != nil {
		return Submission{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return Submission{}, err
	}
	return submission, nil
}

func (s *Store) GetSubmissionByID(ctx context.Context, id int64) (Submission, error) {
	row := s.pool.QueryRow(ctx, `
SELECT id, user_id, problem_id, language_id, source_code, status, score,
       max_time_ms, max_memory_kb, submitted_at, judged_at, contest_id, contest_problem_id
FROM submissions
WHERE id = $1`, id)
	return scanSubmission(row)
}

func (s *Store) GetOrdinarySubmission(ctx context.Context, id, viewerID int64) (Submission, error) {
	return scanSubmission(s.pool.QueryRow(ctx, `
SELECT s.id, s.user_id, s.problem_id, s.language_id, s.source_code, s.status, s.score,
       s.max_time_ms, s.max_memory_kb, s.submitted_at, s.judged_at, s.contest_id, s.contest_problem_id
FROM submissions s
JOIN problems p ON p.id = s.problem_id
WHERE s.id = $1 AND s.contest_id IS NULL
  AND (p.is_public OR s.user_id = $2)
  AND `+outsideActiveContest("s.problem_id", "$2"), id, viewerID))
}

func (s *Store) UpdateSubmissionRunning(ctx context.Context, id int64) error {
	_, err := s.pool.Exec(ctx, `
UPDATE submissions
SET status = 'WJ', judged_at = NULL
WHERE id = $1`, id)
	return err
}

func (s *Store) UpdateSubmissionFinal(ctx context.Context, id int64, status string, score, maxTimeMS, maxMemoryKB int) error {
	_, err := s.pool.Exec(ctx, `
UPDATE submissions
SET status = $2,
    score = CASE
      WHEN contest_problem_id IS NULL THEN $3
      WHEN $2 = 'AC' THEN (SELECT score FROM contest_problems WHERE id = contest_problem_id)
      ELSE 0
    END,
    max_time_ms = $4,
    max_memory_kb = $5,
    judged_at = $6
WHERE id = $1`,
		id,
		status,
		score,
		maxTimeMS,
		maxMemoryKB,
		time.Now().UTC(),
	)
	return err
}

func (s *Store) DeleteSubmissionResults(ctx context.Context, submissionID int64) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM submission_results WHERE submission_id = $1`, submissionID)
	return err
}

func (s *Store) InsertSubmissionResult(ctx context.Context, params InsertResultParams) (SubmissionResult, error) {
	row := s.pool.QueryRow(ctx, `
INSERT INTO submission_results (
  submission_id, test_case_id, status, execution_time_ms, memory_kb,
  stdout_path, stderr_path, error_message
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING id, submission_id, test_case_id, status, execution_time_ms, memory_kb,
          stdout_path, stderr_path, error_message, created_at`,
		params.SubmissionID,
		nullInt64Value(params.TestCaseID),
		params.Status,
		params.ExecutionTimeMS,
		params.MemoryKB,
		nullStringValue(params.StdoutPath),
		nullStringValue(params.StderrPath),
		nullStringValue(params.ErrorMessage),
	)
	return scanSubmissionResult(row)
}

func (s *Store) ListSubmissionResults(ctx context.Context, submissionID int64) ([]SubmissionResult, error) {
	rows, err := s.pool.Query(ctx, `
SELECT id, submission_id, test_case_id, status, execution_time_ms, memory_kb,
       stdout_path, stderr_path, error_message, created_at
FROM submission_results
WHERE submission_id = $1
ORDER BY id ASC`, submissionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var results []SubmissionResult
	for rows.Next() {
		result, err := scanSubmissionResult(rows)
		if err != nil {
			return nil, err
		}
		results = append(results, result)
	}
	return results, rows.Err()
}

type submissionScanner interface {
	Scan(dest ...any) error
}

func scanSubmission(row submissionScanner) (Submission, error) {
	var submission Submission
	err := row.Scan(
		&submission.ID,
		&submission.UserID,
		&submission.ProblemID,
		&submission.LanguageID,
		&submission.SourceCode,
		&submission.Status,
		&submission.Score,
		&submission.MaxTimeMS,
		&submission.MaxMemoryKB,
		&submission.SubmittedAt,
		&submission.JudgedAt,
		&submission.ContestID,
		&submission.ContestProblemID,
	)
	return submission, err
}

func scanSubmissionResult(row submissionScanner) (SubmissionResult, error) {
	var result SubmissionResult
	err := row.Scan(
		&result.ID,
		&result.SubmissionID,
		&result.TestCaseID,
		&result.Status,
		&result.ExecutionTimeMS,
		&result.MemoryKB,
		&result.StdoutPath,
		&result.StderrPath,
		&result.ErrorMessage,
		&result.CreatedAt,
	)
	return result, err
}

func nullStringValue(value sql.NullString) any {
	if !value.Valid {
		return nil
	}
	return value.String
}

func nullInt64Value(value sql.NullInt64) any {
	if !value.Valid {
		return nil
	}
	return value.Int64
}
