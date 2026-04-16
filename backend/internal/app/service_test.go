package app

import (
	"io"
	"testing"

	"github.com/rs/zerolog"

	"github.com/ridopark/shooter/backend/internal/adapters/store"
)

type fakeNotifier struct {
	calls int
	last  string
}

func (f *fakeNotifier) Notify(title, message string) {
	f.calls++
	f.last = title + ":" + message
}

func newService() (*Service, *fakeNotifier) {
	log := zerolog.New(io.Discard)
	n := &fakeNotifier{}
	return NewService(store.NewMemoryRunStore(), store.NewMemoryPlayerStore(), n, log), n
}

func TestSubmitRunAssignsIDAndNotifies(t *testing.T) {
	svc, n := newService()
	run, err := svc.SubmitRun(SubmitRunInput{PlayerName: "a", Score: 42, WavesBeaten: 2, CoinsEarned: 10, DurationMs: 1234})
	if err != nil {
		t.Fatalf("submit: %v", err)
	}
	if run.ID == "" {
		t.Error("want non-empty ID")
	}
	if run.Score != 42 || run.PlayerName != "a" {
		t.Errorf("got %+v", run)
	}
	if n.calls != 1 {
		t.Errorf("want 1 notify, got %d", n.calls)
	}
}

func TestSubmitRunAccumulatesCoinsForPlayer(t *testing.T) {
	svc, _ := newService()
	svc.SubmitRun(SubmitRunInput{PlayerID: "p1", PlayerName: "a", CoinsEarned: 30})
	svc.SubmitRun(SubmitRunInput{PlayerID: "p1", PlayerName: "a", CoinsEarned: 20})
	p, _ := svc.GetPlayer("p1")
	if p.Coins != 50 {
		t.Errorf("want 50 coins, got %d", p.Coins)
	}
}

func TestBuyUpgradeDeductsCoinsAndBumpsTier(t *testing.T) {
	svc, _ := newService()
	svc.SubmitRun(SubmitRunInput{PlayerID: "p", PlayerName: "a", CoinsEarned: 100})
	p, err := svc.BuyUpgrade("p", "damage")
	if err != nil {
		t.Fatalf("buy: %v", err)
	}
	if p.Upgrades.Damage != 1 || p.Coins != 90 {
		t.Errorf("got %+v", p)
	}
	p, err = svc.BuyUpgrade("p", "damage")
	if err != nil {
		t.Fatalf("buy2: %v", err)
	}
	if p.Upgrades.Damage != 2 || p.Coins != 70 {
		t.Errorf("got %+v (cost should have doubled to 20)", p)
	}
}

func TestBuyUpgradeRejectsUnaffordable(t *testing.T) {
	svc, _ := newService()
	_, err := svc.BuyUpgrade("p", "damage")
	if err != ErrNotEnoughCoins {
		t.Errorf("want ErrNotEnoughCoins, got %v", err)
	}
}

func TestBuyUpgradeRejectsUnknown(t *testing.T) {
	svc, _ := newService()
	svc.SubmitRun(SubmitRunInput{PlayerID: "p", PlayerName: "a", CoinsEarned: 1000})
	_, err := svc.BuyUpgrade("p", "bogus")
	if err != ErrUnknownUpgrade {
		t.Errorf("want ErrUnknownUpgrade, got %v", err)
	}
}

func TestLeaderboardReturnsTopRuns(t *testing.T) {
	svc, _ := newService()
	svc.SubmitRun(SubmitRunInput{PlayerName: "a", Score: 10})
	svc.SubmitRun(SubmitRunInput{PlayerName: "b", Score: 30})
	svc.SubmitRun(SubmitRunInput{PlayerName: "c", Score: 20})

	entries, _ := svc.Leaderboard(3)
	if len(entries) != 3 {
		t.Fatalf("want 3, got %d", len(entries))
	}
	if entries[0].PlayerName != "b" || entries[1].PlayerName != "c" || entries[2].PlayerName != "a" {
		t.Errorf("order wrong: %+v", entries)
	}
}
