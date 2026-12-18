# DOKUMEN BLUEPRINT ARSITEKTUR PERANGKAT LUNAK
## PLATFORM DIGITAL "GENMATIKA"
**Generasi Mahir TIK & AI**
*"Cakap Digital, Cerdas Ber-AI, Kreatif, dan Berdaya Saing"*

---

### INFORMASI & KONTROL DOKUMEN

| Atribut | Keterangan |
| :--- | :--- |
| **Judul Dokumen** | Software Architecture Blueprint – Platform GENMATIKA |
| **Kode Dokumen** | `DOC-ARCH-GENMATIKA-001` |
| **Versi** | 1.0 (Final Draft) |
| **Status** | Siap Implementasi |
| **Penyusun** | Software Architect – Tim Pengembang GENMATIKA |
| **Target Pengguna** | Stakeholder, Project Manager, UI/UX Designer, Frontend & Backend Engineer, DevOps |

---

### DAFTAR ISI
1. Pendahuluan & Visi Arsitektur
2. Ruang Lingkup & Daftar Fitur Komprehensif
3. Arsitektur Sistem & Kebutuhan Teknologi (*Tech Stack*)
4. Desain Struktur Data & Skema Basis Data (ERD)
5. Panduan Identitas Visual (*Design System*)
6. Strategi Keamanan & Skalabilitas
7. Peta Jalan Pengembangan (*Roadmap*)

---

## BAB 1: PENDAHULUAN & VISI ARSITEKTUR

### 1.1 Latar Belakang
**GENMATIKA** (*Generasi Mahir TIK & AI*) adalah ekosistem pelatihan digital terpadu yang bertujuan mencetak sumber daya manusia unggul, adaptif, dan siap bersaing di era kecerdasan buatan. Untuk mendukung visi tersebut, dibutuhkan sebuah platform aplikasi web yang andal, cepat, aman, serta mampu mengintegrasikan seluruh layanan pembelajaran dan pengembangan karir dalam satu pintu.

### 1.2 Prinsip Desain Arsitektur
Sebagai landasan teknis pengembangan, arsitektur GENMATIKA mengacu pada empat prinsip utama:
1. **Modularitas Tinggi:** Setiap layanan (Berita, Pelatihan, Ujian, Karir, dan Motivasi) dirancang sebagai modul terpisah agar mudah dikembangkan (*maintainable*) tanpa mengganggu modul lain.
2. **High Concurrency Ready:** Dirancang untuk menangani lonjakan pengguna secara serentak (*traffic spike*), terutama saat pelaksanaan ujian berbasis komputer (CBT).
3. **AI-First Experience:** Memungkinkan integrasi kecerdasan buatan (seperti asisten belajar interaktif) secara mulus ke dalam alur pengguna.
4. **User-Centric & Responsif:** Antarmuka modern yang optimal diakses melalui desktop, tablet, maupun ponsel pintar.

---

## BAB 2: RUANG LINGKUP & DAFTAR FITUR KOMPREHENSIF

### 2.1 Modul Inti & Manajemen Pengguna (*Core Platform*)
* **Single Sign-On (SSO) & Autentikasi:** Registrasi dan masuk menggunakan email atau akun Google OAuth dengan verifikasi email otomatis.
* **Role-Based Access Control (RBAC):** Pengaturan hak akses bertingkat:
  * *Super Admin:* Kontrol penuh sistem, manajemen pengguna, dan laporan analitik.
  * *Instruktur / Mentor:* Pengelolaan kelas, materi pelatihan, dan bank soal ujian.
  * *Peserta / Siswa:* Akses penuh ke pelatihan, ujian, berita, dan motivasi.
  * *Alumni:* Akses pembaruan profil karir dan portofolio digital.
  * *Mitra Industri / Recruiter:* Akses direktori alumni untuk kebutuhan rekrutmen.
* **Dashboard Personalisasi:** Ringkasan progres belajar, jadwal ujian terdekat, kutipan motivasi harian, dan rekomendasi berita.
* **Sistem Notifikasi Terpadu:** Pemberitahuan *in-app*, email, atau WhatsApp untuk pengingat ujian dan penerbitan sertifikat.

### 2.2 Ruang Berita Online (*Tech & AI News Hub*)
* **Portal Artikel & Kurasi:** Publikasi berita perkembangan TIK, AI, dan agenda GENMATIKA.
* **Kategorisasi & Tagging:** Filter topik (AI, Pemrograman, Desain Digital, Cyber Security, Beasiswa).
* **Editor Konten Kaya (*Rich Text/Markdown*):** Mendukung penyematan video, gambar, dan blok kode program (*syntax highlighting*).
* **Interaksi Pembaca:** Fitur *bookmark*, suka (*like*), komentar termoderasi, dan tombol berbagi ke media sosial.
* **Optimasi SEO:** URL ramah mesin pencari (*slug*), *meta tags* dinamis, dan *sitemap* otomatis.

### 2.3 Ruang Pelatihan (*Learning Management System*)
* **Katalog Kelas & *Learning Path*:** Jalur belajar terstruktur dari tingkat pemula hingga mahir.
* **Multi-format Media Pelatihan:**
  * Video *streaming* adaptif (HLS) dengan proteksi *watermark* dinamis.
  * Modul PDF/E-book interaktif dan salindia presentasi.
  * Integrasi kelas langsung (*Live Class* via Zoom/Google Meet).
* **Pelacakan Progres (*Progress Tracking*):** Indikator persentase penyelesaian setiap modul.
* **Forum Diskusi & Q&A:** Ruang tanya jawab terarah antara peserta dan instruktur.
* **Asisten Belajar AI (GEN-Bot):** *Chatbot* berbasis konteks materi untuk membantu menjawab pertanyaan teknis peserta.
* **E-Sertifikat Otomatis:** Penerbitan sertifikat digital dilengkapi QR Code verifikasi keaslian.

### 2.4 Ruang Ujian (*Computer Based Test / CBT*)
* **Bank Soal Komprehensif:** Mendukung Pilihan Ganda, Pilihan Ganda Kompleks, Benar/Salah, Isian Singkat, dan Esai.
* **Manajemen Paket Ujian:** Pengacakan urutan soal dan opsi jawaban, pengaturan durasi, serta jadwal ujian.
* **Anti-Cheat Engine:**
  * Deteksi perpindahan tab/jendela peramban (*Tab Switch Detection*).
  * Mode layar penuh wajib (*Fullscreen Lock*).
  * *Auto-save* jawaban berkala ke penyimpanan lokal dan server untuk antisipasi putus koneksi.
* **Penilaian & Analitik Otomatis:** Koreksi otomatis untuk soal objektif, penilaian rubrik untuk esai, serta rekapitulasi nilai dan batas kelulusan (*passing grade*).

### 2.5 Ruang Karir (*Alumni Showcase & Talent Pool*)
* **Direktori Profil Alumni:** Menampilkan foto, bidang keahlian, sertifikasi GENMATIKA, dan status ketersediaan kerja.
* **Portofolio Digital:** Tautan proyek nyata, repositori GitHub, desain, atau produk AI.
* **Rekam Jejak & Testimoni:** Informasi tempat bekerja atau studi lanjut alumni.
* **Filter Pencarian Talenta:** Pencarian alumni berdasarkan keahlian spesifik untuk mitra industri.
* **Papan Informasi Lowongan & Magang:** Publikasi peluang karir dari mitra GENMATIKA.

### 2.6 Ruang Motivasi (*Inspiration Hub*)
* **Daily Quote Carousel:** Kutipan motivasi harian dengan desain kartu yang dapat diunduh dan dibagikan.
* **Kisah Sukses (*Success Stories*):** Artikel dan video perjalanan inspiratif alumni maupun praktisi TIK/AI.
* **Pencarian & Filter Tema:** Pengelompokan berdasarkan kategori (Semangat Belajar, Karir Digital, Inovasi AI, Kewirausahaan).

---

## BAB 3: ARSITEKTUR SISTEM & KEBUTUHAN TEKNOLOGI

Pada tahap awal, sistem menggunakan pendekatan **Modular Monolith** untuk efisiensi sumber daya dan kecepatan pengembangan. Struktur kode dirancang terisolasi agar siap dipecah menjadi **Microservices** (khususnya layanan CBT dan pemrosesan video) ketika skala pengguna meningkat pesat.

| Lapisan Sistem | Teknologi Rekomendasi | Alasan Pemilihan |
| :--- | :--- | :--- |
| **Frontend (Web App)** | **Next.js (React + TypeScript)** | Mendukung SSR/SSG untuk SEO Ruang Berita & Karir, serta interaktivitas tinggi untuk LMS & CBT. |
| **UI & Styling** | **Tailwind CSS + Shadcn/UI** | Mempermudah penerapan sistem warna gradasi resmi GENMATIKA secara konsisten. |
| **State Management** | **Zustand & TanStack Query** | Sinkronisasi *state* ujian CBT dan *caching* data pelatihan di sisi klien. |
| **Backend API** | **Node.js (NestJS + TypeScript)** | Arsitektur modular yang kuat dan seragam dengan bahasa pemrograman frontend. |
| **Komunikasi Real-time** | **WebSocket (Socket.io)** | Menangani *timer* ujian CBT secara presisi dan notifikasi langsung. |
| **Integrasi AI** | **LLM API (Gemini API)** | Mendukung fitur asisten belajar GEN-Bot dan kurasi/ringkasan berita otomatis. |
| **Database Utama** | **PostgreSQL** | Basis data relasional yang sangat andal untuk transaksi data ujian dan sertifikasi. |
| **Cache & Session** | **Redis** | Menyimpan *state* sementara sesi ujian CBT dan mempercepat akses halaman populer. |
| **Storage & CDN** | **Cloudflare R2 / AWS S3 + CDN** | Penyimpanan media (gambar, PDF, video) berbiaya efisien dengan distribusi cepat. |
| **Infrastruktur & CI/CD** | **Docker & GitHub Actions** | Konsistensi lingkungan *server* dan otomatisasi proses *deployment*. |
| **Monitoring** | **Sentry & Grafana** | Pelacakan *error* secara *real-time* dan pemantauan performa server. |

---

## BAB 4: DESAIN STRUKTUR DATA & SKEMA BASIS DATA (ERD)

Berikut adalah definisi tabel utama pada basis data relasional **PostgreSQL**:

### 4.1 Identitas & Pengguna
* **`users`**: `id` (UUID, PK), `full_name` (VARCHAR), `email` (VARCHAR, UNIQUE), `password_hash` (VARCHAR), `role` (ENUM: `admin`, `instructor`, `student`, `alumni`), `avatar_url` (TEXT), `is_verified` (BOOLEAN), `created_at` (TIMESTAMP).

### 4.2 Ruang Berita Online
* **`news_articles`**: `id` (UUID, PK), `author_id` (UUID, FK → `users.id`), `title` (VARCHAR), `slug` (VARCHAR, UNIQUE), `category` (VARCHAR), `thumbnail_url` (TEXT), `content` (TEXT), `status` (ENUM: `draft`, `published`), `views_count` (INT), `published_at` (TIMESTAMP).

### 4.3 Ruang Pelatihan (LMS)
* **`courses`**: `id` (UUID, PK), `instructor_id` (UUID, FK → `users.id`), `title` (VARCHAR), `slug` (VARCHAR, UNIQUE), `description` (TEXT), `level` (ENUM: `beginner`, `intermediate`, `advanced`), `thumbnail_url` (TEXT), `is_published` (BOOLEAN).
* **`course_modules`**: `id` (UUID, PK), `course_id` (UUID, FK → `courses.id`), `title` (VARCHAR), `order_index` (INT).
* **`lessons`**: `id` (UUID, PK), `module_id` (UUID, FK → `course_modules.id`), `title` (VARCHAR), `content_type` (ENUM: `video`, `pdf`, `article`, `live_link`), `media_url` (TEXT), `duration_minutes` (INT), `order_index` (INT).
* **`enrollments`**: `id` (UUID, PK), `user_id` (UUID, FK → `users.id`), `course_id` (UUID, FK → `courses.id`), `progress_percentage` (DECIMAL), `enrolled_at` (TIMESTAMP), `completed_at` (TIMESTAMP, nullable).
* **`certificates`**: `id` (UUID, PK), `user_id` (UUID, FK → `users.id`), `course_id` (UUID, FK → `courses.id`), `certificate_code` (VARCHAR, UNIQUE), `issued_at` (TIMESTAMP).

### 4.4 Ruang Ujian (CBT)
* **`exams`**: `id` (UUID, PK), `course_id` (UUID, FK → `courses.id`, nullable), `title` (VARCHAR), `duration_minutes` (INT), `passing_score` (INT), `is_randomized` (BOOLEAN), `start_time` (TIMESTAMP), `end_time` (TIMESTAMP).
* **`questions`**: `id` (UUID, PK), `exam_id` (UUID, FK → `exams.id`), `question_type` (ENUM: `multiple_choice`, `essay`, `true_false`), `question_text` (TEXT), `media_url` (TEXT, nullable), `options_json` (JSONB), `correct_answer` (TEXT), `weight_score` (INT).
* **`exam_sessions`**: `id` (UUID, PK), `exam_id` (UUID, FK → `exams.id`), `user_id` (UUID, FK → `users.id`), `started_at` (TIMESTAMP), `finished_at` (TIMESTAMP, nullable), `total_score` (DECIMAL), `status` (ENUM: `in_progress`, `submitted`, `graded`), `cheat_warnings_count` (INT).
* **`exam_answers`**: `id` (UUID, PK), `session_id` (UUID, FK → `exam_sessions.id`), `question_id` (UUID, FK → `questions.id`), `selected_answer` (TEXT), `is_correct` (BOOLEAN, nullable), `saved_at` (TIMESTAMP).

### 4.5 Ruang Karir (Profil Alumni)
* **`alumni_profiles`**: `id` (UUID, PK), `user_id` (UUID, FK → `users.id`, UNIQUE), `graduation_batch` (VARCHAR), `current_role` (VARCHAR), `company_name` (VARCHAR, nullable), `bio` (TEXT), `skills_json` (JSONB), `portfolio_url` (TEXT), `linkedin_url` (TEXT), `is_open_to_work` (BOOLEAN).

### 4.6 Ruang Motivasi
* **`motivations`**: `id` (UUID, PK), `type` (ENUM: `quote`, `success_story`), `title` (VARCHAR, nullable), `content` (TEXT), `author_name` (VARCHAR), `media_url` (TEXT, nullable), `is_featured` (BOOLEAN), `created_at` (TIMESTAMP).

---

## BAB 5: PANDUAN IDENTITAS VISUAL (*DESIGN SYSTEM*)

Mengacu pada logo resmi **GENMATIKA**, sistem antarmuka menerapkan palet warna sebagai berikut:

| Peran Warna | Nama & Kode Hex | Penerapan Utama |
| :--- | :--- | :--- |
| **Primary Brand** | Deep Navy (`#0A2463`) & Electric Blue (`#007BFF`) | Navigasi utama, *header*, judul, dan elemen struktural. |
| **Gradient Accent** | Cyan (`#00D4FF`) → Blue (`#0066FF`) → Purple (`#7B2CBF`) | *Hero banner*, sorotan fitur AI, dan elemen grafis dinamis. |
| **Call-to-Action (CTA)** | Vibrant Orange (`#FF8C00` / `#F77F00`) | Tombol aksi utama (*"Mulai Pelatihan"*, *"Kerjakan Ujian"*, *"Daftar"*). |
| **Surface / Background** | Pure White (`#FFFFFF`) & Cool Gray (`#F4F7FC`) | Latar belakang utama agar teks berita dan soal CBT nyaman dibaca. |

---

## BAB 6: STRATEGI KEAMANAN & SKALABILITAS

1. **Enkripsi & Autentikasi:** Seluruh lalu lintas data wajib menggunakan HTTPS/SSL (TLS 1.3). Token autentikasi (JWT *Access & Refresh Token*) disimpan dalam `HttpOnly Cookie` untuk mencegah serangan XSS.
2. **Proteksi Aplikasi:** Penerapan sanitasi input HTML pada artikel berita dan forum diskusi, *rate limiting* menggunakan Redis untuk mencegah serangan *brute-force* dan DDoS ringan, serta proteksi CSRF.
3. **Integritas Ujian CBT:** Jawaban peserta divalidasi waktunya di sisi server (*server-side timestamp validation*) sehingga manipulasi waktu di perangkat klien tidak dapat memperpanjang durasi ujian.

---

## BAB 7: PETA JALAN PENGEMBANGAN (*ROADMAP*)

| Fase | Estimasi Durasi | Target Luaran Utama |
| :--- | :--- | :--- |
| **Fase 1: MVP (Minimum Viable Product)** | 6–8 Minggu | Autentikasi & RBAC, Ruang Berita Online, Ruang Motivasi, Ruang Pelatihan dasar, dan Ruang Ujian CBT standar. |
| **Fase 2: Pengembangan Lanjutan** | 4–6 Minggu | Ruang Karir (Direktori Alumni & Portofolio), *Anti-Cheat Engine* lanjutan, E-Sertifikat ber-QR Code, dan optimasi Redis. |
| **Fase 3: Ekspansi AI & Mobile** | Berkelanjutan | Integrasi asisten belajar AI (*GEN-Bot*) dan pengembangan aplikasi mobile (React Native / Flutter). |

---
*Akhir Dokumen – GENMATIKA Software Architecture Blueprint v1.0*