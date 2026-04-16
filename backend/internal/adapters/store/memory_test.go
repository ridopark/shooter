package store

import (
	"testing"
	"time"

	"github.com/ridopark/shooter/backend/internal/domain"
)

func TestMemoryRunStore_TopOrdersByScoreDesc(t *testing.T) {
	s := NewMemoryRunStore()
	s.Save(domain.Run{ID: "a", PlayerName: "low", Score: 10, EndedAt: time.Now()})
	s.Save(domain.Run{ID: "b", PlayerName: "high", Score: 100, EndedAt: time.Now()})
	s.Save(domain.Run{ID: "c", PlayerName: "mid", Score: 50, EndedAt: time.Now()})

	entries, err := s.Top(10)
	if err != nil {
		t.Fatalf("top: %v", err)
	}
	if len(entries) != 3 {
		t.Fatalf("want 3 entries, got %d", len(entries))
	}
	if entries[0].PlayerName != "high" || entries[0].Rank != 1 {
		t.Errorf("rank 1: want high/1, got %s/%d", entries[0].PlayerName, entries[0].Rank)
	}
	if entries[1].PlayerName != "mid" || entries[1].Rank != 2 {
		t.Errorf("rank 2: want mid/2, got %s/%d", entries[1].PlayerName, entries[1].Rank)
	}
	if entries[2].PlayerName != "low" || entries[2].Rank != 3 {
		t.Errorf("rank 3: want low/3, got %s/%d", entries[2].PlayerName, entries[2].Rank)
	}
}

func TestMemoryRunStore_TopRespectsLimit(t *testing.T) {
	s := NewMemoryRunStore()
	for i := 0; i < 20; i++ {
		s.Save(domain.Run{ID: "x", PlayerName: "p", Score: i, EndedAt: time.Now()})
	}
	entries, _ := s.Top(5)
	if len(entries) != 5 {
		t.Fatalf("want 5, got %d", len(entries))
	}
	if entries[0].Score != 19 || entries[4].Score != 15 {
		t.Errorf("unexpected slice %+v", entries)
	}
}

func TestMemoryRunStore_TopHandlesEmpty(t *testing.T) {
	s := NewMemoryRunStore()
	entries, err := s.Top(10)
	if err != nil {
		t.Fatalf("top: %v", err)
	}
	if len(entries) != 0 {
		t.Fatalf("want empty, got %d", len(entries))
	}
}
