package app

import (
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/rs/zerolog"

	"github.com/ridopark/shooter/backend/internal/domain"
	"github.com/ridopark/shooter/backend/internal/ports"
)

var (
	ErrNotEnoughCoins = errors.New("not enough coins")
	ErrUnknownUpgrade = errors.New("unknown upgrade")
)

type Service struct {
	runs     ports.RunStore
	players  ports.PlayerStore
	notifier ports.Notifier
	log      zerolog.Logger
}

func NewService(runs ports.RunStore, players ports.PlayerStore, notifier ports.Notifier, log zerolog.Logger) *Service {
	return &Service{runs: runs, players: players, notifier: notifier, log: log}
}

type SubmitRunInput struct {
	PlayerID    string `json:"playerId"`
	PlayerName  string `json:"playerName"`
	Score       int    `json:"score"`
	WavesBeaten int    `json:"wavesBeaten"`
	CoinsEarned int    `json:"coinsEarned"`
	DurationMs  int    `json:"durationMs"`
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

	if in.PlayerID != "" {
		p, ok := s.players.Get(in.PlayerID)
		if !ok {
			p = domain.Player{ID: in.PlayerID}
		}
		p.Coins += in.CoinsEarned
		_ = s.players.Save(p)
	}

	s.notifier.Notify("Run submitted", fmt.Sprintf("%s: %d pts, wave %d", run.PlayerName, run.Score, run.WavesBeaten))
	return run, nil
}

func (s *Service) Leaderboard(limit int) ([]domain.LeaderboardEntry, error) {
	return s.runs.Top(limit)
}

func (s *Service) GetPlayer(id string) (domain.Player, error) {
	p, ok := s.players.Get(id)
	if !ok {
		p = domain.Player{ID: id}
	}
	return p, nil
}

func (s *Service) BuyUpgrade(id string, kind domain.UpgradeKind) (domain.Player, error) {
	if !isValidUpgrade(kind) {
		return domain.Player{}, ErrUnknownUpgrade
	}
	p, ok := s.players.Get(id)
	if !ok {
		p = domain.Player{ID: id}
	}
	cost := domain.UpgradeCost(kind, p.Upgrades.Tier(kind))
	if p.Coins < cost {
		return domain.Player{}, ErrNotEnoughCoins
	}
	p.Coins -= cost
	p.Upgrades.Bump(kind)
	if err := s.players.Save(p); err != nil {
		return domain.Player{}, err
	}
	return p, nil
}

func isValidUpgrade(k domain.UpgradeKind) bool {
	switch k {
	case domain.UpgradeDamage, domain.UpgradeFireRate, domain.UpgradeMaxHP, domain.UpgradeStartAllies:
		return true
	}
	return false
}
