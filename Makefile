.PHONY: build test test-race lint fmt dev-backend dev-frontend docker-up docker-down

build:
	cd backend && go build -o bin/shooter-server ./cmd/shooter-server

test:
	cd backend && go test ./...

test-v:
	cd backend && go test -v ./...

test-race:
	cd backend && go test -race ./...

lint:
	cd backend && golangci-lint run ./...

fmt:
	cd backend && gofmt -w .

dev-backend:
	cd backend && go run ./cmd/shooter-server

dev-frontend:
	cd apps/web && npm run dev

docker-up:
	docker compose -f deployments/docker-compose.yml up --build

docker-down:
	docker compose -f deployments/docker-compose.yml down
