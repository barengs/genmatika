# GENMATIKA — Generasi Terampil AI & TIK

Platform Digital Pembelajaran, Ujian CBT, Pemetaan Karier, dan Pengembangan Talenta AI & TIK (Arsitektur v2.1 — Single-Tenant Multi-Sekolah).

## Struktur Repositori

- `genmatika-backend/` — Backend Modular Monolith **Rust (Loco.rs / Axum + SeaORM + PostgreSQL + OpenAPI `utoipa`)**
- `genmatika-frontend/` — Frontend **Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui + Redux Toolkit (RTK + RTK Query) + TanStack Table v8 + TanStack Charts**
- `docs/DEPLOY_VPS_CICD.md` — Panduan deployment produksi ke VPS bersama (Docker container terisolasi + reverse proxy eksisting + CI/CD GitHub Actions)
- `BLUEPRINT_GENMATIKA_V2.md` — Master Blueprint Arsitektur & Spesifikasi Sistem v2.1
- `docker-compose.yml` — PostgreSQL (`pgvector`) & Redis untuk lingkungan lokal

## Status Implementasi Saat Ini

- **Fase 0 (Fondasi & Design System):** Selesai — Loco.rs + SeaORM + PostgreSQL, Auth Argon2id + HttpOnly JWT + UU PDP consents, 11-Role RBAC, `SchoolScope` Anti-IDOR, OpenAPI 3.1 Swagger, Next.js + Redux Toolkit (RTK + RTK Query) + TanStack Table v8 + TanStack Charts + AdminLTE/Velzon shell.
- **Fase 1 (True MVP — Multi-Sekolah, GM-NEWS & GM-LEARN):** Selesai —
  - Manajemen Sekolah/Kelas, Kode Gabung Kelas, & Import Massal CSV Siswa/Guru (`/schools/[id]`)
  - **GM-NEWS:** CMS Artikel Berita, PostgreSQL Full-Text Search, Kategori/Tag, Agenda Events, halaman publik `/news/[slug]`, Like/Bookmark, & Komentar
  - **GM-LEARN:** Katalog Course, Builder Modul/Lesson, `YouTubeEmbedPlayer` (YouTube IFrame Player API) + pelacakan `lesson_progress` otomatis, Forum Q&A, Tugas Proyek + Penilaian Rubrik Berbobot Mentor, & Kuis Dasar auto-graded.
- **Fase 2 (CBT High-Concurrency & E-Sertifikat):** Selesai —
  - **Bank Soal Independen (6 Tipe):** `multiple_choice`, `complex_multiple_choice`, `true_false`, `short_answer`, `matching`, dan `essay` lengkap dengan filter tipe/difficulty/kategori/kompetensi.
  - **GM-EXAM (CBT):** Paket ujian dengan jadwal, durasi, KKM, batas percobaan, randomisasi soal, cakupan sekolah (`SchoolScope`), serta Bank Soal & manajemen sesi/penilaian esai.
  - **Server-Side Time Authority & Offline Auto-Save:** `POST /api/v1/exams/{id}/start` mengembalikan `server_deadline_at`; WebSocket `/ws/exam/{session_id}` mengirim `timer_tick` tiap detik dan menegakkan sesi tunggal; auto-save ter-debounce + buffer `localStorage`, jawaban ditolak setelah deadline + toleransi 5 detik, dan sesi kedaluwarsa dikumpulkan otomatis. Route CBT terisolasi `/exam/[sessionId]`.
  - **Anti-Cheat Engine:** Wajib fullscreen (strict), deteksi perpindahan tab/fokus, copy/paste/context-menu, eskalasi peringatan, diskualifikasi otomatis, serta audit `exam_cheat_logs`. Setiap sesi hanya mengizinkan satu koneksi WebSocket aktif.
  - **Analitik Kompetensi & Remedial:** Distribusi nilai, penguasaan kompetensi per peserta, kualitas butir soal, rekomendasi remedial, dan penilaian esai manual oleh mentor/pengelola.
  - **E-Sertifikat Kompetensi:** Terbit otomatis saat lulus CBT (PDF + QR Code), halaman `/certificates` untuk peserta/pengelola (terbit manual & cabut), serta verifikasi publik `/verify` dan `/verify/{code}` tanpa autentikasi.
  - **Load Test k6:** `loadtest/k6_cbt.js` untuk simulasi ≥1.000 koneksi CBT concurrent (register, start, autosave 6 tipe soal, WebSocket timer tick, submit) dengan threshold performa.
- **Fase 3 (Career Dual-Track & Inspire):** Selesai —
  - **GM-CAREER Sub-Modul 1 (Privat):** Instrumen asesmen tervalidasi & versioned (RIASEC, literasi digital/AI, preferensi belajar, aspirasi pendidikan/karier), sesi & jawaban mentah (`assessment_responses`) terpisah dari hasil terinterpretasi (`career_results`), radar skor dimensi, penjelasan ramah siswa, rekomendasi bidang/jurusan/profesi + kursus GENMATIKA, peta jalan karier, dan tinjauan/konsultasi Career Advisor. Setiap hasil memuat disclaimer **"indikatif, bukan keputusan mutlak"**.
  - **GM-CAREER Sub-Modul 2 (Opt-In):** Alumni Showcase (foto, tahun wisuda, keahlian, E-Sertifikat terverifikasi, Open to Work/Internship), portofolio (GitHub/demo/desain/produk AI/video YouTube), Talent Search recruiter (skill/sertifikat/domisili/ketersediaan), serta Job Board (magang/full-time/part-time/freelance; onsite/hybrid/remote) dengan lamaran memakai profil & portofolio.
  - **Gerbang UU PDP Ketat:** Default `is_public_profile = false`; profil hanya tampil publik/recruiter jika `alumni` (atau usia ≥18) **dan** consent `alumni_public_showcase` diberikan **dan** `is_public_profile = true`. Pencabutan consent/visibilitas langsung menghapus profil dari direktori, Talent Search, dan lampiran lamaran. Siswa aktif & hasil asesmen privat tidak pernah diekspos.
  - **GM-INSPIRE:** Quote harian dengan kartu siap bagikan, Kisah Sukses dengan embed YouTube, tantangan mingguan + jurnal refleksi privat, gamifikasi sehat (`user_points` ledger, lencana, streak, level — tanpa leaderboard agresif), serta pelaporan & antrean moderasi konten untuk Content Editor/Admin.
- **Fase 4 (AI Engine & Optimasi Skala):** Selesai —
  - **AI Service Gateway:** seluruh pemanggilan LLM eksklusif lewat backend. **PII Filter** menyamarkan nama, email, telepon, NISN, dan nama sekolah sebelum teks dikirim; **Prompt-Injection Guard** memisahkan system prompt dari input pengguna; **Quota Redis** (dengan fallback memori) membatasi 20 interaksi/user/hari + hard budget bulanan; seluruh aktivitas tercatat di `ai_usage_logs` (prompt yang sudah disamarkan, token, biaya, latensi, status).
  - **GEN-Bot (RAG + SSE):** `pgvector` (`VECTOR(768)`) dipakai bila extension tersedia, dengan fallback cosine similarity di Rust agar tetap berjalan pada PostgreSQL tanpa `vector`. Materi kursus diindeks sebagai chunk (`knowledge_embeddings`) dan dijawab via streaming **Server-Sent Events** (`POST /api/v1/ai/chat/stream`, event `token`/`sources`/`done`). Akses materi dibatasi oleh enrollment/`SchoolScope`.
  - **AI Career Helper & Content Assistant:** memakai gateway yang sama dengan penanda eksplisit **"Saran AI — bukan keputusan final"**.
  - **AI Essay Rubric Assistant:** draf penilaian esai/proyek dihasilkan **asinkron via Loco Worker** (`ai_essay_grader_worker`) berdasarkan `rubric_criteria`; mentor/admin wajib meninjau dan dapat menetapkan nilai final (tersimpan ke `submissions`/`exam_answers`).
  - **Observability:** `GET /api/v1/health/ready` dan `GET /api/v1/metrics` (admin) untuk agregat request, error, kuota terlampaui, token, biaya, latensi, dan provider AI — siap dikonsumsi Prometheus/Grafana. `SENTRY_DSN`/`OTEL_*` dapat diaktifkan di deployment tanpa perubahan kode.

## Menjalankan Proyek Secara Lokal

### 1. Backend Rust (`http://localhost:5150`)

Pastikan PostgreSQL aktif dan database `genmatika` tersedia (atau jalankan `docker compose up -d`).

```bash
cd genmatika-backend
cargo run -- start
```

- Health check: `GET http://localhost:5150/api/v1/health`
- OpenAPI Swagger UI: `http://localhost:5150/swagger-ui/`
- Seed data demo (idempotent, termasuk Bank Soal + paket GM-EXAM + E-Sertifikat Fase 2 + instrumen asesmen, rujukan karier, alumni showcase, lowongan, dan konten GM-INSPIRE Fase 3) dijalankan otomatis saat startup.
- Jalankan uji integrasi backend (Fase 1, Fase 2 CBT/WebSocket/anti-cheat/sertifikat, Fase 3 asesmen & PDP gate, Fase 4 AI PII/quota/RAG/worker/observability, serta isolasi multi-sekolah):

```bash
cd genmatika-backend
cargo test
```

### 2. Frontend Next.js (`http://localhost:3000`)

```bash
cd genmatika-frontend
bun install
bun run dev
```

### Akun Demo Pengembangan (Password: `password123`)

| Role | Email | Cakupan |
| :--- | :--- | :--- |
| `super_admin` | `admin@genmatika.id` | Global (semua sekolah) |
| `exam_manager` | `exammgr@genmatika.id` | Global (Bank Soal, GM-EXAM, analitik & sesi CBT) |
| `school_admin` | `admin.sman1@genmatika.id` | Terisolasi ke SMAN 1 Nusantara Bandung |
| `school_admin` | `admin.smk2@genmatika.id` | Terisolasi ke SMK Telkom Digital Jakarta |
| `mentor` | `mentor@genmatika.id` | SMAN 1 Nusantara Bandung |
| `student` | `siswa@genmatika.id` | SMAN 1 Nusantara Bandung |
| `career_advisor` | `advisor@genmatika.id` | Tinjauan hasil asesmen & rujukan karier (Fase 3) |
| `recruiter` | `recruiter@genmatika.id` | Talent Search & Job Board (Fase 3) |
| `content_editor` | `content_editor@genmatika.id` | Konten & moderasi GM-INSPIRE (Fase 3) |
| `alumni` | `alumni@genmatika.id` | Alumni (E-Sertifikat `GM-2026-000104` / `VERIFY-GM-UX-104`, profil showcase opt-in) |

Contoh alur Fase 2 di UI:
- `/exam` — katalog CBT untuk peserta, riwayat sesi, serta tab pengelola (Paket Ujian, Bank Soal 6 tipe, Sesi & Penilaian Esai, analitik).
- `/exam/{sessionId}` — halaman CBT terisolasi (layar penuh) dengan timer server via WebSocket, auto-save offline, anti-cheat, dan hasil ujian.
- `/certificates` — daftar & unduhan e-sertifikat milik peserta, atau manajemen penerbitan/cabut untuk pengelola.
- `/verify` dan `/verify/{code}` — halaman publik verifikasi keaslian sertifikat (valid/dicabut/tidak ditemukan) + QR & PDF.

Contoh alur Fase 3 di UI:
- `/career` — tab **Asesmen Karier (Privat)** untuk siswa/alumni (mulai instrumen, jawab skala 1–5, lihat radar skor, rekomendasi kursus, peta jalan, dan catatan advisor); tab **Tinjauan Advisor** untuk `career_advisor`; tab **Profil Alumni Saya** untuk mengisi profil/portofolio dan mengaktifkan/mencabut persetujuan `alumni_public_showcase`; tab **Alumni Showcase / Pencarian Talenta** (recruiter); tab **Job Board** untuk melihat lowongan, melamar, dan mengelola lamaran/lowongan.
- `/ai` — tab **GEN-Bot Chat** (pilih kursus, tanya materi, jawaban streaming SSE + sumber RAG, kartu kuota/privasi, audit pemakaian); tab **Penilaian Esai AI (Mentor)** (buat draf dari submission/jawaban esai, tinjau rubrik, setujui nilai final).
- `/inspire` — tab **Inspirasi Hari Ini** (kutipan harian + kartu bagikan, carousel kutipan, kisah sukses dengan embed YouTube, tombol laporkan); tab **Tantangan, Refleksi & Poin** (tantangan mingguan, jurnal refleksi privat, lencana/streak/poin); tab **Moderasi & Konten** untuk `content_editor`/admin (antrean laporan, buat kutipan/kisah/tantangan).

Endpoint utama Fase 3 (prefix `/api/v1`):
- Career: `GET /career/assessment-types`, `POST /career/assessments/{type}/start`, `POST /career/sessions/{id}/submit`, `GET /career/results`, `POST /career/results/{id}/review`, `GET|POST /career/references`
- Alumni/Talent: `GET|PUT /alumni/profile`, `POST /alumni/visibility`, `GET|POST|PUT|DELETE /alumni/portfolios`, `GET /public/alumni`, `GET /talent`, `POST /users/me/consents`
- Jobs: `GET|POST /jobs`, `GET|PUT /jobs/{id}`, `POST /jobs/{id}/apply`, `GET /job-applications`, `PUT /job-applications/{id}/status`, `GET /industry-partners`
- Inspire: `GET /inspire/quotes/daily`, `GET|POST /inspire/quotes`, `GET|POST /inspire/stories`, `GET|POST /inspire/challenges`, `GET|POST /inspire/reflections`, `GET /users/me/achievements`, `GET|POST /inspire/reports`, `PUT /inspire/reports/{id}/resolve`

## Konfigurasi AI Gateway (Fase 4)

| Variabel | Default | Fungsi |
| :--- | :--- | :--- |
| `GENMATIKA_AI_API_KEY` | kosong | Jika diisi, memakai Gemini API (model `gemini-2.0-flash`); jika kosong, memakai penyedia lokal `grounded-local` yang menjawab hanya dari konteks RAG. |
| `GENMATIKA_AI_MODEL` | `gemini-2.0-flash` | Model Gemini yang dipakai. |
| `GENMATIKA_AI_DAILY_LIMIT` | `20` | Batas interaksi GEN-Bot per user per hari. |
| `GENMATIKA_AI_MONTHLY_BUDGET_USD` | `50` | Hard budget cap sistem per bulan. |
| `REDIS_URL` | `redis://127.0.0.1:6379` | Backend kuota/rate limit. Jika Redis tidak tersedia, gateway jatuh ke penyimpanan memori proses. |

Endpoint AI utama (prefix `/api/v1`, semua kecuali health mensyaratkan Bearer token):
`POST /ai/chat` (JSON), `POST /ai/chat/stream` (SSE), `POST /ai/career/interpret` (Career Helper), `POST /ai/content/assist` (Content Assistant), `GET /ai/quota`, `GET /ai/usage`, `POST /ai/knowledge/reindex` (admin/course_manager), `POST /ai/essays/draft`, `GET /ai/essay-drafts`, `PUT /ai/essay-drafts/{id}/review` (mentor/admin), `GET /ai/health`, `GET /metrics` (admin), `GET /health/ready`.

> Catatan: `pgvector` tidak wajib terpasang. Migration akan mengaktifkan extension bila tersedia dan memakai kolom `VECTOR(768)`; jika tidak, kolom `TEXT` + cosine similarity di Rust. API key LLM tidak pernah dikirim ke frontend.

## Fase 5 — Release Hardening & Delivery

Seluruh stack dapat dijalankan dengan Docker Compose (PostgreSQL `pgvector`, Redis, backend Rust, frontend Next.js, Prometheus, dan Grafana):

```bash
cp .env.example .env      # ganti JWT_SECRET & METRICS_TOKEN di produksi
docker compose up -d --build
docker compose ps
```

- Frontend: `http://localhost:3000` · Backend/Swagger: `http://localhost:5150/swagger-ui/`
- Prometheus: `http://localhost:9090` · Grafana: `http://localhost:3001` (dashboard **GENMATIKA — AI Gateway Overview** otomatis terprovision).
- Endpoint scrape metrik: `GET /api/v1/metrics/prometheus`. Jika `METRICS_TOKEN` diset, aktifkan blok `authorization` (`Bearer <token>`) di `monitoring/prometheus/prometheus.yml` atau kirim header `X-Metrics-Token: <token>`. Endpoint JSON admin tetap di `GET /api/v1/metrics`.
- CI GitHub Actions: `cargo build --locked`, `cargo test --locked` (Postgres + Redis service), `bun run typecheck`, `bun run build`, dan validasi `docker compose config`.
- Panduan deploy produksi ke VPS bersama yang sudah menjalankan container/sistem lain (stack Docker terisolasi di belakang `genmatika-gateway`, integrasi NPM/Traefik/Caddy/Host Nginx, GHCR, WebSocket CBT, SSE GEN-Bot, rollback otomatis, & backup UU PDP): lihat [docs/DEPLOY_VPS_CICD.md](./docs/DEPLOY_VPS_CICD.md).

### UAT & Penetration Test Otomatis

```bash
# Pastikan backend berjalan, lalu jalankan 23 pemeriksaan alur kritis:
BASE_URL=http://127.0.0.1:5150 ./scripts/uat_smoke.sh

# Regression + security suite backend (SQLi, XSS, privilege escalation, SchoolScope IDOR,
# PDP/recruiter isolation, prompt injection, PII filter, kuota, RAG, worker, metrik):
cd genmatika-backend && cargo test
```

### Checklist Rilis v1.0

- [ ] `JWT_SECRET`, `POSTGRES_PASSWORD`, `METRICS_TOKEN`, dan `GRAFANA_ADMIN_PASSWORD` diganti dari default.
- [ ] `GENMATIKA_AI_API_KEY` diisi bila memakai Gemini; tanpa itu gateway memakai provider `grounded-local` (RAG tanpa biaya LLM).
- [ ] `GENMATIKA_AI_DAILY_LIMIT` dan `GENMATIKA_AI_MONTHLY_BUDGET_USD` disesuaikan dengan anggaran.
- [ ] `SENTRY_DSN` / `OTEL_EXPORTER_OTLP_ENDPOINT` diisi untuk error tracking & tracing produksi.
- [ ] Backup terenkripsi PostgreSQL diuji restore berkala (UU PDP — hak subjek data & retensi).
- [ ] Load test k6 CBT dijalankan terhadap lingkungan staging sebelum go-live.
- [ ] UAT smoke + `cargo test` + `bun run typecheck && bun run build` lulus di commit rilis.

## Load Test CBT (k6)

Script `loadtest/k6_cbt.js` mensimulasikan hingga **1.000 VU concurrent** (dapat diubah lewat `VUS`). Script akan login sebagai `exammgr@genmatika.id`, membuat/memakai ulang paket ujian khusus load test berjudul `LOADTEST CBT - JANGAN HAPUS (k6)` dengan `max_attempts` besar, lalu setiap VU meregistrasi akun sekali dan berulang kali menjalankan siklus: start sesi → autosave jawaban (6 tipe soal) → koneksi WebSocket `/ws/exam/{session_id}` (menerima `connected`, `timer_tick`, ping/pong) → submit.

Pastikan backend dan seed demo sudah berjalan, lalu:

```bash
# Instal k6 terlebih dahulu (mis. macOS): brew install k6
k6 run loadtest/k6_cbt.js

# Kustomisasi beban / durasi / target ujian
BASE_URL=http://127.0.0.1:5150 VUS=1000 HOLD_SECONDS=20 k6 run loadtest/k6_cbt.js
VUS=1200 RAMP_UP=3m PLATEAU=5m RAMP_DOWN=1m k6 run loadtest/k6_cbt.js
EXAM_ID=<uuid-paket-ujian-published> VUS=500 k6 run loadtest/k6_cbt.js
```

Variabel lingkungan utama: `BASE_URL`, `WS_BASE`, `VUS` (default `1000`), `RAMP_UP` (`2m`), `PLATEAU` (`3m`), `RAMP_DOWN` (`30s`), `HOLD_SECONDS` (durat koneksi WS per iterasi, default `20`), `THINK_SECONDS` (`1`), `PING_INTERVAL_MS` (`5000`), `MAX_ANSWERS` (`0` = semua soal), `EXAM_ID`, `EXAM_TITLE`, `MANAGER_EMAIL`, `MANAGER_PASSWORD`, `STUDENT_PASSWORD`. Threshold kegagalan mencakup `checks`, `ws_connected_rate`, `session_completed_rate`, latensi start/save/WS/submit, dan `http_req_failed`.
