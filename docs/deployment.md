# Deployment

Follows the `ai-tetris` pattern: Cloudflare Pages for the static frontend, Oracle Cloud ARM64 VM with systemd + Caddy for the Go backend, both triggered by `git push origin main` via GitHub Actions.

## Production topology

- Frontend: `shooter.ridopark.com` -> Cloudflare Pages (project `shooter`, artifact `apps/web/out`)
- Backend:  `shooter-api.ridopark.com` -> Caddy on the OCI VM -> systemd `shooter-server.service` on port 8083
- DNS: both records are CNAMEs managed under the existing ridopark.com zone

## One-time setup

### 1. GitHub repo

```bash
gh repo create ridopark/shooter --private --source . --remote origin --push
```

Or create manually, then `git remote add origin <url>` and `git push -u origin main`.

### 2. GitHub secrets

In the repo settings -> Secrets and variables -> Actions, add:

| Name | Value | Notes |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare Pages edit token | Same token ai-tetris uses (account 2f62bd...) |
| `CLOUDFLARE_ACCOUNT_ID` | 2f62bd9e9327a53fefa8e593a2201c26 | From ai-tetris/.env |
| `OCI_HOST` | public IP of the OCI VM | Same VM as ai-tetris |
| `OCI_USER` | `ubuntu` | Default OCI ARM image user |
| `OCI_SSH_KEY` | private key contents | Same key used for ai-tetris deploys |
| `DISCORD_WEBHOOK_URL` | Discord webhook | Optional; backend skips notify if empty |

Define an `Environment` named `production` (Settings -> Environments -> New) so the deploy jobs gate on it.

### 3. Cloudflare Pages project

First deploy must create the project. Either:

**Option A: let the workflow create it on first run** -- `wrangler pages deploy` will create the project `shooter` if it does not exist.

**Option B: create manually**:
```bash
cd apps/web
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
  npx wrangler pages project create shooter --production-branch=main
```

After the first deploy, add a custom domain `shooter.ridopark.com` from the Cloudflare Pages dashboard. A CNAME record is auto-created.

### 4. Caddy on OCI

The OCI VM already runs Caddy for ai-tetris. Edit `/etc/caddy/Caddyfile` to add a block:

```
shooter-api.ridopark.com {
    reverse_proxy localhost:8083
    encode gzip
}
```

Reload: `sudo systemctl reload caddy`.

### 5. DNS

Two records on the ridopark.com zone (Cloudflare DNS):

- `shooter.ridopark.com` -> CNAME to `shooter.pages.dev` (auto-created when you add the custom domain)
- `shooter-api.ridopark.com` -> A/AAAA to the OCI VM public IP (same as `tetris-api`)

### 6. Trigger the first deploy

```bash
git push origin main
```

Workflow runs the `test`, `frontend-build`, `deploy-frontend`, `deploy-backend` jobs in sequence. First run:

- Creates `/opt/shooter` on the VM
- Drops the systemd unit
- Seeds `/opt/shooter/.env` with `PORT=8083` and the Discord webhook
- Starts `shooter-server.service`
- Runs a local health check against `http://localhost:8083/health`

Subsequent pushes only replace the binary and restart the service; `.env` and the systemd unit are preserved.

## Manual / out-of-band

### Redeploy frontend only

```bash
cd apps/web
STATIC_EXPORT=1 NEXT_PUBLIC_API_URL=https://shooter-api.ridopark.com npm run build
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
  npx wrangler pages deploy out/ --project-name=shooter
```

### Redeploy backend only

```bash
cd backend
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o shooter-server ./cmd/shooter-server
scp shooter-server ubuntu@<oci-host>:/opt/shooter/
ssh ubuntu@<oci-host> "sudo systemctl restart shooter-server && curl -sf http://localhost:8083/health"
```

### Tail backend logs on the VM

```bash
ssh ubuntu@<oci-host> "sudo journalctl -u shooter-server -f"
```

## Port / name collisions

Shooter uses `shooter-server` / port `8083`. AI Tetris uses `tetris-server` / port `8091`. They coexist on the same OCI VM as separate systemd services.
