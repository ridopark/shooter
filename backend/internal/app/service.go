package app

import (
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/rs/zerolog"

	"github.com/ridopark/shooter/backend/internal/domain"
	"github.com/ridopark/shooter/backend/internal/ports"
)

type Service struct {
	runs     ports.RunStore
	notifier ports.Notifier
	log      zerolog.Logger
}

func NewService(runs ports.RunStore, notifier ports.Notifier, log zerolog.Logger) *Service {
	return &Service{runs: runs, notifier: notifier, log: log}
}

type SubmitRunInput struct {
	PlayerName  string
	Score       int
	WavesBeaten int
	CoinsEarned int
	DurationMs  int
}

func (s *Service) SubmitRun(in SubmitRunInput) (domain.Run, error) {
	run := domain.Run{
		ID:          uuid.NewString(),
		PlayerName:  in.PlayerName,
		Score:       in.Score,
		WavesBeaten: in.WavesBeaten,
		CoinsEarned: in.CoinsEarned,
		DurationMs:  in.DurationMs,
		EndedAt:     time.Now().UTC(),
	}
	if err := s.runs.Save(run); err != nil {
		return domain.Run{}, err
	}
	s.notifier.Notify("Run submitted", fmt.Sprintf("%s: %d pts, wave %d", run.PlayerName, run.Score, run.WavesBeaten))
	return run, nil
}

func (s *Service) Leaderboard(limit int) ([]domain.LeaderboardEntry, error) {
	return s.runs.Top(limit)
}
