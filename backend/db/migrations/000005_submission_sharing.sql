-- +goose Up

ALTER TABLE users ADD COLUMN share_submissions boolean NOT NULL DEFAULT false;

-- +goose Down

ALTER TABLE users DROP COLUMN share_submissions;
