package config

import "os"

type Config struct {
	Port              string
	DiscordWebhookURL string
	Env               string
}

func Load() Config {
	return Config{
		Port:              getenv("PORT", "8083"),
		DiscordWebhookURL: os.Getenv("DISCORD_WEBHOOK_URL"),
		Env:               getenv("ENV", "dev"),
	}
}

func getenv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
