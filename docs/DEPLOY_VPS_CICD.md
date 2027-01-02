# Panduan Deploy GENMATIKA ke VPS Bersama (Docker Container + CI/CD)

Dokumentasi ini dirancang khusus untuk deployment **GENMATIKA** ke VPS Linux yang **sudah menjalankan beberapa sistem / container Docker lain**, sehingga tidak terjadi bentrok port, tidak mengganggu jaringan/container sistem eksisting, dan tetap mendukung penuh **WebSocket CBT**, **SSE GEN-Bot**, **upload WebP persisten**, serta pipeline **CI/CD GitHub Actions + GHCR**.

> [!NOTE]
> Path, port internal, endpoint, dan variabel lingkungan pada panduan ini mengacu langsung ke kode repositori saat ini (`genmatika-backend/`, `genmatika-frontend/`, `.github/workflows/ci.yml`, `docker-compose.yml`, `.env.example`, dan `scripts/uat_smoke.sh`). Berkas produksi seperti `config/production.yaml`, `nginx/gateway.conf`, `docker-compose.prod.yml`, `docker-compose.host-nginx.yml`, dan `.github/workflows/deploy.yml` **belum ada** di repositori — silakan buat menggunakan template di bawah.

---

## 1. Arsitektur Multi-App VPS (Docker Isolated Stack) & Alur CI/CD

Alih-alih membuka banyak port host (`3000`, `5150`, `5432`, `6379`), seluruh stack GENMATIKA dibungkus di belakang **satu container gateway internal (`genmatika-gateway`, `nginx:1.27-alpine`)**:

```mermaid
flowchart LR
    DEV["Developer (git push main / manual)"] --> GHA["GitHub Actions (Test + Build)"]
    GHA --> GHCR["GHCR (genmatika-backend & frontend)"]
    GHCR --> SSH["SSH Deploy (/opt/genmatika)"]
    SSH --> PROXY["Reverse Proxy Eksisting (NPM / Traefik / Caddy / Host Nginx)"]
    PROXY -->|"app.genmatika.id -> :80"| GW["genmatika-gateway (nginx:1.27-alpine)"]
    GW -->|"/"| FE["genmatika-frontend (:3000 internal)"]
    GW -->|"/api/v1/ + /ws/ + SSE"| BE["genmatika-backend (:5150 internal)"]
    BE --> INT["Network genmatika_internal"]
    INT --> PG["genmatika-postgres (pgvector:pg16)"]
    INT --> REDIS["genmatika-redis (7-alpine)"]
    BE --> VOL["Volume genmatika_uploads (/app/uploads)"]
```

**Jaminan isolasi terhadap sistem lain di VPS:**
- **Nol port host** untuk `postgres`, `redis`, `backend`, dan `frontend` (tidak mungkin bentrok dengan container lain).
- **Mode A (Direkomendasikan — Reverse Proxy Container eksisting seperti NPM/Traefik/Caddy):** `genmatika-gateway` ikut ke network proxy eksternal (`PROXY_NETWORK`) dengan **0 port host**.
- **Mode B (Host Nginx bersama):** hanya **1 port lokal** yang dibuka (`127.0.0.1:${GATEWAY_PORT:-18080}:80`) lewat file override kecil.
- **Namespace terisolasi:** `COMPOSE_PROJECT_NAME=genmatika`, serta prefiks `genmatika-` / `genmatika_` pada semua container, network, dan volume (`genmatika_pgdata`, `genmatika_redisdata`, `genmatika_uploads`, `genmatika_prometheus_data`, `genmatika_grafana_data`).
- **Database tidak terhubung ke network proxy:** hanya `genmatika-gateway` yang bergabung ke `PROXY_NETWORK`; `postgres` & `redis` berada eksklusif di `genmatika_internal` sehingga tidak bisa diakses aplikasi lain.
- **Batas resource (`mem_limit` & `cpus`):** mencegah GENMATIKA menghabiskan RAM/CPU milik sistem lain di VPS saat ujian CBT atau beban puncak.

---

## 2. Audit Awal VPS yang Sudah Berisi Sistem Lain (Penting!)

Jangan menghapus, me-reset firewall, atau mengubah site Nginx yang sudah berjalan. Jalankan perintah *read-only* berikut terlebih dahulu:

```bash
# 1. Lihat seluruh container yang sedang berjalan beserta port & network-nya
docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Networks}}"

# 2. Identifikasi nama Docker network milik reverse proxy eksisting
#    (contoh umum: npm_default, proxy, proxy_net, traefik, caddy)
docker network ls

# 3. Cek port host yang sudah terpakai (penting jika memakai Mode B atau monitoring)
ss -tulpn

# 4. Cek sisa RAM dan kapasitas disk
free -h && df -h

# 5. Cek aturan firewall aktif (JANGAN reset UFW eksisting)
sudo ufw status verbose
```

> [!TIP]
> Karena VPS sudah dipakai sistem lain, **build Docker image di GitHub Actions -> GHCR**, bukan menjalankan `cargo build --release` di VPS. Ini menjaga CPU/RAM sistem eksisting tetap stabil selama proses deploy.

Siapkan user `deploy` (jika belum ada) dengan kunci SSH khusus CI/CD (`ed25519`):

```bash
# Buat SSH key khusus GitHub Actions (di mesin lokal atau VPS)
ssh-keygen -t ed25519 -C "genmatika-github-actions" -f ~/.ssh/genmatika_deploy -N ""
# Tambahkan isi genmatika_deploy.pub ke ~/.ssh/authorized_keys milik user deploy

# Pastikan user deploy ada di grup docker dan buat direktori terpisah /opt/genmatika
sudo mkdir -p /opt/genmatika/{config,nginx,backups,monitoring}
sudo chown -R deploy:deploy /opt/genmatika
```

Jika VPS belum memiliki network bersama untuk reverse proxy container (Mode A), pastikan Anda memakai nama network proxy yang **sudah ada** dari hasil `docker network ls` — jangan membuat network duplikat tanpa menghubungkan container reverse proxy Anda ke sana.

---

## 3. Konfigurasi Produksi di VPS (`/opt/genmatika`)

### 3.1. File `/opt/genmatika/.env`

Generate token acak yang kuat:

```bash
openssl rand -hex 32    # JWT_SECRET
openssl rand -hex 24    # METRICS_TOKEN
openssl rand -base64 24 # POSTGRES_PASSWORD & GRAFANA_ADMIN_PASSWORD
```

Buat `/opt/genmatika/.env` (berdasarkan `.env.example`, disesuaikan untuk Docker multi-app):

```bash
cat << 'EOF' > /opt/genmatika/.env
# Isolasi project Docker Compose (WAJIB unik di VPS bersama)
COMPOSE_PROJECT_NAME=genmatika

# Nama Docker network eksternal milik reverse proxy yang sudah ada (Mode A)
# Cek dengan: docker network ls
PROXY_NETWORK=proxy_net

# Hanya dipakai jika menggunakan Mode B (docker-compose.host-nginx.yml)
# Pastikan port tidak terpakai oleh sistem lain (cek dengan: ss -tulpn)
GATEWAY_PORT=18080

# Registry & tag image (diperbarui otomatis oleh GitHub Actions saat deploy)
GHCR_OWNER=<username-atau-org-github-huruf-kecil>
IMAGE_TAG=latest

# Domain publik (QR e-sertifikat + URL WebSocket CBT di frontend)
PUBLIC_APP_URL=https://app.genmatika.id
# Ditanam saat build image frontend (dipakai CbtRunner untuk wss://.../ws/exam/...)
NEXT_PUBLIC_API_ORIGIN=https://app.genmatika.id

# Database & Redis (internal saja, tidak diekspos ke host)
POSTGRES_USER=genmatika
POSTGRES_PASSWORD=<ganti-password-db-kuat>
POSTGRES_DB=genmatika

# Backend runtime
LOCO_ENV=production
RUST_LOG=info
GENMATIKA_UPLOAD_DIR=/app/uploads
# Mode Demo/Showcase (set true hanya bila ingin akun demo aktif di production)
SEED_DEMO_DATA=false
# Build arg frontend (GitHub Actions Variables): true untuk menampilkan kartu Akun Demo di /login
NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=false

# Auth — WAJIB diganti di produksi
JWT_SECRET=<ganti-hasil-openssl-rand-hex-32>

# AI Gateway (kosong = provider grounded-local tanpa biaya LLM eksternal)
GENMATIKA_AI_API_KEY=
GENMATIKA_AI_MODEL=gemini-2.0-flash
GENMATIKA_AI_DAILY_LIMIT=20
GENMATIKA_AI_MONTHLY_BUDGET_USD=50

# Observability (opsional; gunakan port localhost yang belum terpakai)
METRICS_TOKEN=<ganti-hasil-openssl-rand-hex-24>
SENTRY_DSN=
OTEL_EXPORTER_OTLP_ENDPOINT=
PROMETHEUS_PORT=19090
GRAFANA_PORT=13001
GRAFANA_ADMIN_PASSWORD=<ganti-password-grafana-kuat>
EOF

chmod 600 /opt/genmatika/.env
```

> [!IMPORTANT]
> **Perihal `NEXT_PUBLIC_API_ORIGIN`:** Variabel ini dibaca di browser oleh [CbtRunner.tsx](../genmatika-frontend/src/components/exam/CbtRunner.tsx) untuk membangun URL WebSocket CBT (`wss://.../ws/exam/{session_id}`) dan ditanam saat `docker build` ([genmatika-frontend/Dockerfile](../genmatika-frontend/Dockerfile)). Isi dengan domain HTTPS publik (`https://app.genmatika.id`), **bukan** `http://backend:5150`. Karena `genmatika-gateway` langsung meneruskan `/api/v1/` dan `/ws/` ke `backend:5150`, rewrite internal `next.config.ts` tidak memicu loop.

### 3.2. File `/opt/genmatika/config/production.yaml`

Saat ini `genmatika-backend/config/` hanya berisi `development.yaml` dan `test.yaml`. Saat dijalankan dengan `LOCO_ENV=production`, Loco.rs membaca `config/production.yaml`.

```yaml
logger:
  enable: true
  pretty_backtrace: false
  level: info
  format: json

server:
  binding: 0.0.0.0
  port: {{ get_env(name="PORT", default=5150) }}
  host: {{ get_env(name="PUBLIC_APP_URL", default="https://app.genmatika.id") }}
  ident: genmatika-api
  middlewares:
    limit_payload:
      enable: true
      body_limit: 6mb
    logger:
      enable: true
    catch_panic:
      enable: true
    timeout_request:
      enable: true
      timeout: 30000
    compression:
      enable: true
    cors:
      enable: true
      allow_origins:
        - https://app.genmatika.id
      allow_headers:
        - Content-Type
        - Authorization
        - Accept
        - X-Requested-With
      allow_methods:
        - GET
        - POST
        - PUT
        - PATCH
        - DELETE
        - OPTIONS
      max_age: 3600

database:
  uri: {{ get_env(name="DATABASE_URL", default="postgres://genmatika:change-me@postgres:5432/genmatika") }}
  enable_logging: false
  min_connections: 2
  max_connections: 50
  connect_timeout: 5000
  idle_timeout: 30000
  auto_migrate: true
  dangerously_truncate: false
  dangerously_recreate: false

workers:
  mode: ForegroundBlocking

auth:
  jwt:
    secret: {{ get_env(name="JWT_SECRET", default="change-me-in-production") }}
    expiration: 900
```

> [!NOTE]
> `App::before_run` di [app.rs](../genmatika-backend/src/app.rs) **selalu** menjalankan `seed_core_rbac` di semua environment agar tabel `roles`, `permissions`, `role_permissions`, dan `menus` tidak pernah kosong di produksi. Seed data demo hanya berjalan otomatis pada `Environment::Development`, atau di produksi bila env var **`SEED_DEMO_DATA=true`** (`true`/`1`/`yes`, case-insensitive) dipasang pada service `backend` di `.env` VPS. Untuk menampilkan kartu **Akun Demo** & autofill pada laman `/login` di build produksi, set GitHub Repository Variable **`NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS=true`** lalu rebuild image frontend. Bila lebih memilih seeding manual satu kali:
> ```bash
> docker compose -f /opt/genmatika/docker-compose.prod.yml exec backend ./genmatika-backend task seed_data
> ```
> Segera nonaktifkan flag demo & ubah kata sandi akun bawaan sebelum digunakan pengguna nyata.

### 3.3. File `/opt/genmatika/nginx/gateway.conf` (Internal Router Stack)

Container `genmatika-gateway` memusatkan seluruh routing internal GENMATIKA sehingga reverse proxy utama di VPS cukup mengarah ke **satu upstream** (`genmatika-gateway:80`). Header `X-Forwarded-Proto` dari proxy depan tetap dipertahankan agar tidak tertimpa menjadi `http`.

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

map $http_x_forwarded_proto $forwarded_proto {
    default $http_x_forwarded_proto;
    ''      $scheme;
}

server {
    listen 80;
    server_name _;

    # Selaras dengan body_limit 6mb di backend (gambar WebP berita/kursus)
    client_max_body_size 10M;

    # 1. WebSocket CBT (timer server-side & single-session enforcement)
    location /ws/ {
        proxy_pass http://backend:5150;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $forwarded_proto;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    # 2. Streaming SSE GEN-Bot AI (buffering WAJIB dimatikan)
    location = /api/v1/ai/chat/stream {
        proxy_pass http://backend:5150;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $forwarded_proto;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
    }

    # 3. REST API Backend & unggahan WebP (/api/v1/uploads/news/...)
    location /api/v1/ {
        proxy_pass http://backend:5150;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $forwarded_proto;
        proxy_read_timeout 60s;
    }

    # 4. Swagger UI (opsional: hapus blok ini di produksi jika tidak diperlukan)
    location /swagger-ui/ {
        proxy_pass http://backend:5150;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $forwarded_proto;
    }

    location = /api-docs/openapi.json {
        proxy_pass http://backend:5150;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $forwarded_proto;
    }

    # 5. Frontend Next.js
    location / {
        proxy_pass http://frontend:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $forwarded_proto;
    }
}
```

### 3.4. File `/opt/genmatika/docker-compose.prod.yml` (Mode A — Zero Host Ports)

Seluruh nama container dan volume diberi prefiks `genmatika_` agar tidak pernah bertabrakan dengan stack Docker lain. Sesuaikan `mem_limit` dan `cpus` dengan sisa kapasitas VPS Anda.

```yaml
services:
  postgres:
    image: pgvector/pgvector:pg16
    container_name: genmatika-postgres
    restart: unless-stopped
    mem_limit: 1g
    cpus: "1.0"
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    volumes:
      - genmatika_pgdata:/var/lib/postgresql/data
    networks:
      - genmatika_internal
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 5s
      timeout: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    container_name: genmatika-redis
    restart: unless-stopped
    mem_limit: 256m
    cpus: "0.5"
    command: ["redis-server", "--appendonly", "yes", "--maxmemory", "192mb", "--maxmemory-policy", "allkeys-lru"]
    volumes:
      - genmatika_redisdata:/data
    networks:
      - genmatika_internal
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10

  backend:
    image: ghcr.io/${GHCR_OWNER}/genmatika-backend:${IMAGE_TAG:-latest}
    container_name: genmatika-backend
    restart: unless-stopped
    mem_limit: 1g
    cpus: "1.5"
    environment:
      LOCO_ENV: ${LOCO_ENV:-production}
      PORT: 5150
      DATABASE_URL: postgres://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}
      REDIS_URL: redis://redis:6379
      JWT_SECRET: ${JWT_SECRET}
      PUBLIC_APP_URL: ${PUBLIC_APP_URL}
      GENMATIKA_UPLOAD_DIR: /app/uploads
      SEED_DEMO_DATA: ${SEED_DEMO_DATA:-false}
      RUST_LOG: ${RUST_LOG:-info}
      GENMATIKA_AI_API_KEY: ${GENMATIKA_AI_API_KEY:-}
      GENMATIKA_AI_MODEL: ${GENMATIKA_AI_MODEL:-gemini-2.0-flash}
      GENMATIKA_AI_DAILY_LIMIT: ${GENMATIKA_AI_DAILY_LIMIT:-20}
      GENMATIKA_AI_MONTHLY_BUDGET_USD: ${GENMATIKA_AI_MONTHLY_BUDGET_USD:-50}
      SENTRY_DSN: ${SENTRY_DSN:-}
      OTEL_EXPORTER_OTLP_ENDPOINT: ${OTEL_EXPORTER_OTLP_ENDPOINT:-}
      METRICS_TOKEN: ${METRICS_TOKEN}
    volumes:
      - genmatika_uploads:/app/uploads
      - ./config/production.yaml:/app/config/production.yaml:ro
    networks:
      - genmatika_internal
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    healthcheck:
      # Gunakan bash -c karena /bin/sh di debian:bookworm-slim adalah dash (tanpa /dev/tcp)
      test: ["CMD-SHELL", "bash -c 'exec 3<>/dev/tcp/127.0.0.1/5150'"]
      interval: 15s
      timeout: 5s
      retries: 5
      start_period: 20s

  frontend:
    image: ghcr.io/${GHCR_OWNER}/genmatika-frontend:${IMAGE_TAG:-latest}
    container_name: genmatika-frontend
    restart: unless-stopped
    mem_limit: 512m
    cpus: "1.0"
    environment:
      NODE_ENV: production
      PORT: 3000
    networks:
      - genmatika_internal
    depends_on:
      backend:
        condition: service_healthy

  gateway:
    image: nginx:1.27-alpine
    container_name: genmatika-gateway
    restart: unless-stopped
    mem_limit: 128m
    cpus: "0.5"
    volumes:
      - ./nginx/gateway.conf:/etc/nginx/conf.d/default.conf:ro
    networks:
      - genmatika_internal
      - proxy_net
    depends_on:
      backend:
        condition: service_healthy
      frontend:
        condition: service_started

  # Opsional: aktifkan dengan `docker compose -f docker-compose.prod.yml --profile monitoring up -d`
  prometheus:
    image: prom/prometheus:v2.55.0
    container_name: genmatika-prometheus
    restart: unless-stopped
    profiles: ["monitoring"]
    mem_limit: 512m
    ports:
      - "127.0.0.1:${PROMETHEUS_PORT:-19090}:9090"
    volumes:
      - ./monitoring/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - genmatika_prometheus_data:/prometheus
    networks:
      - genmatika_internal
    depends_on:
      - backend

  grafana:
    image: grafana/grafana:11.6.0
    container_name: genmatika-grafana
    restart: unless-stopped
    profiles: ["monitoring"]
    mem_limit: 512m
    ports:
      - "127.0.0.1:${GRAFANA_PORT:-13001}:3000"
    environment:
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_ADMIN_PASSWORD}
      GF_USERS_ALLOW_SIGN_UP: "false"
    volumes:
      - ./monitoring/grafana/provisioning:/etc/grafana/provisioning:ro
      - ./monitoring/grafana/dashboards:/var/lib/grafana/dashboards:ro
      - genmatika_grafana_data:/var/lib/grafana
    networks:
      - genmatika_internal
    depends_on:
      - prometheus

networks:
  genmatika_internal:
    name: genmatika_internal
    driver: bridge
  proxy_net:
    name: ${PROXY_NETWORK:-proxy_net}
    external: true

volumes:
  genmatika_pgdata:
    name: genmatika_pgdata
  genmatika_redisdata:
    name: genmatika_redisdata
  genmatika_uploads:
    name: genmatika_uploads
  genmatika_prometheus_data:
    name: genmatika_prometheus_data
  genmatika_grafana_data:
    name: genmatika_grafana_data
```

> [!WARNING]
> **Inisialisasi izin `/app/uploads` untuk `appuser`:** Backend berjalan sebagai user non-root `appuser` ([genmatika-backend/Dockerfile](../genmatika-backend/Dockerfile)). Sebelum atau setelah volume dibuat, pastikan direktorinya dimiliki `appuser` (umumnya UID/GID `1000`):
> ```bash
> docker volume create genmatika_uploads
> docker run --rm -v genmatika_uploads:/app/uploads alpine sh -c "mkdir -p /app/uploads/news && chown -R 1000:1000 /app/uploads"
> ```
> Jika perlu memastikan UID/GID di container backend: `docker compose -f /opt/genmatika/docker-compose.prod.yml exec backend id`.

### 3.5. Override Opsional untuk Mode B (Jika VPS Memakai Nginx Host Bersama)

Jika reverse proxy Anda berjalan langsung di host VPS (bukan container), **jangan** ubah `docker-compose.prod.yml` untuk membuka port database/backend/frontend. Cukup tambahkan `/opt/genmatika/docker-compose.host-nginx.yml` yang membuka **satu** port lokal tinggi pada `gateway` dan melepas ketergantungan network eksternal `proxy_net`:

```yaml
services:
  gateway:
    ports:
      - "127.0.0.1:${GATEWAY_PORT:-18080}:80"
    networks:
      - genmatika_internal

networks:
  proxy_net:
    external: false
```

Lalu jalankan dengan:

```bash
docker compose -f /opt/genmatika/docker-compose.prod.yml -f /opt/genmatika/docker-compose.host-nginx.yml up -d
```

*(Jika memakai Mode B di CI/CD, cukup sertakan `-f docker-compose.host-nginx.yml` pada perintah `docker compose` di job `deploy` pada Bagian 5.2.)*

---

## 4. Integrasi dengan Reverse Proxy yang Sudah Ada di VPS

Pilih **satu** opsi sesuai reverse proxy yang saat ini sudah aktif di VPS Anda.

### Opsi A1 — Nginx Proxy Manager (NPM) di Docker

1. Pastikan `PROXY_NETWORK` di `.env` sama dengan network container NPM (cek via `docker inspect <nama-container-npm> --format '{{json .NetworkSettings.Networks}}'`).
2. Di UI NPM, tambahkan **Proxy Host**:
   - **Domain Names:** `app.genmatika.id`
   - **Scheme:** `http`
   - **Forward Hostname / IP:** `genmatika-gateway`
   - **Forward Port:** `80`
   - Centang **Websockets Support** dan **Block Common Exploits**.
3. Tab **SSL**: pilih **Request a new SSL Certificate**, centang **Force SSL** dan **HTTP/2 Support**.
4. Tab **Advanced** (Custom Nginx Configuration) agar unggahan WebP & streaming SSE GEN-Bot tidak terbuffering:
   ```nginx
   client_max_body_size 10M;
   proxy_buffering off;
   proxy_cache off;
   proxy_read_timeout 3600s;
   ```

### Opsi A2 — Traefik di Docker

Tambahkan `labels` berikut pada service `gateway` di `docker-compose.prod.yml` (sesuaikan nama `entrypoints`, `certresolver`, dan `network` dengan Traefik eksisting Anda):

```yaml
  gateway:
    # ... konfigurasi lainnya ...
    labels:
      - "traefik.enable=true"
      - "traefik.docker.network=${PROXY_NETWORK}"
      - "traefik.http.routers.genmatika.rule=Host(`app.genmatika.id`)"
      - "traefik.http.routers.genmatika.entrypoints=websecure"
      - "traefik.http.routers.genmatika.tls.certresolver=letsencrypt"
      - "traefik.http.services.genmatika.loadbalancer.server.port=80"
```

### Opsi A3 — Caddy di Docker

Tambahkan blok berikut pada `Caddyfile` Anda (`flush_interval -1` memastikan streaming SSE GEN-Bot mengalir real-time):

```caddy
app.genmatika.id {
    request_body {
        max_size 10MB
    }
    reverse_proxy genmatika-gateway:80 {
        flush_interval -1
    }
}
```

### Opsi B — Nginx di Host VPS Bersama

> [!CAUTION]
> **Jangan** menghapus `/etc/nginx/sites-enabled/default` dan **jangan** memodifikasi file vhost milik sistem lain. Cukup tambahkan **satu** file baru untuk GENMATIKA.

Buat `/etc/nginx/sites-available/genmatika`:

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    listen [::]:80;
    server_name app.genmatika.id;

    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:18080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

Aktifkan secara aman (uji konfigurasi sebelum reload):

```bash
sudo ln -s /etc/nginx/sites-available/genmatika /etc/nginx/sites-enabled/genmatika
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d app.genmatika.id --redirect
```

*(Jika nama variabel `map $http_upgrade $connection_upgrade` sudah didefinisikan oleh file vhost lain di `/etc/nginx/`, cukup hapus blok `map` dari file `genmatika` agar tidak duplikat saat `nginx -t`.)*

---

## 5. Setup CI/CD Otomatis dengan GitHub Actions

Workflow CI eksisting berada di [.github/workflows/ci.yml](../.github/workflows/ci.yml). Tambahkan file `.github/workflows/deploy.yml` untuk membangun image Docker, mengirimkannya ke GHCR, dan men-deploy **hanya** stack `genmatika` di VPS tanpa menyentuh container sistem lain.

### 5.1. Secrets & Variables di GitHub

Buka **Settings -> Secrets and variables -> Actions**:

**Secrets:**

| Nama | Nilai | Wajib |
| :--- | :--- | :--- |
| `VPS_HOST` | IP publik / hostname VPS | Ya |
| `VPS_PORT` | Port SSH VPS (umumnya `22`) | Ya |
| `VPS_USER` | User deployment (`deploy`) | Ya |
| `VPS_SSH_KEY` | Isi private key `genmatika_deploy` (`BEGIN` sampai `END`) | Ya |
| `VPS_APP_DIR` | Direktori stack (`/opt/genmatika`) | Ya |
| `GHCR_PULL_TOKEN` | PAT classic scope `read:packages` (jika repositori **private**) | Jika repo private |

**Variables:**

| Nama | Contoh Nilai | Keterangan |
| :--- | :--- | :--- |
| `GHCR_OWNER` | `org-anda` / `username-anda` (**huruf kecil**) | Namespace GHCR |
| `NEXT_PUBLIC_API_ORIGIN` | `https://app.genmatika.id` | Ditanam saat build image frontend (URL WebSocket CBT) |

### 5.2. Template `.github/workflows/deploy.yml`

Karena `postgres`, `redis`, `backend`, dan `frontend` tidak membuka port host, **health check dijalankan dari dalam stack** melalui container `gateway` (`docker compose exec -T gateway wget ...`). Ini berfungsi identik baik di Mode A (0 port host) maupun Mode B.

```yaml
name: GENMATIKA CD (Shared VPS Docker)

on:
  push:
    branches: [main]
  workflow_dispatch:

concurrency:
  group: production-deploy
  cancel-in-progress: false

permissions:
  contents: read
  packages: write

jobs:
  test:
    name: CI Gate — Backend & Frontend
    runs-on: ubuntu-latest
    services:
      postgres:
        image: pgvector/pgvector:pg16
        env:
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: genmatika_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd "pg_isready -U postgres -d genmatika_test"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
      redis:
        image: redis:7-alpine
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    env:
      TEST_DATABASE_URL: postgres://postgres:postgres@localhost:5432/genmatika_test
      REDIS_URL: redis://localhost:6379
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable
      - uses: Swatinem/rust-cache@v2
        with:
          workspaces: genmatika-backend
      - name: Backend tests
        working-directory: genmatika-backend
        run: cargo test --locked
      - uses: oven-sh/setup-bun@v2
        with:
          bun-version: latest
      - name: Frontend typecheck & build
        working-directory: genmatika-frontend
        run: |
          bun install --frozen-lockfile
          bun run typecheck
          bun run build

  build-and-push:
    name: Build & Push Images (GHCR)
    needs: test
    runs-on: ubuntu-latest
    outputs:
      image_tag: ${{ steps.meta.outputs.tag }}
      ghcr_owner: ${{ steps.meta.outputs.owner }}
    steps:
      - uses: actions/checkout@v4

      - name: Compute image tag & lowercase owner
        id: meta
        run: |
          OWNER="${{ vars.GHCR_OWNER || github.repository_owner }}"
          echo "owner=${OWNER,,}" >> "$GITHUB_OUTPUT"
          echo "tag=sha-${GITHUB_SHA::7}" >> "$GITHUB_OUTPUT"

      - uses: docker/setup-buildx-action@v3

      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Build & push backend image
        uses: docker/build-push-action@v6
        with:
          context: ./genmatika-backend
          push: true
          tags: |
            ghcr.io/${{ steps.meta.outputs.owner }}/genmatika-backend:${{ steps.meta.outputs.tag }}
            ghcr.io/${{ steps.meta.outputs.owner }}/genmatika-backend:latest
          cache-from: type=gha,scope=backend
          cache-to: type=gha,mode=max,scope=backend

      - name: Build & push frontend image
        uses: docker/build-push-action@v6
        with:
          context: ./genmatika-frontend
          push: true
          build-args: |
            NEXT_PUBLIC_API_ORIGIN=${{ vars.NEXT_PUBLIC_API_ORIGIN }}
          tags: |
            ghcr.io/${{ steps.meta.outputs.owner }}/genmatika-frontend:${{ steps.meta.outputs.tag }}
            ghcr.io/${{ steps.meta.outputs.owner }}/genmatika-frontend:latest
          cache-from: type=gha,scope=frontend
          cache-to: type=gha,mode=max,scope=frontend

  deploy:
    name: Deploy GENMATIKA Stack via SSH
    needs: build-and-push
    runs-on: ubuntu-latest
    environment: production
    steps:
      - name: Deploy & internal health check with auto-rollback
        uses: appleboy/ssh-action@v1.2.0
        env:
          APP_DIR: ${{ secrets.VPS_APP_DIR }}
          NEW_TAG: ${{ needs.build-and-push.outputs.image_tag }}
          GHCR_OWNER: ${{ needs.build-and-push.outputs.ghcr_owner }}
          GHCR_PULL_TOKEN: ${{ secrets.GHCR_PULL_TOKEN }}
          GH_ACTOR: ${{ github.actor }}
        with:
          host: ${{ secrets.VPS_HOST }}
          port: ${{ secrets.VPS_PORT }}
          username: ${{ secrets.VPS_USER }}
          key: ${{ secrets.VPS_SSH_KEY }}
          envs: APP_DIR,NEW_TAG,GHCR_OWNER,GHCR_PULL_TOKEN,GH_ACTOR
          script: |
            set -euo pipefail
            cd "$APP_DIR"

            # Gunakan -f docker-compose.host-nginx.yml bila memakai Mode B
            COMPOSE_FILES="-f docker-compose.prod.yml"

            if [ -n "${GHCR_PULL_TOKEN:-}" ]; then
              echo "$GHCR_PULL_TOKEN" | docker login ghcr.io -u "$GH_ACTOR" --password-stdin
            fi

            PREV_TAG=$(grep -E '^IMAGE_TAG=' .env | cut -d'=' -f2- || echo "latest")
            echo "Deploying genmatika $NEW_TAG (previous: $PREV_TAG)..."

            update_tag() {
              local tag="$1"
              if grep -qE '^IMAGE_TAG=' .env; then
                sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=${tag}/" .env
              else
                echo "IMAGE_TAG=${tag}" >> .env
              fi
            }

            update_tag "$NEW_TAG"
            export GHCR_OWNER="$GHCR_OWNER"
            export IMAGE_TAG="$NEW_TAG"

            # Hanya mengelola project compose "genmatika" — container sistem lain tidak disentuh
            docker compose $COMPOSE_FILES pull backend frontend
            docker compose $COMPOSE_FILES up -d --remove-orphans

            # Health check internal lewat genmatika-gateway (bekerja meski 0 port host dibuka)
            HEALTHY=0
            for i in $(seq 1 30); do
              if docker compose $COMPOSE_FILES exec -T gateway wget -qO- http://backend:5150/api/v1/health/ready >/dev/null && \
                 docker compose $COMPOSE_FILES exec -T gateway wget -qO- http://frontend:3000 >/dev/null; then
                HEALTHY=1
                break
              fi
              sleep 3
            done

            if [ "$HEALTHY" -ne 1 ]; then
              echo "ERROR: Health check gagal! Rollback genmatika ke $PREV_TAG..."
              update_tag "$PREV_TAG"
              export IMAGE_TAG="$PREV_TAG"
              docker compose $COMPOSE_FILES pull backend frontend || true
              docker compose $COMPOSE_FILES up -d --remove-orphans
              exit 1
            fi

            # Pembersihan aman: hanya hapus dangling image tanpa menyentuh image sistem lain
            docker image prune -f
            echo "Deploy genmatika $NEW_TAG sukses!"
```

> [!IMPORTANT]
> **Keamanan pembersihan disk di VPS bersama:** Jangan pernah menjalankan perintah prune agresif yang menghapus image milik stack lain yang sedang berhenti sementara. Gunakan hanya `docker image prune -f` (dangling layers saja), atau hapus manual tag lama milik `ghcr.io/<owner>/genmatika-*` yang tidak lagi terpakai.

---

## 6. Verifikasi, Rollback, Backup UU PDP & Troubleshooting

### 6.1. Checklist Verifikasi Pasca-Deploy

```bash
# 1. Pastikan hanya stack genmatika yang ter-update dan sistem lain tetap up
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
docker compose -f /opt/genmatika/docker-compose.prod.yml ps

# 2. Health check publik melalui domain HTTPS
curl -fsS https://app.genmatika.id/api/v1/health/ready

# 3. Jalankan 23 smoke test UAT otomatis
BASE_URL=https://app.genmatika.id ./scripts/uat_smoke.sh

# 4. Uji proteksi endpoint Prometheus
curl -i https://app.genmatika.id/api/v1/metrics/prometheus                         # harus 401
curl -fsS -H "Authorization: Bearer $METRICS_TOKEN" https://app.genmatika.id/api/v1/metrics/prometheus | head -n 10
```

Checklist manual di browser:
- [ ] Login/logout berjalan normal dan sesi tetap aktif saat halaman di-refresh.
- [ ] Ujian **CBT** (`/exam/{sessionId}`) terhubung ke WebSocket `wss://app.genmatika.id/ws/exam/...` dan timer berjalan sinkron.
- [ ] **GEN-Bot** (`/ai`) mengalirkan respons streaming SSE token demi token (tidak tertahan sampai akhir).
- [ ] Unggah gambar WebP berita/kursus sukses dan tetap tampil setelah `docker compose -f /opt/genmatika/docker-compose.prod.yml restart backend`.
- [ ] QR verifikasi e-sertifikat (`/verify/{code}`) mengarah ke `PUBLIC_APP_URL`.

### 6.2. Rollback Manual

```bash
cd /opt/genmatika
sed -i 's/^IMAGE_TAG=.*/IMAGE_TAG=sha-<commit-sebelumnya>/' .env
docker compose -f docker-compose.prod.yml pull backend frontend
docker compose -f docker-compose.prod.yml up -d --remove-orphans
```

### 6.3. Backup Harian PostgreSQL & Uploads (Kepatuhan UU PDP)

Tambahkan cron job (`crontab -e` sebagai user `deploy`) dengan retensi 14 hari:

```cron
0 2 * * * docker exec genmatika-postgres pg_dump -U genmatika genmatika | gzip > /opt/genmatika/backups/db-$(date +\%F).sql.gz && find /opt/genmatika/backups -name 'db-*.sql.gz' -mtime +14 -delete
30 2 * * * docker run --rm -v genmatika_uploads:/data:ro -v /opt/genmatika/backups:/backup alpine tar czf /backup/uploads-$(date +\%F).tar.gz -C /data . && find /opt/genmatika/backups -name 'uploads-*.tar.gz' -mtime +14 -delete
```

Uji restore berkala ke database uji terpisah:

```bash
gunzip -c /opt/genmatika/backups/db-YYYY-MM-DD.sql.gz | docker exec -i genmatika-postgres psql -U genmatika -d genmatika_restore_test
```

### 6.4. Akses Grafana Opsional via SSH Tunnel

Jika profile `monitoring` diaktifkan (port default `13001` pada `127.0.0.1` agar tidak bentrok dengan app lain di `3001`):

```bash
ssh -L 13001:127.0.0.1:13001 deploy@<vps-ip>
# buka http://localhost:13001 di browser
```

### 6.5. Troubleshooting Khusus VPS Bersama

| Gejala | Penyebab Kemungkinan | Solusi |
| :--- | :--- | :--- |
| `network ... declared as external, but could not be found` | Nilai `PROXY_NETWORK` di `.env` tidak cocok dengan nama network proxy eksisting | Jalankan `docker network ls`, lalu sesuaikan `PROXY_NETWORK` di `/opt/genmatika/.env`. |
| `port is already allocated` | Port host Mode B (`18080`) atau monitoring (`19090`/`13001`) sudah dipakai sistem lain | Cek dengan `ss -tulpn`, lalu ganti `GATEWAY_PORT`, `PROMETHEUS_PORT`, atau `GRAFANA_PORT` di `.env`. |
| WebSocket CBT gagal konek (`Mixed Content` / putus) | `NEXT_PUBLIC_API_ORIGIN` belum HTTPS publik saat build frontend, atau WebSocket Support di NPM/proxy belum aktif | Pastikan `NEXT_PUBLIC_API_ORIGIN=https://app.genmatika.id` di GitHub Variable lalu rebuild, dan aktifkan WebSockets di reverse proxy depan. |
| Streaming SSE GEN-Bot muncul sekaligus di akhir | Reverse proxy depan (NPM / Caddy / Nginx host) masih melakukan buffering | Tambahkan `proxy_buffering off;` di NPM/Nginx host atau `flush_interval -1` di Caddy. |
| Backend restart / gagal start (`production.yaml` tidak ditemukan) | `LOCO_ENV=production` aktif tetapi file `/opt/genmatika/config/production.yaml` belum ada atau salah path | Buat file sesuai Bagian 3.2 dan pastikan mount `./config/production.yaml:/app/config/production.yaml:ro` aktif. |
| Upload WebP gagal (`Permission denied`) | Volume `genmatika_uploads` dimiliki `root`, bukan `appuser` | Jalankan `chown -R 1000:1000 /app/uploads` pada volume `genmatika_uploads` (Bagian 3.4). |
| Sistem lain di VPS ikut lambat saat beban tinggi | Tidak ada batas resource atau build Rust dijalankan di VPS | Pastikan build tetap di GitHub Actions (GHCR) dan sesuaikan `mem_limit` / `cpus` pada `docker-compose.prod.yml`. |
| Pull image GHCR gagal (`unauthorized`) | Repositori private dan `GHCR_PULL_TOKEN` belum diisi | Buat PAT `read:packages`, simpan di GitHub Secret `GHCR_PULL_TOKEN`, lalu jalankan ulang job `deploy`. |
