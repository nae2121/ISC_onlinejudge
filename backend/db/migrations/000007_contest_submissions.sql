-- +goose Up

ALTER TABLE contests
  ADD COLUMN description text NOT NULL DEFAULT '',
  ADD COLUMN allow_after_end boolean NOT NULL DEFAULT false;

ALTER TABLE contest_problems RENAME COLUMN alias TO label;

ALTER TABLE contest_problems
  DROP CONSTRAINT contest_problems_contest_id_alias_key,
  DROP CONSTRAINT contest_problems_contest_id_order_index_key,
  ADD COLUMN id bigserial,
  ADD CONSTRAINT contest_problems_id_key UNIQUE (id),
  ADD CONSTRAINT contest_problems_submission_reference_key UNIQUE (id, contest_id, problem_id),
  ADD CONSTRAINT contest_problems_contest_id_label_key UNIQUE (contest_id, label)
    DEFERRABLE INITIALLY IMMEDIATE,
  ADD CONSTRAINT contest_problems_contest_id_order_index_key UNIQUE (contest_id, order_index)
    DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE submissions
  ADD COLUMN contest_id bigint REFERENCES contests(id) ON DELETE RESTRICT,
  ADD COLUMN contest_problem_id bigint,
  ADD CONSTRAINT submissions_contest_pair_check
    CHECK ((contest_id IS NULL) = (contest_problem_id IS NULL)),
  ADD CONSTRAINT submissions_contest_problem_fk
    FOREIGN KEY (contest_problem_id, contest_id, problem_id)
    REFERENCES contest_problems (id, contest_id, problem_id) ON DELETE RESTRICT;

CREATE INDEX idx_contest_problems_problem ON contest_problems (problem_id, contest_id);
CREATE INDEX idx_submissions_contest_user ON submissions (contest_id, user_id, submitted_at DESC, id DESC)
  WHERE contest_id IS NOT NULL;
CREATE INDEX idx_submissions_contest_task ON submissions (contest_problem_id)
  WHERE contest_problem_id IS NOT NULL;

-- +goose Down

DROP INDEX idx_submissions_contest_task;
DROP INDEX idx_submissions_contest_user;
DROP INDEX idx_contest_problems_problem;

ALTER TABLE submissions
  DROP CONSTRAINT submissions_contest_problem_fk,
  DROP CONSTRAINT submissions_contest_pair_check,
  DROP COLUMN contest_problem_id,
  DROP COLUMN contest_id;

ALTER TABLE contest_problems
  DROP CONSTRAINT contest_problems_submission_reference_key,
  DROP CONSTRAINT contest_problems_id_key,
  DROP CONSTRAINT contest_problems_contest_id_label_key,
  DROP CONSTRAINT contest_problems_contest_id_order_index_key,
  DROP COLUMN id;

ALTER TABLE contest_problems RENAME COLUMN label TO alias;

ALTER TABLE contest_problems
  ADD CONSTRAINT contest_problems_contest_id_alias_key UNIQUE (contest_id, alias),
  ADD CONSTRAINT contest_problems_contest_id_order_index_key UNIQUE (contest_id, order_index);

ALTER TABLE contests
  DROP COLUMN description,
  DROP COLUMN allow_after_end;
