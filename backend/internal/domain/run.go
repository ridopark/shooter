package domain

import "time"

type Run struct {
	ID          string
	PlayerName  string
	Score       int
	WavesBeaten int
	CoinsEarned int
	DurationMs  int
	EndedAt     time.Time
}

type LeaderboardEntry struct {
	Rank       int
	PlayerName string
	Score      int
	EndedAt    time.Time
}
