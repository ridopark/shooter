package domain

import "testing"

func TestLeaderboardEntryZero(t *testing.T) {
	var e LeaderboardEntry
	if e.Rank != 0 || e.Score != 0 {
		t.Fatalf("expected zero values, got %+v", e)
	}
}
