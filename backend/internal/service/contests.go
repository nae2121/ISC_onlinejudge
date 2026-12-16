package service

import (
	"context"
	"errors"
	"sort"
	"time"

	"github.com/jackc/pgx/v5"

	"onlinejudge/backend/internal/repository"
)

var (
	ErrContestRegistrationRequired = errors.New("contest registration required")
	ErrContestRegistrationClosed   = errors.New("contest registration is closed")
	ErrContestAccessClosed         = errors.New("contest tasks are currently unavailable")
	ErrContestSubmitClosed         = errors.New("contest submissions are closed")
)

type ContestService struct {
	store *repository.Store
}

func NewContestService(store *repository.Store) *ContestService {
	return &ContestService{store: store}
}

func (s *ContestService) ListPublic(ctx context.Context, userID int64) ([]repository.PublicContest, error) {
	return s.store.ListPublicContests(ctx, userID)
}

func (s *ContestService) GetPublic(ctx context.Context, slug string, userID int64) (repository.PublicContest, error) {
	return s.store.GetPublicContest(ctx, userID, slug)
}

func (s *ContestService) Register(ctx context.Context, slug string, userID int64) (repository.PublicContest, error) {
	contest, err := s.GetPublic(ctx, slug, userID)
	if err != nil {
		return repository.PublicContest{}, err
	}
	if contest.Phase == "ended" {
		return repository.PublicContest{}, ErrContestRegistrationClosed
	}
	if err := s.store.RegisterContestParticipant(ctx, contest.ID, userID); errors.Is(err, pgx.ErrNoRows) {
		return repository.PublicContest{}, ErrContestRegistrationClosed
	} else if err != nil {
		return repository.PublicContest{}, err
	}
	return s.GetPublic(ctx, slug, userID)
}

func ContestCanViewTasks(contest repository.PublicContest) bool {
	return contest.Registered && (contest.Phase == "running" || (contest.Phase == "ended" && contest.AllowAfterEnd))
}

func ContestCanSubmit(contest repository.PublicContest) bool {
	return contest.Registered && contest.Phase == "running"
}

func (s *ContestService) GetForParticipant(ctx context.Context, slug string, userID int64) (repository.PublicContest, error) {
	contest, err := s.GetPublic(ctx, slug, userID)
	if err != nil {
		return repository.PublicContest{}, err
	}
	if !contest.Registered {
		return repository.PublicContest{}, ErrContestRegistrationRequired
	}
	if !ContestCanViewTasks(contest) {
		return repository.PublicContest{}, ErrContestAccessClosed
	}
	return contest, nil
}

func (s *ContestService) ListTasks(ctx context.Context, contestID int64) ([]repository.ContestTask, error) {
	return s.store.ListContestTasks(ctx, contestID)
}

func (s *ContestService) GetTask(ctx context.Context, contestID int64, label string) (repository.ContestTask, error) {
	return s.store.GetContestTask(ctx, contestID, label)
}

func (s *ContestService) FindActiveTask(ctx context.Context, userID int64, slug string) (repository.ContestTaskLocation, error) {
	return s.store.FindActiveContestTask(ctx, userID, slug)
}

type ContestStandingTask struct {
	Label    string `json:"label"`
	Score    int    `json:"score"`
	Attempts int    `json:"attempts"`
	Status   string `json:"status"`
}

type ContestStanding struct {
	Rank        int                   `json:"rank"`
	UserID      int64                 `json:"user_id"`
	Username    string                `json:"username"`
	DisplayName string                `json:"display_name"`
	Score       int                   `json:"score"`
	FinishedAt  *time.Time            `json:"finished_at,omitempty"`
	Tasks       []ContestStandingTask `json:"tasks"`
}

func (s *ContestService) Standings(ctx context.Context, contestID int64) ([]ContestStanding, error) {
	results, err := s.store.ListContestStandingResults(ctx, contestID)
	if err != nil {
		return nil, err
	}
	standings := make([]ContestStanding, 0)
	positions := make(map[int64]int)
	for _, result := range results {
		pos, exists := positions[result.UserID]
		if !exists {
			pos = len(standings)
			positions[result.UserID] = pos
			standings = append(standings, ContestStanding{
				UserID: result.UserID, Username: result.Username, DisplayName: result.DisplayName,
				Tasks: make([]ContestStandingTask, 0),
			})
		}
		if !result.Label.Valid {
			continue
		}

		rank := &standings[pos]
		task := ContestStandingTask{Label: result.Label.String, Attempts: result.Attempts, Status: result.Status}
		if result.AcceptedAt.Valid {
			task.Score = result.MaxScore
			task.Status = repository.SubmissionAccepted
			rank.Score += task.Score
			if rank.FinishedAt == nil || rank.FinishedAt.Before(result.AcceptedAt.Time) {
				finishedAt := result.AcceptedAt.Time
				rank.FinishedAt = &finishedAt
			}
		}
		rank.Tasks = append(rank.Tasks, task)
	}
	sort.SliceStable(standings, func(i, j int) bool {
		return compareContestStandings(standings[i], standings[j]) < 0
	})
	for i := range standings {
		if i > 0 && compareContestStandings(standings[i-1], standings[i]) == 0 {
			standings[i].Rank = standings[i-1].Rank
		} else {
			standings[i].Rank = i + 1
		}
	}
	return standings, nil
}

func compareContestStandings(left, right ContestStanding) int {
	if left.Score != right.Score {
		return right.Score - left.Score
	}
	switch {
	case left.FinishedAt == nil && right.FinishedAt == nil:
		return 0
	case left.FinishedAt == nil:
		return 1
	case right.FinishedAt == nil:
		return -1
	default:
		return left.FinishedAt.Compare(*right.FinishedAt)
	}
}
