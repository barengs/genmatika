# MASTER BLUEPRINT ARSITEKTUR & SPESIFIKASI SISTEM
## PLATFORM DIGITAL "GENMATIKA" (Versi 2.1 — Konsolidasi Resmi)

**Generasi Terampil AI & TIK**  
*"Cakap Digital, Cerdas Ber-AI, Kreatif, dan Berdaya Saing"*

---

### INFORMASI & KONTROL DOKUMEN

| Atribut | Keterangan |
| :--- | :--- |
| **Judul Dokumen** | Master Technical & Functional Blueprint — Platform GENMATIKA |
| **Kode Dokumen** | `DOC-BP-GENMATIKA-002` |
| **Versi** | **2.1 (Single Source of Truth — Siap Implementasi)** |
| **Tanggal** | 18 Desember 2026 |
| **Status** | Final Konsolidasi (Menggantikan Blueprint v1.0 `.docx` dan `.md`) |
| **Catatan Revisi 2.1** | Standardisasi frontend: **Redux Toolkit (RTK + RTK Query)** untuk *state management*, **TanStack Table** untuk *data table*, **TanStack Charts** untuk visualisasi, serta **referensi UI/UX AdminLTE & Velzon** (dashboard dan landing page). |
| **Platform** | Responsive Web Application (Single-Tenant, Multi-Sekolah) |
| **Tech Stack Inti** | **Next.js (TypeScript)** + **Rust (Loco.rs / Axum + SeaORM)** + **PostgreSQL (`pgvector`)** + **Redis** |
| **Target Pembaca** | Stakeholder, Product Owner, Project Manager, UI/UX Designer, Frontend/Backend/AI Engineer, QA, DevOps |

### RINGKASAN KEPUTUSAN ARSITEKTUR (V2.1)

Dokumen ini mengonsolidasikan seluruh rancangan sebelumnya ke dalam satu acuan tunggal berdasarkan lima keputusan strategis utama:
1. **Modul *Career* Terpadu (*Dual-Track*):** Menggabungkan **Career Assessment & Pemetaan Potensi** (untuk pelajar aktif) dan **Alumni Showcase, Talent Pool & Job Board** (untuk lulusan & mitra industri) dalam satu siklus perjalanan talenta yang patuh terhadap UU PDP dan perlindungan anak.
2. **Backend Berbasis Rust (*Loco.rs*):** Menggunakan **Loco.rs** (dibangun di atas **Axum + Tokio + SeaORM**), framework Rust *batteries-included* dengan ergonomi bergaya Laravel/Rails namun memberikan performa ekstrem, konsumsi memori minimal, *memory safety*, dan dukungan *WebSocket native* untuk ujian CBT *high-concurrency*.
3. **Multi-Sekolah dalam Arsitektur Single-Tenant:** Satu aplikasi, satu skema database, dan satu domain utama yang mendukung banyak sekolah mitra (`schools` & `classes`) sekaligus peserta umum/alumni, dengan isolasi akses data ketat berbasis *scope policy*.
4. **Identitas Visual & Strategi Media Efisien:** Penamaan dan palet warna mengikuti penuh logo resmi (**Generasi Terampil AI & TIK**). Konten video pembelajaran dan inspirasi **hanya menayangkan video yang sudah terpublikasi** di platform eksternal (seperti YouTube) melalui *embed player* terintegrasi—tanpa membangun *pipeline* *transcoding* HLS mandiri.
5. **Frontend Terstandar & Skalabel:** *State management* terpusat dengan **Redux Toolkit (RTK + RTK Query)**, tabel data headless dengan **TanStack Table**, visualisasi analitik dengan **TanStack Charts**, serta pola UI/UX dashboard dan landing page yang mengacu pada **AdminLTE & Velzon**—tetap dibalut identitas visual GENMATIKA.

---

### DAFTAR ISI
1. [BAB I — Pendahuluan, Visi & Prinsip Arsitektur](#bab-i--pendahuluan-visi--prinsip-arsitektur)
2. [BAB II — Arsitektur Sistem & Strategi Single-Tenant Multi-Sekolah](#bab-ii--arsitektur-sistem--strategi-single-tenant-multi-sekolah)
3. [BAB III — Pengguna, Hak Akses (RBAC) & Tata Kelola Sekolah](#bab-iii--pengguna-hak-akses-rbac--tata-kelola-sekolah)
4. [BAB IV — Spesifikasi Fungsional Lima Modul Utama](#bab-iv--spesifikasi-fungsional-lima-modul-utama)
5. [BAB V — Rancangan Database Terpadu (ERD PostgreSQL)](#bab-v--rancangan-database-terpadu-erd-postgresql)
6. [BAB VI — Rancangan Frontend & Panduan Identitas Visual (Design System)](#bab-vi--rancangan-frontend--panduan-identitas-visual-design-system)
7. [BAB VII — Rancangan Backend Rust (Loco.rs) & Standar API](#bab-vii--rancangan-backend-rust-locors--standar-api)
8. [BAB VIII — Arsitektur CBT High-Concurrency & Anti-Cheat Engine](#bab-viii--arsitektur-cbt-high-concurrency--anti-cheat-engine)
9. [BAB IX — Integrasi Artificial Intelligence (GENMATIKA AI Gateway)](#bab-ix--integrasi-artificial-intelligence-genmatika-ai-gateway)
10. [BAB X — Keamanan, Privasi Data (UU PDP) & Perlindungan Anak](#bab-x--keamanan-privasi-data-uu-pdp--perlindungan-anak)
11. [BAB XI — Dashboard, Analitik & Kebutuhan Nonfungsional](#bab-xi--dashboard-analitik--kebutuhan-nonfungsional)
12. [BAB XII — Peta Jalan Pengembangan (Roadmap) & Tim](#bab-xii--peta-jalan-pengembangan-roadmap--tim)

---

## BAB I — PENDAHULUAN, VISI & PRINSIP ARSITEKTUR

### 1.1 Latar Belakang & Visi
**GENMATIKA (*Generasi Terampil AI & TIK*)** adalah *Integrated Digital Learning & Talent Development Platform* yang dirancang untuk mencetak generasi muda yang cakap digital, cerdas ber-AI, kreatif, dan berdaya saing. Platform ini bukan sekadar *Learning Management System* (LMS), melainkan ekosistem terpadu yang menghubungkan seluruh siklus pengembangan SDM digital:
- **Informasi & Literasi** (*News*),
- **Pembelajaran Berbasis Proyek** (*Learning*),
- **Evaluasi & Sertifikasi Kompetensi** (*Exam / CBT*),
- **Pemetaan Potensi hingga Penyaluran Karier** (*Career Assessment → Alumni Talent Pool*), serta
- **Pengembangan Karakter & Motivasi** (*Inspire*).

### 1.2 Sasaran Pengguna
1. **Siswa SMA/SMK/MA & Pelajar** yang terdaftar melalui sekolah mitra maupun secara mandiri.
2. **Alumni / Lulusan GENMATIKA** yang membangun portofolio digital dan mencari peluang karier.
3. **Guru / Instruktur / Mentor** yang mengelola pembelajaran, tugas, rubrik, dan pendampingan.
4. **Admin Sekolah Mitra** yang memantau perkembangan siswa dan kelas di institusinya.
5. **Konselor / Career Advisor** yang meninjau asesmen potensi dan membimbing rencana studi/karier.
6. **Mitra Industri / Recruiter** yang menelusuri direktori alumni (*opt-in*) dan mempublikasikan lowongan/magang.
7. **Pengelola & Administrator GENMATIKA** (Super Admin, Admin, Editor, Course/Exam Manager).

### 1.3 Prinsip Desain Arsitektur
1. **Modular Monolith (Ready to Scale):** Seluruh domain bisnis berjalan dalam satu *binary* Rust yang terisolasi rapi per modul, mudah dideploy, namun memiliki batas domain jelas jika suatu saat layanan tertentu (misal *AI Worker*) perlu dipisah.
2. **Performance & Concurrency by Default:** Memanfaatkan *async runtime* Rust (Tokio + Axum) agar sanggup menangani lonjakan trafik serentak (*traffic spike*) saat ujian CBT serentak antar sekolah tanpa membengkakkan biaya infrastruktur.
3. **Single-Tenant, Multi-School Isolation:** Satu sistem terpusat dengan pemisahan hak akses logis (*row-level scoping*) per sekolah dan kelas.
4. **Asset-Light Media Delivery:** Konten video memanfaatkan platform video terpublikasi (YouTube) untuk efisiensi biaya, kecepatan *streaming* adaptif global, dan kesederhanaan operasional.
5. **Privacy & Security by Design:** Kepatuhan sejak awal terhadap UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP) dan perlindungan data anak.
6. **AI-Assisted, Human-Supervised:** AI berperan sebagai akselerator belajar, koreksi rubrik awal, dan interpretasi—bukan penentu keputusan final.

---

## BAB II — ARSITEKTUR SISTEM & STRATEGI SINGLE-TENANT MULTI-SEKOLAH

### 2.1 Diagram Arsitektur Umum

```mermaid
flowchart TD
    subgraph Clients["Lapisan Klien (Next.js App Router + TypeScript — Redux Toolkit + TanStack Table/Charts)"]
        Pub["Public Web (SSR/SEO: News, Katalog, Alumni Opt-In)"]
        Learner["User Learning, Career & CBT Dashboard"]
        OrgPanel["School Admin, Mentor & Advisor Panel"]
        SysAdmin["Super Admin & Recruiter Panel"]
    end

    subgraph Edge["Edge & Transport Layer (TLS 1.3)"]
        Proxy["Reverse Proxy / Cloudflare / Rate Limiter"]
    end

    subgraph Backend["Backend Modular Monolith — Rust (Loco.rs / Axum + Tokio)"]
        API["REST API (/api/v1/*) + OpenAPI (utoipa)"]
        WS["Native Axum WebSocket (/ws/exam, /ws/notif)"]
        Auth["Auth, OAuth, RBAC & School-Scope Guard"]
        subgraph Modules["Domain Services"]
            M1["GM-NEWS"]
            M2["GM-LEARN"]
            M3["GM-EXAM (CBT)"]
            M4["GM-CAREER (Assessment + Talent Pool)"]
            M5["GM-INSPIRE"]
            M6["Organization (Multi-School)"]
        end
        Workers["Loco Background Workers & Scheduler"]
        AIGW["AI Service Gateway (PII Filter + Quota + RAG)"]
    end

    subgraph Data["Data, Media & Layanan Eksternal"]
        PG["PostgreSQL 16 + pgvector"]
        Redis["Redis (Cache, Rate Limit, CBT State, Queue)"]
        R2["S3 / Cloudflare R2 (PDF, Avatar, Sertifikat, Tugas)"]
        YT["External Published Video (YouTube Embed / API)"]
        LLM["LLM Provider (Gemini API / Multi-Provider)"]
        Obs["Observability (Sentry + OpenTelemetry + Grafana)"]
    end

    Clients --> Proxy
    Proxy --> API
    Proxy --> WS
    API --> Auth
    WS --> Auth
    Auth --> Modules
    Modules --> PG
    Modules --> Redis
    Modules --> R2
    Modules --> Workers
    Workers --> Redis
    Workers --> PG
    M2 -.-> YT
    M5 -.-> YT
    Learner -.-> YT
    Modules --> AIGW
    AIGW --> PG
    AIGW --> Redis
    AIGW --> LLM
    Backend -.-> Obs
```

### 2.2 Strategi Multi-Sekolah dalam Arsitektur Single-Tenant

Platform **tidak** menggunakan *multi-tenancy* berbasis pemisahan database atau subdomain per sekolah. Seluruh sekolah beroperasi dalam **satu aplikasi dan satu database PostgreSQL (*shared database, shared schema*)** dengan aturan arsitektur sebagai berikut:

| Aspek | Desain Implementasi |
| :--- | :--- |
| **Domain & Deployment** | Satu domain utama (misal `genmatika.id`) dan satu *cluster* backend Rust. |
| **Model Afiliasi Pengguna** | Tabel `users` dapat terhubung ke sekolah melalui keanggotaan di `school_members` / `class_members`. Peserta umum atau alumni tidak wajib memiliki `school_id` (`nullable`). |
| **Isolasi Data (Anti-IDOR)** | Setiap *endpoint* panel sekolah/mentor wajib melewati **Axum Extractor (`SchoolScope`)** yang memverifikasi keanggotaan pengguna pada `school_id` atau `class_id` target dan secara otomatis menyisipkan filter `WHERE school_id = $user_school_id` pada *query* SeaORM. |
| **Konten Bersama vs Khusus Sekolah** | Course, News, Bank Soal, dan Instrumen Karier bersifat **global (milik GENMATIKA)** secara default, namun `courses` dan `exams` memiliki kolom opsional `school_id` (nullable) apabila suatu saat sebuah sekolah ingin menyelenggarakan ujian atau kelas privat khusus siswanya. |
| **Keuntungan Utama** | Operasional sangat ringan, migrasi skema cukup sekali, siswa tetap membawa riwayat belajar & sertifikatnya saat lulus menjadi alumni tanpa kehilangan akun (*portable identity*). |

### 2.3 Ringkasan Kebutuhan Teknologi (*Tech Stack*)

| Lapisan Sistem | Teknologi Terpilih | Alasan Pemilihan |
| :--- | :--- | :--- |
| **Frontend** | **Next.js (App Router) + React + TypeScript** | Mendukung SSR/SSG untuk SEO News & Alumni Showcase serta interaktivitas tinggi untuk LMS & CBT; seluruh *state* klien dikelola **Redux Toolkit** dan UI mengacu pada pola AdminLTE/Velzon. |
| **UI & Styling** | **Tailwind CSS + shadcn/ui + Lucide Icons** | Primitif komponen aksesibel dan ringan; tema dikustomisasi penuh dengan token warna GENMATIKA. |
| **Referensi Pola UI/UX** | **AdminLTE & Velzon** | Acuan *layout* dashboard (sidebar–topbar–content) dan landing page (hero, fitur, showcase, CTA, footer); hanya pola & hierarki visual yang diadopsi, bukan tema/asetnya. |
| **State Management** | **Redux Toolkit (RTK + RTK Query)** | *Single source of truth* untuk state global (sesi, UI, buffer CBT) sekaligus *caching* & invalidasi data server via RTK Query. |
| **Data Table** | **TanStack Table v8 (Headless)** | Tabel admin dengan *sorting*, *filtering*, *pagination server-side*, *column visibility*, dan *row selection* tanpa mengunci markup visual. |
| **Visualisasi Data** | **TanStack Charts** | Grafik analitik deklaratif (bar/line/area/donut/radar) untuk dashboard dan hasil asesmen karier. |
| **Form & Validasi** | **React Hook Form + Zod** | Validasi skema ketat di klien, pengalaman form cepat, dan tipe yang konsisten dengan OpenAPI. |
| **Backend Framework** | **Rust — Loco.rs (Axum + Tokio + SeaORM)** | *Batteries-included* mirip Laravel (CLI generator, migrasi, worker, mailer, storage) dengan performa *native* Rust dan *memory safety*. |
| **Komunikasi Real-time** | **Axum Native WebSocket (`axum::extract::ws`)** | Sinkronisasi *timer* CBT server-side, *heartbeat* anti-cheat, dan notifikasi langsung tanpa server WebSocket terpisah. |
| **Database Utama** | **PostgreSQL 16+ (+ ekstensi `pgvector`)** | Integritas relasional ACID untuk ujian/sertifikasi sekaligus *vector search* untuk RAG AI. |
| **Cache, Queue & Pub/Sub** | **Redis** | Penyimpanan sesi CBT aktif, *rate limiting*, *quota* AI, dan *broker* background job Loco. |
| **Object Storage** | **Cloudflare R2 / AWS S3 + CDN** | Penyimpanan dokumen PDF, gambar artikel, tugas proyek, dan e-sertifikat dengan *presigned URL*. |
| **Video Pembelajaran** | **External Published Video (YouTube IFrame Player API)** | Tanpa biaya *transcoding*/bandwidth video; cukup menautkan video yang sudah terpublikasi. |
| **Integrasi AI** | **Gemini API (via Backend AI Gateway — LLM-agnostic)** | Mendukung asisten belajar GEN-Bot, interpretasi karier, dan asisten rubrik esai dengan kontrol biaya. |
| **Dokumentasi API** | **OpenAPI 3.1 / Swagger (`utoipa`)** | Spesifikasi API otomatis dan selalu sinkron dengan *struct* Rust. |
| **Infrastruktur & CI/CD** | **Docker (Multi-stage + `cargo-chef`) & GitHub Actions** | *Container image* backend super kecil (~30–50 MB) dan *deployment* konsisten. |
| **Observability** | **Rust `tracing` + Sentry + Prometheus/Grafana** | Pelacakan *error*, metrik latensi per endpoint, dan pemantauan beban saat ujian CBT massal. |

---

## BAB III — PENGGUNA, HAK AKSES (RBAC) & TATA KELOLA SEKOLAH

### 3.1 Struktur Role Pengguna (Multi-Role RBAC)
Satu akun (`users`) dapat memiliki lebih dari satu peran melalui tabel `user_roles` (misalnya seorang `alumni` yang juga menjadi `mentor`), dengan pengecekan izin granular berbasis `permissions` dan cakupan organisasi (`school_id` / `class_id`).

| No | Kode Role | Nama Role | Cakupan Akses Utama |
| :-: | :--- | :--- | :--- |
| 1 | `super_admin` | Super Admin | Kontrol penuh sistem, konfigurasi global, role/permission, audit log, dan tata kelola AI. |
| 2 | `admin` | Admin Operasional | Manajemen pengguna, persetujuan sekolah mitra, moderasi konten, laporan lintas sekolah. |
| 3 | `content_editor` | Content Editor | Membuat, menyunting, dan menjadwalkan berita (`GM-NEWS`) serta konten inspirasi (`GM-INSPIRE`). |
| 4 | `course_manager` | Course Manager | Manajemen katalog course, learning path, modul, lesson, tugas, rubrik, dan penerbitan sertifikat. |
| 5 | `exam_manager` | Exam Manager | Manajemen Bank Soal terpusat, paket ujian CBT, jadwal, *passing grade*, dan analitik ujian. |
| 6 | `career_advisor` | Career Advisor | Pengelolaan instrumen asesmen karier, peninjauan hasil asesmen siswa, dan catatan konsultasi. |
| 7 | `school_admin` | School Admin | Mengelola profil sekolah sendiri, kelas, import/verifikasi siswa & guru sekolah, serta laporan sekolah *(terisolasi per `school_id`)*. |
| 8 | `mentor` | Guru / Instruktur / Mentor | Memantau siswa di kelas binaan, menilai tugas/esai berbasis rubrik, menjawab forum Q&A, dan memberi catatan pendampingan. |
| 9 | `student` | Siswa / Peserta | Mengikuti course, mengerjakan kuis/tugas/ujian CBT, mengikuti asesmen karier, tantangan motivasi, dan mengunduh sertifikat. |
| 10 | `alumni` | Alumni | Seluruh akses dasar peserta + mengelola profil alumni, portofolio proyek, dan (*jika opt-in*) tampil di Direktori Alumni serta melamar lowongan/magang. |
| 11 | `recruiter` | Mitra Industri / Recruiter | Mengakses direktori alumni yang bersifat publik (*opt-in*), memfilter talenta berdasarkan keahlian/sertifikat, dan mempublikasikan lowongan/magang. |

### 3.2 Operasional Manajemen Sekolah (Single-Tenant)
- **Registrasi Sekolah:** Admin GENMATIKA mendaftarkan sekolah mitra (dengan NPSN, provinsi, kota) dan menetapkan minimal satu `school_admin`.
- **Onboarding Massal:** `school_admin` dapat mengimpor data siswa dan guru menggunakan template **CSV/XLSX** (diproses secara *asynchronous* oleh Loco Background Worker) serta mengelompokkan siswa ke dalam kelas (`classes`) berdasarkan tingkat dan tahun ajaran.
- **Kode Gabung Kelas (*Class Join Code*):** Guru/Admin Sekolah dapat membagikan kode unik kelas agar siswa yang mendaftar mandiri dapat langsung terhubung ke kelasnya.

---

## BAB IV — SPESIFIKASI FUNGSIONAL LIMA MODUL UTAMA

### 4.1 GENMATIKA NEWS (`GM-NEWS`) — *Tech & AI News Hub*
- **Portal Artikel & Kurasi:** Berita perkembangan AI, TIK, beasiswa, prestasi generasi muda, dan agenda kegiatan GENMATIKA.
- **Taksonomi Lengkap:** Kategori utama, multi-tag (`tags`), pencarian teks penuh (*PostgreSQL Full-Text Search*), dan artikel populer/unggulan.
- **Rich Editor (Markdown/WYSIWYG):** Mendukung gambar, *syntax highlighting* blok kode, dan *embed* video YouTube.
- **Agenda Kegiatan & Dokumentasi:** Kalender *event*/webinar/bootcamp dengan tautan pendaftaran.
- **Interaksi Pembaca:** *Like*, *bookmark*, komentar termoderasi, dan tombol bagikan media sosial.
- **SEO Optimal:** *Slug* unik, *meta tags* OpenGraph dinamis, *canonical URL*, dan `sitemap.xml` otomatis via Next.js.

### 4.2 GENMATIKA LEARNING (`GM-LEARN`) — *Competency-Based LMS*
- **Katalog Course & Learning Path:** Jalur belajar terstruktur (Pemula → Menengah → Mahir) mencakup topik *AI Literacy*, *Digital Literacy*, *Generative AI*, *Prompt Engineering*, *Coding & Programming*, *Creative Digital*, *Data Literacy*, *IoT & Robotics*, dan *Digital Entrepreneurship*.
- **Struktur Kurikulum:** `Learning Path` → `Course` (tujuan belajar, capaian kompetensi, *passing score*) → `Module` → `Lesson` + `Quiz` + `Assignment/Final Project`.
- **Strategi Multi-Format Media (Ringan & Terpublish):**
  - **Video:** Hanya menampilkan video yang sudah terpublikasi (khususnya **YouTube** melalui *URL/Video ID* resmi). Frontend menggunakan *YouTube IFrame Player API* dalam *custom wrapper* untuk menampilkan progres tontonan, *chapter/timestamp*, dan *auto-complete* otomatis.
  - **Dokumen & Teks:** Modul PDF/slide (disimpan di R2/S3 dengan *presigned URL*) serta artikel interaktif dengan blok kode.
  - **Live Class:** Tautan jadwal sesi langsung (Zoom / Google Meet / YouTube Live).
- **Pelacakan Progres Granular:** Pencatatan status per-lesson (`lesson_progress`: `not_started`, `in_progress`, `completed`, `watched_seconds`) yang secara otomatis menghitung `progress_percentage` di `enrollments`.
- **Tugas, Proyek & Rubrik Penilaian:** Pengumpulan tugas (tautan repositori/karya atau file ringan), penilaian mentor menggunakan rubrik berbobot (`rubrics` & `rubric_criteria`), serta umpan balik terstruktur.
- **Forum Diskusi & Q&A per Course/Lesson:** Ruang tanya jawab terarah antara peserta dan mentor.
- **E-Sertifikat Otomatis:** Diterbitkan secara transaksional saat syarat kelulusan terpenuhi, menghasilkan file PDF di R2/S3 dan **QR Code** yang mengarah ke halaman verifikasi publik (`/verify/{verification_code}`).

### 4.3 GENMATIKA EXAM (`GM-EXAM`) — *Computer Based Test (CBT)*
- **Bank Soal Independen & Terpusat:** Soal tidak terikat pada satu ujian/kuis saja; dikelompokkan menurut bidang/topik, kompetensi, dan tingkat kesulitan (`easy`, `medium`, `hard`) agar dapat dipakai ulang pada kuis maupun paket ujian berbeda.
- **6 Jenis Soal Didukung:**
  1. Pilihan Ganda (*Multiple Choice*)
  2. Pilihan Ganda Kompleks (*Multiple Select*)
  3. Benar / Salah (*True/False*)
  4. Isian Singkat (*Short Answer*)
  5. Menjodohkan (*Matching*)
  6. Esai / Studi Kasus (*Essay* — penilaian rubrik oleh mentor, dibantu draf oleh AI)
- **Manajemen Paket Ujian:** Pengaturan jadwal buka-tutup, durasi, batas percobaan, pengacakan urutan soal & opsi, serta opsi pembatasan cakupan sekolah/kelas (`school_id`/`class_id` opsional).
- **Pengalaman Ujian Andal & Anti-Cheat:** Sinkronisasi *timer* dari server via WebSocket, *auto-save* berkala + *offline buffer* lokal, mode layar penuh wajib, dan pencatatan pelanggaran (detail teknis pada **BAB VIII**).
- **Analitik Hasil & Remedial:** Skor otomatis untuk soal objektif, pemetaan penguasaan per kompetensi, dan rekomendasi materi remedial.

### 4.4 GENMATIKA CAREER (`GM-CAREER`) — *Dual-Track Talent Journey*

Modul ini terdiri atas **dua sub-modul terhubung** yang melayani fase berbeda dari pengguna:

#### A. Sub-Modul 1: Career Assessment & Pemetaan Potensi *(Privat — Untuk Siswa/Peserta)*
- **Dimensi Asesmen Tervalidasi:**
  - Minat karier (misal kerangka RIASEC atau instrumen tervalidasi lainnya),
  - Tes kemampuan / literasi digital & AI,
  - Preferensi belajar (*non-labeling*),
  - Aspirasi pendidikan dan profesi.
- **Versi Instrumen & Pemisahan Data:** Jawaban mentah (`assessment_responses`) dipisah dari hasil interpretasi (`career_results`), lengkap dengan versi instrumen (`instrument_version`).
- **Output & Pendampingan:** Profil radar/skor dimensi, penjelasan ramah siswa, alternatif bidang studi/profesi, *career roadmap*, rekomendasi *course* GENMATIKA yang relevan, serta opsi tinjauan/konsultasi dengan **Career Advisor**.
- **Disclaimer Wajib:** Hasil asesmen bersifat indikatif sebagai bahan refleksi dan konsultasi—bukan keputusan mutlak penentuan jurusan atau profesi.

#### B. Sub-Modul 2: Alumni Showcase, Talent Pool & Job Board *(Opt-In — Untuk Alumni & Recruiter)*
- **Direktori Profil Alumni:** Menampilkan foto, angkatan kelulusan, keahlian, daftar **E-Sertifikat GENMATIKA terverifikasi**, status ketersediaan kerja (*Open to Work / Internship*), dan jejak studi/karier.
- **Portofolio Digital:** Katalog proyek nyata peserta/alumni (tautan GitHub, demo aplikasi, desain, produk AI, atau video demo YouTube).
- **Filter Pencarian Talenta (*Talent Search*):** Mitra industri (`recruiter`) dapat menyaring alumni berdasarkan keahlian, sertifikat, domisili, dan ketersediaan.
- **Papan Lowongan Kerja & Magang (*Job Board*):** Publikasi peluang magang/kerja dari mitra industri terverifikasi, lengkap dengan fitur lamar langsung (*apply*) menggunakan profil & portofolio GENMATIKA.
- **Gerbang Privasi Ketat (*Opt-In Gate*):** Profil hanya muncul di direktori publik/recruiter apabila pengguna berstatus `alumni` (atau berusia ≥ 18 tahun) **dan** secara eksplisit menyetujui publikasi (`user_consents` + `alumni_profiles.is_public_profile = true`).

### 4.5 GENMATIKA INSPIRE (`GM-INSPIRE`) — *Inspiration & Gamification Hub*
- **Daily Quote Carousel:** Kutipan motivasi harian dengan kartu grafis yang dapat diunduh dan dibagikan.
- **Kisah Sukses (*Success Stories*):** Artikel dan video inspiratif (embed YouTube terpublish) dari alumni maupun praktisi TIK/AI.
- **Tantangan Mingguan & Refleksi Diri:** Misi belajar/kreativitas mingguan dengan jurnal refleksi singkat.
- **Gamifikasi Sehat:** Poin aktivitas (`user_points`), lencana pencapaian (*badges/achievements*), dan *streak* belajar (tanpa *leaderboard* agresif yang membebani siswa).
- **Moderasi & Pelaporan:** Mekanisme pelaporan konten tidak pantas (`content_reports`) dengan antrean tinjauan admin.

---

## BAB V — RANCANGAN DATABASE TERPADU (ERD POSTGRESQL)

### 5.1 Prinsip Desain Basis Data
- **Primary Key:** `UUID` (disarankan **UUIDv7** yang di-generate oleh Rust agar *time-ordered* dan optimal pada indeks B-Tree PostgreSQL).
- **Timestamp:** Semua tabel menyimpan `created_at` dan `updated_at` dalam **UTC** (`TIMESTAMPTZ`). Gunakan `deleted_at` (*soft delete*) pada entitas kritis (user, school, course, exam, article).
- **Integritas Transaksional:** Proses kritis (submit ujian, perhitungan skor, penerbitan sertifikat, import siswa) wajib berjalan dalam transaksi database (`DatabaseTransaction` SeaORM).
- **Keamanan Kunci Jawaban:** Kolom jawaban benar (`correct_answer`, `is_correct`) **tidak pernah** dimasukkan ke DTO/Response JSON untuk role `student` selama sesi ujian berlangsung.
- **Vector Extension:** Aktifkan `CREATE EXTENSION IF NOT EXISTS vector;` (`pgvector`) untuk fitur RAG pada *AI Learning Assistant*.

### 5.2 Peta Domain & Tabel Inti

#### A. Identity, OAuth, RBAC & Consent (UU PDP)
| Tabel | Kolom Utama | Catatan |
| :--- | :--- | :--- |
| `users` | `id` UUID PK, `full_name`, `email` UNIQUE, `password_hash` *(nullable untuk OAuth)*, `phone`, `birth_date`, `avatar_url`, `status` ENUM(`active`,`inactive`,`suspended`), `email_verified_at`, `created_at`, `updated_at`, `deleted_at` | Akun inti lintas seluruh modul. |
| `user_identities` | `id` UUID PK, `user_id` FK, `provider` ENUM(`google`), `provider_user_id`, `created_at` | Mendukung Google OAuth / SSO. UNIQUE(`provider`, `provider_user_id`). |
| `roles` | `id` UUID PK, `code` UNIQUE, `name`, `description` | 11 role sistem. |
| `permissions` | `id` UUID PK, `code` UNIQUE, `module`, `description` | Hak akses granular (misal `exam:grade`, `school:manage_students`). |
| `user_roles` | `user_id` FK, `role_id` FK, `assigned_at` | PK komposit (`user_id`, `role_id`). |
| `role_permissions` | `role_id` FK, `permission_id` FK | PK komposit (`role_id`, `permission_id`). |
| `user_consents` | `id` UUID PK, `user_id` FK, `consent_type` ENUM(`privacy_policy`,`parental_consent`,`alumni_public_showcase`,`ai_processing`), `policy_version`, `is_granted`, `guardian_name` *(nullable)*, `guardian_contact` *(nullable)*, `granted_at`, `revoked_at`, `ip_address` | Bukti persetujuan legal UU PDP & wali anak. |

#### B. Organization (Multi-Sekolah Single-Tenant)
| Tabel | Kolom Utama | Catatan |
| :--- | :--- | :--- |
| `schools` | `id` UUID PK, `name`, `npsn` UNIQUE, `level` ENUM(`sma`,`smk`,`ma`,`other`), `address`, `province`, `city`, `email`, `phone`, `status`, `created_at`, `updated_at` | Unit sekolah mitra. |
| `school_members` | `id` UUID PK, `school_id` FK, `user_id` FK, `member_role` ENUM(`school_admin`,`mentor`,`student`), `nisn_or_nip` *(nullable)*, `status`, `joined_at` | Menentukan cakupan *SchoolScope*. UNIQUE(`school_id`, `user_id`). |
| `classes` | `id` UUID PK, `school_id` FK, `name`, `grade_level`, `academic_year`, `join_code` UNIQUE, `is_active` | Kelas di dalam sekolah. |
| `class_members` | `id` UUID PK, `class_id` FK, `student_id` FK→`users`, `status`, `joined_at` | UNIQUE(`class_id`, `student_id`). |
| `mentor_assignments` | `id` UUID PK, `mentor_id` FK→`users`, `class_id` FK, `assigned_at` | Penugasan guru/mentor ke kelas. |
| `mentoring_notes` | `id` UUID PK, `mentor_id` FK→`users`, `student_id` FK→`users`, `class_id` FK *(nullable)*, `note`, `follow_up_action`, `created_at` | Catatan pendampingan mentor. |

#### C. News (`GM-NEWS`)
| Tabel | Kolom Utama | Catatan |
| :--- | :--- | :--- |
| `news_categories` | `id` UUID PK, `name`, `slug` UNIQUE, `description` | Kategori berita. |
| `tags` | `id` UUID PK, `name`, `slug` UNIQUE | Tag lintas artikel. |
| `articles` | `id` UUID PK, `category_id` FK, `author_id` FK→`users`, `title`, `slug` UNIQUE, `excerpt`, `content`, `thumbnail_url`, `video_embed_url` *(nullable)*, `status` ENUM(`draft`,`review`,`scheduled`,`published`), `views_count`, `published_at`, `created_at`, `updated_at` | Artikel berita & SEO. |
| `article_tags` | `article_id` FK, `tag_id` FK | PK komposit. |
| `article_interactions` | `id` UUID PK, `article_id` FK, `user_id` FK, `interaction_type` ENUM(`like`,`bookmark`), `created_at` | UNIQUE(`article_id`, `user_id`, `interaction_type`). |
| `article_comments` | `id` UUID PK, `article_id` FK, `user_id` FK, `parent_id` FK *(nullable)*, `body`, `status` ENUM(`visible`,`hidden`,`flagged`), `created_at` | Komentar termoderasi. |
| `events` | `id` UUID PK, `title`, `slug` UNIQUE, `description`, `banner_url`, `event_type` ENUM(`webinar`,`workshop`,`competition`,`bootcamp`), `start_at`, `end_at`, `registration_url`, `status` | Agenda kegiatan GENMATIKA. |

#### D. Learning (`GM-LEARN`)
| Tabel | Kolom Utama | Catatan |
| :--- | :--- | :--- |
| `course_categories` | `id` UUID PK, `name`, `slug` UNIQUE, `description` | 9+ kategori utama GENMATIKA. |
| `learning_paths` | `id` UUID PK, `title`, `slug` UNIQUE, `description`, `thumbnail_url`, `is_published` | Jalur belajar terstruktur. |
| `learning_path_courses` | `learning_path_id` FK, `course_id` FK, `order_index` | Urutan course pada path. |
| `courses` | `id` UUID PK, `category_id` FK, `school_id` FK *(nullable: NULL=publik)*, `created_by` FK→`users`, `title`, `slug` UNIQUE, `description`, `learning_objectives` JSONB, `level` ENUM(`beginner`,`intermediate`,`advanced`), `thumbnail_url`, `duration_hours`, `passing_score`, `status` ENUM(`draft`,`published`,`archived`), `created_at`, `updated_at` | Katalog kelas. |
| `course_modules` | `id` UUID PK, `course_id` FK, `title`, `description`, `order_index` | Bab/modul dalam course. |
| `lessons` | `id` UUID PK, `module_id` FK, `title`, `lesson_type` ENUM(`youtube_video`,`pdf`,`article`,`live_link`), `content_markdown` *(nullable)*, `video_provider` ENUM(`youtube`,`vimeo`) *(nullable)*, `video_external_id` *(nullable)*, `video_url` *(nullable)*, `file_id` FK→`files` *(nullable)*, `live_meeting_url` *(nullable)*, `duration_minutes`, `order_index`, `is_preview` | **Video hanya menyimpan referensi eksternal terpublikasi (YouTube ID/URL).** |
| `enrollments` | `id` UUID PK, `user_id` FK, `course_id` FK, `progress_percentage` NUMERIC(5,2), `status` ENUM(`active`,`completed`,`dropped`), `enrolled_at`, `completed_at` | UNIQUE(`user_id`, `course_id`). |
| `lesson_progress` | `id` UUID PK, `enrollment_id` FK, `lesson_id` FK, `status` ENUM(`not_started`,`in_progress`,`completed`), `watched_seconds` INT, `completed_at`, `updated_at` | UNIQUE(`enrollment_id`, `lesson_id`). |
| `course_discussions` | `id` UUID PK, `course_id` FK, `lesson_id` FK *(nullable)*, `user_id` FK, `parent_id` FK *(nullable)*, `body`, `is_resolved` BOOLEAN, `created_at` | Forum Q&A peserta–mentor. |
| `rubrics` | `id` UUID PK, `name`, `description`, `version` INT, `created_by` FK→`users` | Versi rubrik penilaian. |
| `rubric_criteria` | `id` UUID PK, `rubric_id` FK, `criterion_name`, `weight` NUMERIC(5,2), `scoring_levels` JSONB, `order_index` | Kriteria & skala skor. |
| `assignments` | `id` UUID PK, `course_id` FK, `module_id` FK *(nullable)*, `rubric_id` FK *(nullable)*, `title`, `description`, `deadline_at`, `max_score` | Tugas & proyek akhir. |
| `submissions` | `id` UUID PK, `assignment_id` FK, `user_id` FK, `submission_text`, `repo_or_demo_url`, `file_id` FK→`files` *(nullable)*, `score` NUMERIC(5,2), `feedback`, `graded_by` FK→`users` *(nullable)*, `status` ENUM(`submitted`,`ai_drafted`,`graded`,`revision_needed`), `submitted_at`, `graded_at` | Pengumpulan karya. |
| `rubric_scores` | `id` UUID PK, `submission_id` FK, `criterion_id` FK, `score`, `feedback` | Nilai rinci per kriteria. |

#### E. Unified Question Bank, Quiz & CBT Exam (`GM-EXAM`)
| Tabel | Kolom Utama | Catatan |
| :--- | :--- | :--- |
| `questions` | `id` UUID PK, `category_code`, `competency_tag`, `difficulty` ENUM(`easy`,`medium`,`hard`), `question_type` ENUM(`multiple_choice`,`complex_multiple_choice`,`true_false`,`short_answer`,`matching`,`essay`), `question_text`, `media_file_id` FK→`files` *(nullable)*, `answer_key_json` JSONB, `explanation`, `rubric_id` FK *(nullable)*, `created_by` FK→`users`, `created_at` | **Bank Soal Independen** (dipakai bersama oleh Quiz dan Exam). |
| `question_options` | `id` UUID PK, `question_id` FK, `option_label`, `option_text`, `media_file_id` *(nullable)*, `is_correct` BOOLEAN, `match_pair_key` *(nullable)*, `order_index` | Opsi untuk PG, PG Kompleks, Benar/Salah, Menjodohkan. |
| `quizzes` | `id` UUID PK, `course_id` FK, `module_id` FK *(nullable)*, `title`, `time_limit_minutes`, `passing_score`, `max_attempts`, `is_randomized`, `status` | Kuis evaluasi dalam LMS. |
| `quiz_questions` | `quiz_id` FK, `question_id` FK, `points` NUMERIC(5,2), `order_index` | Pivot Bank Soal ↔ Quiz. |
| `quiz_attempts` | `id` UUID PK, `quiz_id` FK, `user_id` FK, `attempt_number`, `started_at`, `submitted_at`, `score`, `status` | Percobaan kuis. |
| `quiz_answers` | `id` UUID PK, `attempt_id` FK, `question_id` FK, `answer_payload` JSONB, `awarded_score`, `is_correct` | Jawaban kuis. |
| `exams` | `id` UUID PK, `course_id` FK *(nullable)*, `school_id` FK *(nullable)*, `title`, `exam_type` ENUM(`tryout`,`midterm`,`final`,`certification`), `duration_minutes`, `passing_score`, `max_attempts`, `is_randomized`, `strict_anticheat` BOOLEAN, `max_cheat_warnings` INT, `start_time`, `end_time`, `status` | Paket ujian CBT. |
| `exam_questions` | `exam_id` FK, `question_id` FK, `points` NUMERIC(5,2), `order_index` | Pivot Bank Soal ↔ Exam. |
| `exam_sessions` | `id` UUID PK, `exam_id` FK, `user_id` FK, `question_order_json` JSONB, `started_at`, `server_deadline_at`, `submitted_at` *(nullable)*, `total_score`, `status` ENUM(`in_progress`,`submitted`,`auto_submitted`,`graded`,`disqualified`), `cheat_warnings_count` INT | **Server-side authority** untuk batas waktu ujian. |
| `exam_answers` | `id` UUID PK, `session_id` FK, `question_id` FK, `answer_payload` JSONB, `awarded_score`, `is_correct` *(nullable)*, `saved_at`, `graded_by` FK *(nullable)*, `graded_at` | UNIQUE(`session_id`, `question_id`). |
| `exam_cheat_logs` | `id` UUID PK, `session_id` FK, `event_type` ENUM(`tab_switch`,`window_blur`,`fullscreen_exit`,`copy_paste_attempt`,`disconnect`,`reconnect`), `metadata` JSONB, `occurred_at` | Jejak audit integritas ujian. |

#### F. Career Assessment + Alumni Talent Pool (`GM-CAREER`)
| Tabel | Kolom Utama | Catatan |
| :--- | :--- | :--- |
| `assessment_types` | `id` UUID PK, `code` UNIQUE, `name`, `description`, `instrument_version`, `status` | Misal RIASEC v1, Digital Readiness v1. |
| `assessment_dimensions` | `id` UUID PK, `assessment_type_id` FK, `code`, `name`, `description` | Dimensi penilaian. |
| `assessment_items` | `id` UUID PK, `dimension_id` FK, `question_text`, `response_type`, `scoring_config` JSONB, `order_index` | Butir pernyataan/pertanyaan. |
| `assessment_sessions` | `id` UUID PK, `user_id` FK, `assessment_type_id` FK, `instrument_version`, `started_at`, `completed_at`, `status` | Sesi asesmen siswa. |
| `assessment_responses` | `id` UUID PK, `session_id` FK, `item_id` FK, `response_value`, `computed_score` | Jawaban mentah (privat). |
| `career_results` | `id` UUID PK, `session_id` FK UNIQUE, `summary_text`, `dimension_scores` JSONB, `career_roadmap` JSONB, `reviewed_by` FK→`users` *(nullable)*, `advisor_notes` *(nullable)*, `review_status` ENUM(`pending`,`reviewed`), `generated_at` | Hasil interpretasi & tinjauan advisor. |
| `career_references` | `id` UUID PK, `ref_type` ENUM(`major`,`occupation`,`career_field`,`education_pathway`), `title`, `description`, `required_skills` JSONB, `source_citation`, `updated_at` | Referensi jurusan & profesi terkurasi. |
| `career_recommendations` | `id` UUID PK, `career_result_id` FK, `reference_id` FK→`career_references`, `recommended_course_id` FK→`courses` *(nullable)*, `relevance_score`, `explanation` | Menghubungkan hasil asesmen ke jurusan, profesi & course. |
| `alumni_profiles` | `id` UUID PK, `user_id` FK UNIQUE, `graduation_batch`, `headline`, `current_role`, `company_or_campus`, `city`, `bio`, `skills` JSONB, `linkedin_url`, `github_url`, `website_url`, `is_open_to_work` BOOLEAN, **`is_public_profile` BOOLEAN DEFAULT FALSE**, `verified_alumni_at`, `updated_at` | Default **privat (`false`)** sampai alumni opt-in. |
| `alumni_portfolios` | `id` UUID PK, `alumni_profile_id` FK, `title`, `summary`, `category`, `tech_stack` JSONB, `project_url`, `repo_url`, `youtube_demo_url` *(nullable)*, `thumbnail_url`, `is_featured` | Portofolio proyek nyata alumni. |
| `industry_partners` | `id` UUID PK, `company_name`, `industry_sector`, `website_url`, `logo_url`, `city`, `is_verified` BOOLEAN, `created_by` FK→`users` | Profil perusahaan mitra / recruiter. |
| `job_postings` | `id` UUID PK, `partner_id` FK→`industry_partners`, `posted_by` FK→`users`, `title`, `job_type` ENUM(`internship`,`full_time`,`part_time`,`freelance`), `work_mode` ENUM(`onsite`,`hybrid`,`remote`), `location`, `description`, `required_skills` JSONB, `deadline_at`, `status` ENUM(`draft`,`open`,`closed`) | Papan lowongan & magang. |
| `job_applications` | `id` UUID PK, `job_posting_id` FK, `applicant_id` FK→`users`, `cover_note`, `resume_file_id` FK→`files` *(nullable)*, `status` ENUM(`applied`,`shortlisted`,`interview`,`accepted`,`rejected`), `applied_at` | UNIQUE(`job_posting_id`, `applicant_id`). |

#### G. Inspire, AI Gateway & System
| Tabel | Kolom Utama | Catatan |
| :--- | :--- | :--- |
| `motivations` | `id` UUID PK, `type` ENUM(`quote`,`success_story`), `theme_category`, `title` *(nullable)*, `content`, `author_name`, `thumbnail_url` *(nullable)*, `video_embed_url` *(nullable)*, `is_featured`, `published_at`, `status` | Video kisah sukses menggunakan embed YouTube terpublikasi. |
| `challenges` | `id` UUID PK, `title`, `description`, `start_date`, `end_date`, `points_reward`, `status` | Tantangan mingguan. |
| `user_reflections` | `id` UUID PK, `user_id` FK, `challenge_id` FK *(nullable)*, `content`, `mood_tag`, `created_at` | Jurnal refleksi diri peserta. |
| `achievements` | `id` UUID PK, `code` UNIQUE, `name`, `description`, `icon_url`, `points` | Master badge. |
| `user_achievements` | `id` UUID PK, `user_id` FK, `achievement_id` FK, `achieved_at` | UNIQUE(`user_id`, `achievement_id`). |
| `user_points` | `id` UUID PK, `user_id` FK, `points`, `source_type`, `source_id`, `created_at` | Ledger poin gamifikasi. |
| `content_reports` | `id` UUID PK, `reporter_id` FK→`users`, `target_type`, `target_id`, `reason`, `status` ENUM(`open`,`resolved`,`dismissed`), `resolved_by` FK *(nullable)*, `created_at` | Moderasi konten/komentar. |
| `certificates` | `id` UUID PK, `user_id` FK, `course_id` FK *(nullable)*, `exam_id` FK *(nullable)*, `certificate_number` UNIQUE, `verification_code` UNIQUE, `file_id` FK→`files`, `issued_at`, `revoked_at` *(nullable)* | E-Sertifikat + QR verifikasi publik. |
| `knowledge_embeddings` | `id` UUID PK, `course_id` FK, `lesson_id` FK *(nullable)*, `chunk_text`, `embedding` `VECTOR(768)`, `updated_at` | Indeks RAG berbasis `pgvector` untuk GEN-Bot. |
| `ai_usage_logs` | `id` UUID PK, `user_id` FK, `service_type` ENUM(`learning_bot`,`career_helper`,`essay_rubric`,`content_helper`), `model_name`, `prompt_version`, `tokens_in`, `tokens_out`, `latency_ms`, `created_at` | Audit & pemantauan biaya AI. |
| `notifications` | `id` UUID PK, `user_id` FK, `channel` ENUM(`in_app`,`email`), `title`, `message`, `action_url`, `read_at`, `created_at` | Notifikasi terpadu. |
| `activity_logs` | `id` UUID PK, `user_id` FK *(nullable)*, `action`, `module`, `entity_type`, `entity_id`, `ip_address`, `user_agent`, `created_at` | Audit trail keamanan. |
| `files` | `id` UUID PK, `owner_id` FK→`users`, `bucket`, `storage_key` UNIQUE, `original_name`, `mime_type`, `file_size_bytes`, `visibility` ENUM(`public`,`private`), `created_at` | Metadata objek S3/R2. |
| `settings` | `key` VARCHAR PK, `value` JSONB, `updated_by` FK, `updated_at` | Konfigurasi sistem. |

---

## BAB VI — RANCANGAN FRONTEND & PANDUAN IDENTITAS VISUAL (*DESIGN SYSTEM*)

### 6.1 Identitas Visual Resmi (Selaras dengan `Logo_GENMATIKA_1000x1000_HD.png`)

- **Nama Brand:** GENMATIKA
- **Kepanjangan Resmi:** **Generasi Terampil AI & TIK**
- **Tagline:** *Cakap Digital, Cerdas Ber-AI, Kreatif, dan Berdaya Saing*

| Token Desain | Nama & Kode Hex | Penggunaan Utama |
| :--- | :--- | :--- |
| `--color-brand-navy` | Deep Navy (`#0B2857`) | Navbar, sidebar, teks judul utama, footer, ikon struktural. |
| `--color-brand-blue` | Electric Blue (`#1688D4`) | Tautan aktif, indikator progres, fokus input, elemen interaktif sekunder. |
| `--color-brand-gradient` | Cyan (`#00D4FF`) → Blue (`#1688D4`) → Purple (`#7546B8`) | *Hero banner*, *pill badge* tagline, sorotan fitur AI (GEN-Bot), ilustrasi utama. |
| `--color-cta-orange` | Vibrant Orange (`#FF9418`) / Hover (`#E07B00`) | Tombol aksi utama (*Mulai Belajar*, *Kerjakan Ujian*, *Daftar*), ikon *play*. |
| `--color-semantic-success` | Emerald Green (`#159B79`) | Status lulus, penyelesaian modul, verifikasi sertifikat valid. |
| `--color-semantic-warning` | Amber (`#F59E0B`) | Peringatan sisa waktu ujian, status *review*. |
| `--color-semantic-danger` | Crimson (`#DC2626`) | Peringatan *anti-cheat*, error validasi, status gagal/ditolak. |
| `--color-surface-base` | Pure White (`#FFFFFF`) & Soft Cool Gray (`#F4F7FA`) | Latar kartu, artikel berita, dan halaman soal CBT agar nyaman dibaca lama. |
| **Tipografi** | **Poppins** (Heading), **Inter** (Body/UI), **JetBrains Mono** (Blok Kode) | Hirarki teks jelas di desktop maupun layar *smartphone* (360–430 px). |

### 6.2 Referensi & Prinsip UI/UX (AdminLTE & Velzon)

**Prinsip Adopsi:** AdminLTE dan Velzon (dua gambar referensi: *dashboard* dan *landing page*) dipakai sebagai **acuan pola layout, hierarki informasi, kepadatan konten, dan interaksi**—bukan untuk menyalin aset, tema, logo, atau warna template. Identitas GENMATIKA (navy, electric blue, cyan gradient, CTA orange, tipografi Poppins/Inter) tetap menjadi sumber kebenaran visual. Mode terang menjadi default; *dark mode* dashboard bersifat opsional dan disimpan melalui `uiSlice`.

#### A. Shell Dashboard (pola AdminLTE/Velzon)
| Area | Pola yang Diadopsi |
| :--- | :--- |
| **Sidebar** | Sidebar kiri berlatar *navy* dengan logo GENMATIKA, menu multi-level (grup + submenu), status aktif berbentuk *pill*/aksen, dapat di-*collapse* menjadi *icon rail*. Di layar < 1024 px berubah menjadi *off-canvas drawer* dengan *overlay*. |
| **Topbar** | Topbar putih *sticky*: *global search*, tombol aksi cepat, notifikasi, *theme toggle*, dan menu avatar pengguna. |
| **Page Header** | Sapaan kontekstual + rentang tanggal + *breadcrumb* + tombol aksi utama (mis. *Tambah Course*, *Buat Ujian*). |
| **Grid Konten** | Grid 12 kolom, *gutter* 24 px, kartu bersudut 10–12 px dengan *border* halus dan *shadow* minimal di atas latar `#F4F7FA`. |
| **KPI Stat Card** | Empat kartu sejajar: label kecil, angka besar, *badge* delta (naik/turun), *sparkline* mini, dan tautan detail. |
| **Chart Card** | Header + *segmented control* rentang waktu (1M/6M/1Y), legenda, *tooltip*; komposisi 2/3 grafik utama + 1/3 panel pendukung. |
| **Table Card** | Header dengan pencarian, filter, ekspor, dan *column visibility*; tabel TanStack Table; *footer* paginasi. |
| **List Card** | Baris avatar/inisial + metadata + *status badge* (mis. *Paid/Pending* → *Lulus/Proses/Gagal*). |

**Pemetaan pola dashboard referensi ke domain GENMATIKA:**

| Pola pada Referensi | Padanan di GENMATIKA |
| :--- | :--- |
| *Total Earnings / Orders / Customers / Balance* | Total Siswa Aktif, Ujian Diselesaikan, Sekolah Mitra, Sertifikat Terbit. |
| *Revenue* (bar + line + legend) | Tren *enrollment*, penyelesaian course, dan tingkat kelulusan per bulan. |
| *Sales by Locations* | Sebaran sekolah mitra per provinsi (bar horizontal; peta hanya jika data geospasial siap). |
| *Best Selling Products* | Course paling populer beserta jumlah peserta dan status publikasi. |
| *Top Sellers* | Mentor/sekolah paling aktif dengan jumlah siswa dan tingkat penyelesaian. |
| *Store Visits by Source* (donut) | Komposisi peserta: siswa sekolah, peserta mandiri, dan alumni. |
| *Recent Orders* | Pendaftaran, ujian, atau pembayaran terbaru dengan status dan aksi cepat. |

#### B. Landing Page Publik (pola Velzon)
Urutan section yang menjadi acuan: **Navbar** (logo, menu, tombol Masuk/Daftar) → **Hero** (headline nilai jual, dua CTA, *mockup dashboard* GENMATIKA) → **Trusted By** (logo sekolah/mitra) → **Feature Grid** (3×3 kartu ikon: News, Learning, Exam, Career, Inspire, AI) → **Showcase** bergantian (teks + tangkapan layar produk) → **CTA Banner** → **Statistik** (jumlah siswa, sekolah, sertifikat) → **Alur/Proses** → **Testimoni** → **FAQ** → **Kontak/Footer**. Tidak ada elemen *pricing* publik kecuali GENMATIKA memang menyediakan paket berlangganan sekolah.

#### C. Standar Data Table (TanStack Table)
- **Toolbar:** pencarian *debounced* 300 ms, filter *faceted* (status/kelas/sekolah), rentang tanggal, *column visibility*, ekspor CSV, dan *bulk action*.
- **Server-side:** *pagination*, *sorting*, dan *filtering* dikirim sebagai *query params*; hasil di-*cache* RTK Query dan di-*invalidate* lewat *tag* setelah mutasi.
- **UX:** *sticky header*, *row hover*, *status badge*, menu aksi baris, *skeleton rows*, *empty state*, dan pesan error yang dapat di-*retry*.
- **Aksesibilitas:** navigasi keyboard, `aria-sort`, fokus terlihat, dan label tombol yang deskriptif.

#### D. Standar Visualisasi (TanStack Charts)
- **Jenis grafik:** *sparkline* KPI (area), tren (line/area), komposisi (donut), perbandingan (bar), radar 6 dimensi untuk hasil asesmen karier, dan *heatmap* aktivitas belajar.
- **Gaya:** palet brand GENMATIKA, *gridline* tipis, tanpa efek 3D, legenda jelas, *tooltip* dengan satuan, serta *empty/loading/error state*.
- **Responsif:** *container query*/`ResizeObserver`, tinggi grafik adaptif, dan label sumbu yang dipangkas pada layar kecil.

#### E. Perilaku Responsif
- **≥ 1024 px:** sidebar persisten, kartu KPI 4 kolom, grafik utama 2/3 + panel 1/3.
- **768–1023 px:** sidebar *drawer*, kartu 2 kolom, panel pendukung turun ke bawah.
- **< 768 px:** kartu 1 kolom, tabel menjadi daftar kartu atau *horizontal scroll* dengan kolom prioritas, dan aksi utama menempel di bawah layar.
- **Mode CBT:** tanpa sidebar/topbar, layar penuh, *timer* dan navigasi soal *sticky*, kontras tinggi untuk membaca lama.

### 6.3 Struktur Proyek Frontend (`genmatika-frontend/`)

```text
genmatika-frontend/
├── src/
│   ├── app/
│   │   ├── (public)/                 # SSR/SSG optimal untuk SEO
│   │   │   ├── page.tsx              # Landing page GENMATIKA (pola Velzon)
│   │   │   ├── news/[slug]/          # Portal berita & detail artikel
│   │   │   ├── courses/[slug]/       # Katalog & silabus course
│   │   │   ├── talent/[username]/    # Direktori alumni publik (opt-in)
│   │   │   ├── jobs/                 # Papan lowongan & magang
│   │   │   └── verify/[code]/        # Halaman verifikasi QR E-Sertifikat
│   │   ├── (auth)/                   # Login, Register, Google OAuth, Reset Password
│   │   ├── (learner)/                # Dashboard Peserta & Alumni
│   │   │   ├── dashboard/
│   │   │   ├── learning/[courseId]/  # Video YouTube Player + PDF + Diskusi + GEN-Bot
│   │   │   ├── exam/[sessionId]/     # Mode CBT layar penuh (isolated layout)
│   │   │   ├── career/               # Asesmen potensi & manajemen profil alumni
│   │   │   ├── inspire/              # Quote, kisah sukses, tantangan, badge
│   │   │   └── certificates/
│   │   ├── (school)/                 # Panel School Admin, Mentor & Career Advisor
│   │   ├── (recruiter)/              # Panel Mitra Industri (Talent Search & Job Board)
│   │   └── (admin)/                  # Panel Super Admin & Manajemen Konten/CBT
│   ├── components/
│   │   ├── ui/                       # shadcn/ui primitives (dikustomisasi token GENMATIKA)
│   │   ├── layout/                   # AppSidebar, AppTopbar, PageHeader, Breadcrumbs (pola AdminLTE/Velzon)
│   │   ├── dashboard/                # StatCard, ChartCard, RecentActivityList, EmptyState
│   │   ├── data-table/               # TanStack Table: DataTable, Toolbar, Pagination, column defs
│   │   ├── charts/                   # TanStack Charts wrappers (Trend, Donut, CareerRadar, Sparkline)
│   │   ├── video/                    # YouTubeEmbedPlayer + progress tracker hook
│   │   └── exam/                     # CBT Navigator, ServerTimer, AntiCheatGuard
│   ├── hooks/                        # Custom React hooks (useExamSocket, useAuth, useDataTable)
│   ├── lib/                          # Tipe OpenAPI, Zod schemas, formatter, utilitas
│   └── store/                        # Redux Toolkit
│       ├── index.ts                  # configureStore + typed useAppDispatch/useAppSelector
│       ├── api/                      # RTK Query baseApi + endpoint per modul (codegen OpenAPI Rust)
│       └── slices/                   # authSlice, uiSlice, examSlice (offline buffer), notificationSlice
```

### 6.4 Penanganan Video Terpublish (YouTube Player Wrapper)
- Komponen `YouTubeEmbedPlayer` menggunakan **YouTube IFrame Player API** dengan parameter `rel=0&modestbranding=1` agar tampilan tetap bersih dan fokus belajar.
- Sistem memvalidasi format URL/ID YouTube saat instruktur menginput *lesson* (mendukung `youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/embed/...`) dan mengekstrak `video_external_id`.
- Progres tontonan (`watched_seconds`) dikirim ke endpoint `PATCH /api/v1/lessons/{id}/progress` secara berkala (misal tiap 30 detik atau saat *pause/ended*) agar beban server minimal, lalu otomatis menandai selesai saat mencapai ambang batas (misal ≥ 85% durasi video).

---

## BAB VII — RANCANGAN BACKEND RUST (*LOCO.RS*) & STANDAR API

### 7.1 Mengapa Rust + Loco.rs (Axum + SeaORM)?
Untuk menjembatani **performa ekstrem Rust** dengan **kemudahan pengembangan bergaya Laravel**, backend dibangun menggunakan **[Loco.rs](https://loco.rs/)** (Rust 2024 Edition):

| Konsep di Laravel (PHP) | Padanan Langsung di Loco.rs (Rust) | Manfaat Tambahan |
| :--- | :--- | :--- |
| `php artisan make:*` & `migrate` | `cargo loco generate model/controller/worker` & `cargo loco db migrate` | Konvensi rapi, *boilerplate* minimal, tim cepat beradaptasi. |
| Eloquent ORM | **SeaORM 2.0** (Entity, ActiveModel, Relations, Migrations) | *Compile-time type safety*; kesalahan nama kolom tertangkap saat *build*. |
| Laravel Router & Controllers | **Axum** (`async fn` handler + Extractor) | Sangat cepat, ringan, dan bebas *macro magic* yang sulit dibaca. |
| Laravel Middleware & Policy | **Tower Middleware** + Custom Axum Extractor (`AuthUser`, `SchoolScope`, `RequirePerm`) | Validasi autentikasi & isolasi sekolah otomatis sebelum *handler* dijalankan. |
| Laravel Queue & Horizon | **Loco Background Workers** (Redis-backed async worker) | Import CSV siswa, kirim email, generate PDF sertifikat, dan koreksi AI secara *non-blocking*. |
| Laravel Scheduler | **Loco Scheduler** | Penutupan otomatis sesi ujian kadaluarsa, publikasi berita terjadwal, dan agregasi laporan. |
| Laravel Sanctum / Auth | **Loco JWT Auth (`HttpOnly Cookie`) + Argon2id** | Proteksi XSS bawaan + *hashing* password standar industri. |
| Laravel Reverb (WebSocket) | **Axum Native WebSocket (`axum::extract::ws`)** | Berjalan dalam proses yang sama; menangani ribuan koneksi CBT dengan konsumsi RAM sangat rendah. |
| Laravel Storage (`s3`) | **Loco Storage (S3/R2 + Presigned URL)** | Unggah/unduh PDF dan sertifikat secara aman. |
| L5-Swagger | **`utoipa` + `utoipa-swagger-ui`** | Spesifikasi OpenAPI 3.1 otomatis dari tipe Rust (bisa langsung di-generate ke TypeScript client). |

### 7.2 Struktur Proyek Backend (`genmatika-backend/`)

```text
genmatika-backend/
├── Cargo.toml
├── config/                           # development.yaml, staging.yaml, production.yaml
├── migration/                        # SeaORM database migrations (terversi)
├── src/
│   ├── app.rs                        # Registrasi routes, workers, initializers (Redis, pgvector)
│   ├── controllers/                  # Thin HTTP & WebSocket handlers (delegasi ke services)
│   │   ├── auth.rs                   # Login, Register, Google OAuth, Refresh Token
│   │   ├── schools.rs                # Manajemen sekolah, kelas, import CSV
│   │   ├── news.rs
│   │   ├── learning.rs
│   │   ├── exam.rs                   # REST CBT endpoints
│   │   ├── exam_ws.rs                # Native Axum WebSocket untuk CBT timer & anti-cheat
│   │   ├── career.rs                 # Assessment + Alumni Showcase + Jobs
│   │   ├── inspire.rs
│   │   ├── ai.rs                     # SSE Streaming untuk GEN-Bot
│   │   └── certificates.rs
│   ├── middlewares/                  # Rate limiter (Redis), SchoolScope & RBAC Extractors
│   ├── models/
│   │   ├── _entities/                # Auto-generated SeaORM entities
│   │   └── ...                       # Domain model helpers & validations
│   ├── services/                     # Inti business logic per modul (Modular Monolith)
│   │   ├── auth_service.rs
│   │   ├── organization_service.rs
│   │   ├── news_service.rs
│   │   ├── learning_service.rs
│   │   ├── exam_service.rs
│   │   ├── career_service.rs
│   │   ├── inspire_service.rs
│   │   ├── certificate_service.rs
│   │   └── ai_gateway/               # Prompt Manager, PII Filter, RAG (pgvector), LLM Client
│   ├── workers/                      # Async background jobs (Redis)
│   │   ├── csv_import_worker.rs
│   │   ├── certificate_pdf_worker.rs
│   │   ├── ai_essay_grader_worker.rs
│   │   └── notification_worker.rs
│   ├── mailers/                      # Email templates (Tera)
│   └── tasks/                        # CLI maintenance tasks (seeding, re-index RAG)
└── tests/                            # Integration & unit tests (isolated test DB)
```

### 7.3 Standar Endpoint API (`/api/v1/`)

| Kelompok | Method & Endpoint | Fungsi Utama |
| :--- | :--- | :--- |
| **Auth & Consent** | `POST /auth/register`, `POST /auth/login`, `GET /auth/google/callback`, `POST /auth/refresh`, `POST /auth/logout`, `POST /users/me/consents` | Autentikasi email/Google OAuth, rotasi token `HttpOnly`, dan pencatatan persetujuan UU PDP. |
| **Organization** | `GET/POST /schools`, `POST /schools/{id}/import-users`, `GET/POST /schools/{id}/classes`, `POST /classes/join` | Pengelolaan sekolah, import massal CSV, dan kelas *(wajib `SchoolScope`)*. |
| **News** | `GET /news`, `GET /news/{slug}`, `POST /admin/news`, `POST /news/{id}/interactions` | Portal berita publik, CMS editor, *like/bookmark*, dan agenda (`GET /events`). |
| **Learning** | `GET /courses`, `GET /courses/{slug}`, `POST /courses/{id}/enroll`, `PATCH /lessons/{id}/progress`, `POST /assignments/{id}/submit`, `POST /submissions/{id}/grade` | Katalog, pendaftaran, pelacakan progres YouTube/PDF, tugas, dan penilaian rubrik. |
| **CBT Exam** | `GET /exams`, `POST /exams/{id}/start`, `PUT /exam-sessions/{id}/answers`, `POST /exam-sessions/{id}/submit`, `WS /ws/exam/{session_id}` | Siklus lengkap ujian CBT + sinkronisasi waktu & log *anti-cheat* real-time. |
| **Career (Dual)** | `POST /career/assessments/{type}/start`, `POST /career/sessions/{id}/submit`, `GET /career/results/{id}`, `PUT /alumni/profile`, `GET /talent`, `GET/POST /jobs`, `POST /jobs/{id}/apply` | Asesmen potensi privat + Direktori Alumni *opt-in* & Papan Lowongan kerja/magang. |
| **Inspire** | `GET /inspire/quotes/daily`, `GET /inspire/stories`, `POST /inspire/reflections`, `GET /users/me/achievements` | Motivasi, kisah sukses, refleksi, badge, dan poin. |
| **AI & Sertifikat** | `POST /ai/chat/stream` *(SSE)*, `GET /certificates`, `GET /public/certificates/verify/{code}` | GEN-Bot *streaming*, daftar sertifikat pribadi, dan verifikasi QR publik. |

### 7.4 Standar Format Respons JSON

```json
{
  "success": true,
  "message": "Data berhasil diproses",
  "data": { "id": "019b30e0-8a1d-7c00-9f12-1a2b3c4d5e6f" },
  "meta": { "page": 1, "per_page": 20, "total": 142 }
}
```
Setiap error mengembalikan HTTP status code semantik (`400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`) dengan kode error mesin (`error_code`) tanpa pernah membocorkan *stack trace* atau detail internal database.

---

## BAB VIII — ARSITEKTUR CBT HIGH-CONCURRENCY & ANTI-CHEAT ENGINE

Keunggulan utama pemilihan **Rust (Axum + Tokio)** terasa paling nyata pada modul **GENMATIKA EXAM** saat ratusan hingga ribuan siswa dari berbagai sekolah melaksanakan ujian serentak:

1. **Server-Side Time Authority:**
   - Saat siswa memanggil `POST /exams/{id}/start`, server mencatat `started_at` dan menghitung `server_deadline_at = min(started_at + duration, exam.end_time)` di PostgreSQL dan menyimpannya ke Redis.
   - Koneksi **Axum WebSocket (`/ws/exam/{session_id}`)** mengirimkan *server tick / remaining seconds* berkala sehingga manipulasi jam perangkat klien tidak berpengaruh.
   - Jawaban yang tiba melewati `server_deadline_at + grace_window (5 detik)` ditolak secara otomatis dan sesi di-*auto-submit*.
2. **Ketahanan Putus Koneksi (*Resilient Auto-Save*):**
   - Setiap klik jawaban disimpan langsung ke `localStorage` dan **Redux Toolkit** (`examSlice` sebagai *optimistic offline buffer*) lalu di-*debounce* dikirim ke `PUT /exam-sessions/{id}/answers`.
   - Saat koneksi internet siswa sempat putus lalu pulih, klien melakukan *re-sync* otomatis terhadap jawaban tertunda dan melanjutkan *timer* dari sisa waktu server.
3. **Anti-Cheat Engine Berjenjang (Dapat Diaktifkan per Paket Ujian):**
   - **Fullscreen Lock:** Meminta mode layar penuh saat ujian dimulai (`strict_anticheat = true`).
   - **Visibility & Focus Detection:** Mendeteksi *tab switch* (`visibilitychange`), *window blur*, dan percobaan *copy/paste* lalu mencatatnya ke `exam_cheat_logs` via WebSocket.
   - **Escalation Policy:** Peringatan lembut di layar peserta → penambahan `cheat_warnings_count` → jika melampaui `max_cheat_warnings`, sesi ditandai untuk tinjauan pengawas atau di-*auto-submit* sesuai konfigurasi ujian.
   - **Single Active Session Lock:** Kunci sesi di Redis mencegah satu akun membuka ujian yang sama secara bersamaan di dua perangkat berbeda.

---

## BAB IX — INTEGRASI ARTIFICIAL INTELLIGENCE (*GENMATIKA AI GATEWAY*)

Seluruh fitur AI diakses **eksklusif melalui `ai_gateway` di backend Rust**—API key tidak pernah berada di frontend.

### 9.1 Empat Layanan AI Terpadu
| Layanan | Pengguna | Mekanisme Teknis |
| :--- | :--- | :--- |
| **GEN-Bot (AI Learning Assistant)** | Siswa / Peserta | **RAG via `pgvector`** atas materi *course* yang sedang diikuti + respons *streaming* via **Server-Sent Events (SSE)** dari Axum. |
| **AI Career Helper** | Siswa & Advisor | Membantu menyusun penjelasan naratif dari skor dimensi asesmen (dengan penanda eksplisit *"Saran AI — Bukan Keputusan Final"*). |
| **AI Essay Rubric Assistant** | Mentor / Penilai | Berjalan **asinkron via Loco Worker** untuk menghasilkan draf evaluasi esai/proyek berdasarkan `rubric_criteria`; mentor tetap wajib meninjau & menyetujui nilai final. |
| **AI Content Assistant** | Editor & Course Manager | Membantu ringkasan berita, draf soal latihan, dan ide konten motivasi. |

### 9.2 Pengamanan & Kontrol Biaya AI
1. **PII Privacy Filter (Wajib):** Sebelum teks dikirim ke LLM eksternal (misal Gemini API), filter di `ai_gateway` menghapus/menyamarkan nama lengkap, email, nomor HP, NISN, dan nama sekolah.
2. **Quota & Rate Limiting di Redis:** Batas jumlah permintaan & token harian per user (misal 20 interaksi GEN-Bot/hari untuk siswa) serta *hard budget cap* bulanan di tingkat sistem.
3. **Prompt Injection Guard & Output Validation:** Pemisahan ketat antara *system prompt* dan *user input*, validasi skema JSON untuk output terstruktur (rubrik/karier), serta pencatatan seluruh aktivitas ke `ai_usage_logs`.

---

## BAB X — KEAMANAN, PRIVASI DATA (UU PDP) & PERLINDUNGAN ANAK

### 10.1 Kontrol Keamanan Aplikasi & Infrastruktur
- **Enkripsi Transport & Kredensial:** Wajib HTTPS/TLS 1.3; *password* di-hash dengan **Argon2id**; token sesi menggunakan JWT berumur pendek (15 menit) + Refresh Token berotasi dalam cookie `HttpOnly`, `Secure`, `SameSite=Lax`.
- **Proteksi Serangan Web:** Query *parameterized* penuh oleh SeaORM (anti SQL Injection), sanitasi HTML/Markdown (anti XSS), proteksi CSRF, *rate limiting* berbasis Redis pada endpoint sensitif (`/auth/*`, `/ai/*`, `/exams/*`), dan *signed/presigned URL* berumur pendek untuk file privat di R2/S3.
- **Isolasi Multi-Sekolah:** Pengujian integrasi otomatis (*automated authorization tests*) wajib memverifikasi bahwa `school_admin` dan `mentor` Sekolah A selalu menerima `403 Forbidden` saat mencoba mengakses ID siswa/kelas/laporan milik Sekolah B.

### 10.2 Kepatuhan UU PDP (UU No. 27/2022) & Perlindungan Anak
Mengingat mayoritas siswa SMA/SMK/MA berusia di bawah 18 tahun:
1. **Minimisasi Data & Persetujuan Tercatat:** Setiap pengumpulan data mengacu pada tujuan eksplisit dan dicatat di `user_consents` (termasuk mekanisme persetujuan orang tua/wali atau persetujuan institusi sekolah yang sah untuk peserta di bawah umur).
2. **Pemisahan Ketat Data Privat vs Publik:** Profil siswa aktif, nilai ujian, dan hasil asesmen karier **dilarang keras** tampil di halaman publik atau dapat diakses `recruiter`.
3. **Opt-In Alumni Showcase:** Profil pada direktori `GM-CAREER` (Alumni Showcase) memiliki status default `is_public_profile = false`. Pengguna hanya dapat mengaktifkannya setelah diverifikasi sebagai `alumni` (atau usia ≥ 18 tahun) dan menyetujui `consent_type = 'alumni_public_showcase'`, serta berhak mencabutnya kapan saja.
4. **Hak Subjek Data & Retensi:** Menyediakan mekanisme koreksi data, ekspor data pribadi, penghapusan/anonimisasi akun, serta kebijakan backup terenkripsi dengan uji *restore* berkala.

---

## BAB XI — DASHBOARD, ANALITIK & KEBUTUHAN NONFUNGSIONAL

### 11.1 Empat Perspektif Dashboard
- **Dashboard Super Admin / Admin:** Pertumbuhan pengguna & sekolah mitra, metrik enrollment & *course completion rate*, partisipasi & kelulusan CBT, statistik asesmen karier, penerbitan sertifikat, dan pemantauan biaya AI.
- **Dashboard Sekolah (`SchoolScope`):** Total siswa aktif sekolah, progres belajar per kelas, rekap nilai ujian, status proyek, dan ringkasan agregat pemetaan potensi sekolah.
- **Dashboard Mentor / Advisor:** Daftar kelas & siswa binaan, antrean tugas/esai yang menunggu penilaian rubrik, hasil asesmen yang perlu ditinjau, dan log pendampingan.
- **Dashboard Peserta / Alumni:** Course aktif & progres, jadwal ujian & tenggat tugas, hasil asesmen karier, sertifikat, portofolio, status lamaran (alumni), serta tantangan & badge motivasi.

Seluruh dashboard memakai satu **application shell** yang konsisten (sidebar navy + topbar putih + *page header*, mengacu pada AdminLTE/Velzon), kartu KPI ringkas, **TanStack Table** untuk daftar data, dan **TanStack Charts** untuk tren/komposisi. Tampilan dijaga tetap ringan: setiap widget memuat data secara independen melalui RTK Query, sehingga satu grafik yang lambat tidak memblokir seluruh halaman.

### 11.2 Target Kebutuhan Nonfungsional (NFR)
| Aspek | Target Perencanaan |
| :--- | :--- |
| **Availability** | ≥ 99,5% per bulan (di luar jadwal pemeliharaan terencana). |
| **API Latency (p95)** | < 150 ms untuk API REST standar (terbantu performa native Rust); < 100 ms untuk *heartbeat* WebSocket CBT. |
| **Concurrency CBT** | Minimal 1.000+ peserta ujian serentak pada satu instance backend Rust (2 vCPU, 2–4 GB RAM) + PostgreSQL + Redis, terverifikasi melalui *load testing* (k6). |
| **Responsivitas UI** | Optimal pada Desktop (≥1440 px), Laptop (1024–1366 px), Tablet (768 px), dan Smartphone (360–430 px). |
| **Container Footprint** | Image Docker produksi backend Rust < 80 MB (*multi-stage build* Debian slim / distroless). |
| **Backup & Recovery** | Backup otomatis harian PostgreSQL (RPO ≤ 24 jam, RTO ≤ 4 jam) + uji *restore* bulanan. |

---

## BAB XII — PETA JALAN PENGEMBANGAN (*ROADMAP*) & TIM

### 12.1 Penahapan Implementasi (~21 Minggu, Rilis Bertahap)

| Fase | Estimasi | Fokus & Target Luaran | Kriteria Selesai (*Definition of Done*) |
| :--- | :---: | :--- | :--- |
| **Fase 0: Fondasi & Design System** | 2 Minggu | Setup monorepo/repositori, Loco.rs + SeaORM + PostgreSQL/Redis, Docker + CI/CD, Auth (Email + Google OAuth), Multi-Role RBAC, `SchoolScope`, token & komponen *Design System* (Tailwind + shadcn/ui), serta fondasi frontend: **Redux Toolkit + RTK Query**, **TanStack Table**, **TanStack Charts**, dan *application shell* dashboard mengikuti referensi AdminLTE/Velzon. | Login/OAuth berjalan, test isolasi lintas sekolah lolos 100%, OpenAPI Swagger aktif, dan komponen inti (sidebar, topbar, KPI card, DataTable, chart) siap dipakai. |
| **Fase 1: True MVP (Multi-Sekolah, News & LMS)** | 6 Minggu | Manajemen Sekolah/Kelas + Import CSV, `GM-NEWS` (CMS + SEO + Events), `GM-LEARN` (Course, Modul, Lesson YouTube Embed & PDF, `lesson_progress`, Kuis dasar, Tugas & Rubrik, Forum Q&A), Dashboard Admin/Sekolah/Mentor/Siswa. | Pilot perdana dengan 1–3 sekolah mitra dapat berjalan penuh (*go-live* awal). |
| **Fase 2: CBT High-Concurrency & E-Sertifikat** | 4 Minggu | Bank Soal independen (6 tipe soal), `GM-EXAM` dengan Axum WebSocket Timer, *offline auto-save*, *Anti-Cheat Engine*, analitik kompetensi, dan E-Sertifikat PDF + QR Verification publik. | Lulus *load test* k6 ≥ 1.000 koneksi CBT serentak & *security test* manipulasi waktu. |
| **Fase 3: Career (Dual-Track) & Inspire** | 5 Minggu | `GM-CAREER` Sub-modul 1 (Asesmen tervalidasi + Advisor Panel) & Sub-modul 2 (Alumni Showcase *opt-in*, Portofolio, Panel Recruiter, Job Board), serta `GM-INSPIRE` (Quote, Kisah Sukses YouTube, Tantangan, Badge, Moderasi). | Instrumen karier tervalidasi beroperasi; gerbang privasi *opt-in* alumni lolos uji audit. |
| **Fase 4: AI Engine & Optimasi Skala** | 4 Minggu | `AI Service Gateway` (PII Filter, Quota Redis), `pgvector` RAG untuk **GEN-Bot** (SSE streaming), **AI Essay Rubric Assistant** (Loco Worker), UAT menyeluruh, *penetration testing*, dan rilis penuh v1.0. | Biaya & latensi AI terkendali; nol kebocoran PII ke LLM; seluruh sistem terpantau di Sentry/Grafana. |

> **Catatan Paralelisasi:** Validasi instrumen asesmen karier oleh *Career Assessment Specialist* dan penyiapan konten video YouTube oleh *Content Specialist* wajib dimulai sejak **Fase 0/1** agar siap terintegrasi tanpa menghambat jadwal pengembangan di Fase 1 dan Fase 3.

### 12.2 Komposisi Tim yang Disarankan
Untuk proyek berbasis **Next.js + Rust (Loco.rs)**, tim inti yang ramping dan efektif terdiri dari:
1. **Product Owner / Project Manager** (1 orang) — Visi produk, prioritas backlog, koordinasi sekolah & mitra industri.
2. **UI/UX Designer** (1 orang) — *Design system* sesuai logo, *user flow*, prototipe mobile-first.
3. **Frontend Engineer — Next.js/TypeScript** (1–2 orang) — Public web, LMS + YouTube player, antarmuka CBT, dashboard dengan Redux Toolkit, TanStack Table, dan TanStack Charts.
4. **Backend Engineer — Rust (Loco.rs / Axum / SeaORM)** (1–2 orang) — REST API, WebSocket CBT, RBAC/SchoolScope, Workers, AI Gateway.
5. **QA & DevOps Engineer** (1 orang, dapat digabung di tahap awal) — CI/CD, Docker, *load testing* CBT, *security testing*.
6. **Subject Matter Experts (Non-Engineering):** *Content Specialist* (kurikulum & publikasi video YouTube) dan *Career Assessment Specialist* (validasi instrumen asesmen).

---
*Akhir Dokumen — GENMATIKA Master Blueprint v2.1 (`DOC-BP-GENMATIKA-002`)*
