# GENMATIKA — Generasi Terampil AI & TIK

Platform Digital Pembelajaran, Ujian CBT, Pemetaan Karier, dan Pengembangan Talenta AI & TIK (Arsitektur v2.1 — Single-Tenant Multi-Sekolah).

## Struktur Repositori

- `genmatika-backend/` — Backend Modular Monolith **Rust (Loco.rs / Axum + SeaORM + PostgreSQL + OpenAPI `utoipa`)**
- `genmatika-frontend/` — Frontend **Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui + Redux Toolkit (RTK + RTK Query) + TanStack Table v8 + TanStack Charts**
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

## Menjalankan Proyek Secara Lokal

### 1. Backend Rust (`http://localhost:5150`)

Pastikan PostgreSQL aktif dan database `genmatika` tersedia (atau jalankan `docker compose up -d`).

```bash
cd genmatika-backend
cargo run -- start
```

- Health check: `GET http://localhost:5150/api/v1/health`
- OpenAPI Swagger UI: `http://localhost:5150/swagger-ui/`
- Seed data demo (idempotent, termasuk Bank Soal + paket GM-EXAM + E-Sertifikat Fase 2) dijalankan otomatis saat startup.
- Jalankan uji integrasi backend (termasuk Fase 2 CBT, WebSocket, anti-cheat, sertifikat & isolasi multi-sekolah):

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
| `alumni` | `alumni@genmatika.id` | Alumni |

Contoh alur Fase 2 di UI:
- `/exam` — katalog CBT untuk peserta, riwayat sesi, serta tab pengelola (Paket Ujian, Bank Soal 6 tipe, Sesi & Penilaian Esai, analitik).
- `/exam/{sessionId}` — halaman CBT terisolasi (layar penuh) dengan timer server via WebSocket, auto-save offline, anti-cheat, dan hasil ujian.
- `/certificates` — daftar & unduhan e-sertifikat milik peserta, atau manajemen penerbitan/cabut untuk pengelola.
- `/verify` dan `/verify/{code}` — halaman publik verifikasi keaslian sertifikat (valid/dicabut/tidak ditemukan) + QR & PDF.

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
