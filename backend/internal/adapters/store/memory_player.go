package store

import (
	"sync"

	"github.com/ridopark/shooter/backend/internal/domain"
)

type MemoryPlayerStore struct {
	mu      sync.RWMutex
	players map[string]domain.Player
}

func NewMemoryPlayerStore() *MemoryPlayerStore {
	return &MemoryPlayerStore{players: map[string]domain.Player{}}
}

func (s *MemoryPlayerStore) Get(id string) (domain.Player, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	p, ok := s.players[id]
	return p, ok
}

func (s *MemoryPlayerStore) Save(p domain.Player) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.players[p.ID] = p
	return nil
}
