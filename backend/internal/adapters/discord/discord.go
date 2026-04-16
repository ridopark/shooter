package discord

import (
	"bytes"
	"encoding/json"
	"net/http"
	"time"

	"github.com/rs/zerolog"
)

type Client struct {
	webhookURL string
	http       *http.Client
	log        zerolog.Logger
}

func New(webhookURL string, log zerolog.Logger) *Client {
	return &Client{
		webhookURL: webhookURL,
		http:       &http.Client{Timeout: 3 * time.Second},
		log:        log,
	}
}

func (c *Client) Notify(title, message string) {
	if c.webhookURL == "" {
		return
	}
	body, _ := json.Marshal(map[string]string{"content": title + ": " + message})
	req, err := http.NewRequest(http.MethodPost, c.webhookURL, bytes.NewReader(body))
	if err != nil {
		c.log.Warn().Err(err).Msg("discord request build failed")
		return
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.http.Do(req)
	if err != nil {
		c.log.Warn().Err(err).Msg("discord webhook failed")
		return
	}
	resp.Body.Close()
}
