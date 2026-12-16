-- +goose Up

ALTER TABLE admin_audit_logs
  ADD COLUMN target_problem_id bigint REFERENCES problems(id) ON DELETE SET NULL;

CREATE INDEX idx_admin_audit_logs_created_at_id
  ON admin_audit_logs (created_at DESC, id DESC);

-- +goose Down

DROP INDEX idx_admin_audit_logs_created_at_id;
ALTER TABLE admin_audit_logs DROP COLUMN target_problem_id;
