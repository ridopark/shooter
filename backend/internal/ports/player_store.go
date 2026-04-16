package ports

import "github.com/ridopark/shooter/backend/internal/domain"

type PlayerStore interface {
	Get(id string) (domain.Player, bool)
	Save(p domain.Player) error
}
