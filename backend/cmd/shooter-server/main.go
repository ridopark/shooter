package main

import (
	"context"
	"errors"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/ridopark/shooter/backend/internal/adapters/discord"
	httpadapter "github.com/ridopark/shooter/backend/internal/adapters/http"
	"github.com/ridopark/shooter/backend/internal/adapters/store"
	"github.com/ridopark/shooter/backend/internal/app"
	"github.com/ridopark/shooter/backend/internal/config"
	"github.com/ridopark/shooter/backend/internal/logger"
)

func main() {
	log := logger.New()
	cfg := config.Load()

	runStore := store.NewMemoryRunStore()
	playerStore := store.NewMemoryPlayerStore()
	notifier := discord.New(cfg.DiscordWebhookURL, log)

	svc := app.NewService(runStore, playerStore, notifier, log)

	mux := httpadapter.NewRouter(svc, log)
	server := &http.Server{
		Addr:         ":" + cfg.Port,
		Handler:      mux,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
	}

	go func() {
		log.Info().Str("port", cfg.Port).Msg("shooter-server listening")
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal().Err(err).Msg("server failed")
		}
	}()

	sig := make(chan os.Signal, 1)
	signal.Notify(sig, syscall.SIGINT, syscall.SIGTERM)
	<-sig

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = server.Shutdown(ctx)
	log.Info().Msg("shutdown complete")
}
