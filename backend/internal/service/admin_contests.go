package service

import (
	"context"
	"errors"
	"fmt"
	"math"
	"regexp"
	"strings"
	"time"

	"onlinejudge/backend/internal/repository"
)

var (
	ErrContestProblemsChanged = errors.New("コンテストの問題一覧が更新されました。再読み込みしてください。")
	adminContestSlugPattern   = regexp.MustCompile(`^[a-z0-9]+(?:[-_][a-z0-9]+)*$`)
	adminContestLabelPattern  = regexp.MustCompile(`^[A-Z]+$`)
)

type AdminContestInput struct {
	Title         *string    `json:"title"`
	Slug          *string    `json:"slug"`
	Description   *string    `json:"description"`
	StartAt       *time.Time `json:"start_at"`
	EndAt         *time.Time `json:"end_at"`
	IsPublic      *bool      `json:"is_public"`
	AllowAfterEnd *bool      `json:"allow_after_end"`
}

type AdminContestProblemInput struct {
	ProblemID  int64  `json:"problem_id"`
	Label      string `json:"label"`
	OrderIndex *int32 `json:"order_index"`
	Score      *int32 `json:"score"`
}

type AdminContestProblemOrder struct {
	ID    int64   `json:"id"`
	Label *string `json:"label"`
	Score *int32  `json:"score"`
}

func (s *ContestService) ListAdminContests(ctx context.Context) ([]repository.AdminContest, error) {
	return s.store.ListAdminContests(ctx)
}

func (s *ContestService) GetAdminContest(ctx context.Context, id int64) (repository.AdminContest, error) {
	return s.store.GetAdminContest(ctx, id)
}

func (s *ContestService) CreateAdminContest(ctx context.Context, input AdminContestInput, problemInputs []AdminContestProblemInput) (repository.AdminContest, error) {
	draft, err := applyAdminContestInput(repository.AdminContest{}, input)
	if err != nil {
		return repository.AdminContest{}, err
	}

	var contest repository.AdminContest
	err = s.store.WithTransaction(ctx, func(store *repository.Store) error {
		var err error
		contest, err = store.CreateAdminContest(ctx, draft)
		if err != nil {
			return err
		}

		problems := make([]repository.AdminContestProblem, 0, len(problemInputs))
		for _, input := range problemInputs {
			problem, err := addAdminContestProblem(ctx, store, contest.ID, problems, input)
			if err != nil {
				return err
			}
			problems = append(problems, problem)
		}
		return nil
	})
	return contest, err
}

func (s *ContestService) UpdateAdminContest(ctx context.Context, id int64, input AdminContestInput) (repository.AdminContest, error) {
	var contest repository.AdminContest
	err := s.store.WithTransaction(ctx, func(store *repository.Store) error {
		current, err := store.LockAdminContest(ctx, id)
		if err != nil {
			return err
		}
		draft, err := applyAdminContestInput(current, input)
		if err != nil {
			return err
		}
		contest, err = store.UpdateAdminContest(ctx, draft)
		return err
	})
	return contest, err
}

func (s *ContestService) ListAdminContestProblems(ctx context.Context, contestID int64) ([]repository.AdminContestProblem, error) {
	if _, err := s.store.GetAdminContest(ctx, contestID); err != nil {
		return nil, err
	}
	return s.store.ListAdminContestProblems(ctx, contestID)
}

func (s *ContestService) AddAdminContestProblem(ctx context.Context, contestID int64, input AdminContestProblemInput) (repository.AdminContestProblem, error) {
	var problem repository.AdminContestProblem
	err := s.store.WithTransaction(ctx, func(store *repository.Store) error {
		if _, err := store.LockAdminContest(ctx, contestID); err != nil {
			return err
		}
		current, err := store.ListAdminContestProblems(ctx, contestID)
		if err != nil {
			return err
		}
		problem, err = addAdminContestProblem(ctx, store, contestID, current, input)
		return err
	})
	return problem, err
}

func (s *ContestService) DeleteAdminContestProblem(ctx context.Context, contestID, id int64) error {
	return s.store.WithTransaction(ctx, func(store *repository.Store) error {
		if _, err := store.LockAdminContest(ctx, contestID); err != nil {
			return err
		}
		return store.DeleteAdminContestProblem(ctx, contestID, id)
	})
}

func (s *ContestService) ReorderAdminContestProblems(ctx context.Context, contestID int64, requested []AdminContestProblemOrder) ([]repository.AdminContestProblem, error) {
	var ordered []repository.AdminContestProblem
	err := s.store.WithTransaction(ctx, func(store *repository.Store) error {
		if _, err := store.LockAdminContest(ctx, contestID); err != nil {
			return err
		}
		current, err := store.ListAdminContestProblems(ctx, contestID)
		if err != nil {
			return err
		}
		if len(current) != len(requested) {
			return ErrContestProblemsChanged
		}

		byID := make(map[int64]repository.AdminContestProblem, len(current))
		for _, problem := range current {
			byID[problem.ID] = problem
		}
		ordered = make([]repository.AdminContestProblem, 0, len(requested))
		for index, item := range requested {
			problem, found := byID[item.ID]
			if !found {
				return ErrContestProblemsChanged
			}
			delete(byID, item.ID)
			if item.Label != nil {
				label, err := normalizeAdminContestLabel(*item.Label)
				if err != nil {
					return err
				}
				problem.Label = label
			}
			if item.Score != nil {
				if *item.Score < 0 {
					return adminContestInputError("配点は0以上にしてください。")
				}
				problem.Score = *item.Score
			}
			problem.OrderIndex = int32(index)
			ordered = append(ordered, problem)
		}
		return store.ReorderAdminContestProblems(ctx, contestID, ordered)
	})
	return ordered, err
}

func applyAdminContestInput(contest repository.AdminContest, input AdminContestInput) (repository.AdminContest, error) {
	if input.Title != nil {
		contest.Title = strings.TrimSpace(*input.Title)
	}
	if input.Slug != nil {
		contest.Slug = strings.ToLower(strings.TrimSpace(*input.Slug))
		if !adminContestSlugPattern.MatchString(contest.Slug) {
			return contest, adminContestInputError("slugには半角英数字と区切りのハイフンまたはアンダースコアを使用してください。")
		}
	}
	if input.Description != nil {
		contest.Description = strings.TrimSpace(*input.Description)
	}
	if input.StartAt != nil {
		contest.StartAt = *input.StartAt
	}
	if input.EndAt != nil {
		contest.EndAt = *input.EndAt
	}
	if input.IsPublic != nil {
		contest.IsPublic = *input.IsPublic
	}
	if input.AllowAfterEnd != nil {
		contest.AllowAfterEnd = *input.AllowAfterEnd
	}
	if contest.Title == "" || contest.Slug == "" {
		return contest, adminContestInputError("タイトルとslugを入力してください。")
	}
	if contest.StartAt.IsZero() || contest.EndAt.IsZero() || !contest.EndAt.After(contest.StartAt) {
		return contest, adminContestInputError("開始時刻と開始時刻より後の終了時刻を指定してください。")
	}
	return contest, nil
}

func addAdminContestProblem(ctx context.Context, store *repository.Store, contestID int64, current []repository.AdminContestProblem, input AdminContestProblemInput) (repository.AdminContestProblem, error) {
	if input.ProblemID <= 0 || (input.Score != nil && *input.Score < 0) {
		return repository.AdminContestProblem{}, adminContestInputError("問題を指定し、配点は0以上にしてください。")
	}

	label := strings.TrimSpace(input.Label)
	if label == "" {
		label = nextAdminContestLabel(current)
	}
	label, err := normalizeAdminContestLabel(label)
	if err != nil {
		return repository.AdminContestProblem{}, err
	}
	var orderIndex int32
	if input.OrderIndex != nil {
		if *input.OrderIndex < 0 {
			return repository.AdminContestProblem{}, adminContestInputError("表示順は0以上にしてください。")
		}
		orderIndex = *input.OrderIndex
	} else {
		for _, problem := range current {
			if problem.OrderIndex == math.MaxInt32 {
				return repository.AdminContestProblem{}, adminContestInputError("問題を並べ替えてから追加してください。")
			}
			orderIndex = max(orderIndex, problem.OrderIndex+1)
		}
	}
	return store.AddAdminContestProblem(ctx, contestID, input.ProblemID, label, orderIndex, input.Score)
}

func nextAdminContestLabel(problems []repository.AdminContestProblem) string {
	used := make(map[string]bool, len(problems))
	for _, problem := range problems {
		used[problem.Label] = true
	}
	for index := 1; ; index++ {
		var label string
		for value := index; value > 0; value = (value - 1) / 26 {
			label = string(rune('A'+(value-1)%26)) + label
		}
		if !used[label] {
			return label
		}
	}
}

func normalizeAdminContestLabel(value string) (string, error) {
	label := strings.ToUpper(strings.TrimSpace(value))
	if !adminContestLabelPattern.MatchString(label) {
		return "", adminContestInputError("ラベルには A、B、C のように半角英字を使用してください。")
	}
	return label, nil
}

func adminContestInputError(message string) error {
	return fmt.Errorf("%w: %s", ErrInvalidInput, message)
}
