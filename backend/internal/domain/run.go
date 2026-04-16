package domain

import "time"

type Run struct {
	ID          string    `json:"id"`
	PlayerName  string    `json:"playerName"`
	Score       int       `json:"score"`
	WavesBeaten int       `json:"wavesBeaten"`
	CoinsEarned int       `json:"coinsEarned"`
	DurationMs  int       `json:"durationMs"`
	EndedAt     time.Time `json:"endedAt"`
}

type LeaderboardEntry struct {
	Rank       int       `json:"rank"`
	PlayerName string    `json:"playerName"`
	Score      int       `json:"score"`
	EndedAt    time.Time `json:"endedAt"`
}
