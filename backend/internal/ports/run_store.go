package ports

import "github.com/ridopark/shooter/backend/internal/domain"

type RunStore interface {
	Save(run domain.Run) error
	Top(limit int) ([]domain.LeaderboardEntry, error)
}
