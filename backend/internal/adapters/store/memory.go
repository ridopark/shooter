package store

import (
	"sort"
	"sync"

	"github.com/ridopark/shooter/backend/internal/domain"
)

type MemoryRunStore struct {
	mu   sync.RWMutex
	runs []domain.Run
}

func NewMemoryRunStore() *MemoryRunStore {
	return &MemoryRunStore{}
}

func (s *MemoryRunStore) Save(run domain.Run) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.runs = append(s.runs, run)
	return nil
}

func (s *MemoryRunStore) Top(limit int) ([]domain.LeaderboardEntry, error) {
	s.mu.RLock()
	snap := make([]domain.Run, len(s.runs))
	copy(snap, s.runs)
	s.mu.RUnlock()

	sort.Slice(snap, func(i, j int) bool { return snap[i].Score > snap[j].Score })
	if limit > len(snap) {
		limit = len(snap)
	}
	out := make([]domain.LeaderboardEntry, limit)
	for i := 0; i < limit; i++ {
		out[i] = domain.LeaderboardEntry{
			Rank:       i + 1,
			PlayerName: snap[i].PlayerName,
			Score:      snap[i].Score,
			EndedAt:    snap[i].EndedAt,
		}
	}
	return out, nil
}
