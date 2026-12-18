FROM rust:1-bookworm AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config libssl-dev ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock ./
COPY migration ./migration
COPY src ./src
COPY config ./config
RUN cargo build --release --locked

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libssl3 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --shell /bin/bash appuser
WORKDIR /app
COPY --from=builder /app/target/release/genmatika-backend ./genmatika-backend
COPY --from=builder /app/config ./config
ENV PORT=5150 \
    DATABASE_URL=postgres://genmatika:genmatika_dev@postgres:5432/genmatika \
    REDIS_URL=redis://redis:6379 \
    RUST_LOG=info
USER appuser
EXPOSE 5150
CMD ["./genmatika-backend", "start"]
