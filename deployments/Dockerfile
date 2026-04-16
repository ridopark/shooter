FROM golang:1.24-bookworm AS builder

WORKDIR /build

COPY backend/go.mod backend/go.sum ./
RUN go mod download

COPY backend/ .
RUN CGO_ENABLED=0 GOOS=linux go build -o /shooter-server ./cmd/shooter-server

FROM gcr.io/distroless/static-debian12:nonroot

COPY --from=builder /shooter-server /shooter-server

EXPOSE 8083

ENTRYPOINT ["/shooter-server"]
