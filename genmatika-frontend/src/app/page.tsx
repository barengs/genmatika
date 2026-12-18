import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Newspaper,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const FEATURES = [
  {
    icon: Newspaper,
    title: "GM-NEWS — Tech & AI Hub",
    desc: "Portal literasi digital, berita AI terkurasi, agenda bootcamp, dan informasi beasiswa nasional berstandar SEO.",
    color: "text-[#1688D4] bg-[#1688D4]/10",
  },
  {
    icon: BookOpen,
    title: "GM-LEARN — Competency LMS",
    desc: "Kurikulum terstruktur AI Literacy, Prompt Engineering, Coding & Data dengan YouTube Player terintegrasi dan rubrik proyek.",
    color: "text-[#159B79] bg-[#159B79]/10",
  },
  {
    icon: ClipboardCheck,
    title: "GM-EXAM — CBT High-Concurrency",
    desc: "Ujian berbasis komputer 6 tipe soal, timer server-side WebSocket, auto-save offline, dan Anti-Cheat berjenjang.",
    color: "text-[#FF9418] bg-[#FF9418]/12",
  },
  {
    icon: Briefcase,
    title: "GM-CAREER — Dual-Track Talent",
    desc: "Asesmen minat-bakat privat untuk siswa serta Alumni Showcase opt-in & Job Board untuk mitra industri.",
    color: "text-[#7546B8] bg-[#7546B8]/10",
  },
  {
    icon: Sparkles,
    title: "GM-INSPIRE — Gamifikasi Sehat",
    desc: "Daily quote, kisah sukses praktisi AI/TIK, tantangan mingguan, jurnal refleksi, dan sistem badge pencapaian.",
    color: "text-[#0B2857] bg-[#0B2857]/10",
  },
  {
    icon: Bot,
    title: "GEN-Bot — AI Learning Gateway",
    desc: "Asisten belajar berbasis RAG, bantuan rubrik esai mentor, serta filter PII ketat tanpa kebocoran data pribadi.",
    color: "text-[#0099CC] bg-[#00D4FF]/15",
  },
  {
    icon: Building2,
    title: "Multi-Sekolah Single-Tenant",
    desc: "Satu platform terpadu untuk ratusan SMA/SMK/MA dengan isolasi data SchoolScope ketat dan kode gabung kelas.",
    color: "text-[#159B79] bg-[#159B79]/10",
  },
  {
    icon: Award,
    title: "E-Sertifikat + QR Verifikasi",
    desc: "Penerbitan sertifikat kompetensi otomatis ber-QR Code yang dapat diverifikasi publik oleh kampus maupun industri.",
    color: "text-[#FF9418] bg-[#FF9418]/12",
  },
  {
    icon: ShieldCheck,
    title: "Kepatuhan UU PDP & Anak",
    desc: "Persetujuan privasi tercatat, perlindungan data pelajar di bawah 18 tahun, dan gerbang opt-in alumni yang transparan.",
    color: "text-[#7546B8] bg-[#7546B8]/10",
  },
];

const FAQS = [
  {
    q: "Apakah sekolah dapat mengelola kelas dan siswanya sendiri di GENMATIKA?",
    a: "Ya. GENMATIKA memakai arsitektur Single-Tenant Multi-Sekolah dengan isolasi SchoolScope. Setiap School Admin dan Mentor hanya dapat melihat dan mengelola data siswa serta kelas di sekolahnya sendiri.",
  },
  {
    q: "Bagaimana keamanan data siswa SMA/SMK yang berusia di bawah 18 tahun?",
    a: "Profil siswa aktif, nilai ujian, dan hasil asesmen karier bersifat 100% privat dan tidak pernah muncul di direktori publik atau recruiter. Hanya alumni terverifikasi yang melakukan opt-in eksplisit yang dapat tampil di Alumni Showcase.",
  },
  {
    q: "Apakah ujian CBT tetap aman jika koneksi internet siswa sempat terputus?",
    a: "Benar. Jawaban disimpan lokal secara optimistik melalui Redux Toolkit offline buffer dan disinkronkan otomatis saat jaringan pulih, sementara batas waktu ujian dikontrol penuh oleh server Rust via WebSocket.",
  },
  {
    q: "Bagaimana cara sekolah mitra bergabung dengan GENMATIKA?",
    a: "Admin sekolah dapat mendaftar melalui tim pengelola GENMATIKA untuk mendapatkan akun School Admin, lalu mengimpor siswa via CSV atau membagikan Kode Gabung Kelas.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-[#0B2857]">
      {/* Navbar (Velzon Landing Pattern) */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/images/logo-genmatika.png"
              alt="Logo GENMATIKA"
              className="h-10 w-10 object-contain"
            />
            <div>
              <span className="font-[family-name:var(--font-poppins)] text-lg font-extrabold tracking-tight text-[#0B2857]">
                GEN<span className="text-[#1688D4]">M</span>
                <span className="text-[#FF9418]">A</span>TIKA
              </span>
              <span className="block text-[10px] font-medium text-slate-500">
                Generasi Terampil AI & TIK
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#fitur" className="hover:text-[#1688D4]">
              Fitur
            </a>
            <a href="#showcase" className="hover:text-[#1688D4]">
              Arsitektur
            </a>
            <a href="#alur" className="hover:text-[#1688D4]">
              Alur Belajar
            </a>
            <a href="#faq" className="hover:text-[#1688D4]">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Masuk</Link>
            </Button>
            <Button variant="cta" size="sm" asChild>
              <Link href="/register">Daftar Gratis</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#F4F7FA] via-white to-white pt-16 pb-20 sm:pt-24">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[760px] -translate-x-1/2 rounded-full bg-gradient-to-r from-[#00D4FF]/15 via-[#1688D4]/15 to-[#7546B8]/15 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <div className="genmatika-gradient mx-auto mb-6 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold text-white shadow-sm">
            <Sparkles className="h-3.5 w-3.5" />
            Cakap Digital, Cerdas Ber-AI, Kreatif, dan Berdaya Saing
          </div>

          <h1 className="mx-auto max-w-4xl text-3xl leading-tight font-extrabold tracking-tight text-[#0B2857] sm:text-5xl lg:text-[54px]">
            Ekosistem Digital Terpadu untuk{" "}
            <span className="genmatika-gradient-text">Generasi Terampil AI & TIK</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Satukan pembelajaran berbasis proyek, ujian CBT berkinerja tinggi, pemetaan potensi
            karier, dan jejaring talenta alumni dalam satu platform aman untuk SMA/SMK/MA &
            pelajar Indonesia.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Button variant="cta" size="lg" asChild>
              <Link href="/register">
                Mulai Belajar Sekarang
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button variant="default" size="lg" asChild>
              <Link href="/dashboard">
                <Play className="h-4 w-4 fill-current" />
                Buka Dashboard
              </Link>
            </Button>
          </div>

          {/* Dashboard Preview Mockup (Velzon Hero Showcase Pattern) */}
          <div className="mx-auto mt-14 max-w-5xl">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl shadow-[#0B2857]/10">
              {/* Browser Chrome */}
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                </div>
                <div className="rounded-md bg-white px-4 py-1 text-[11px] font-medium text-slate-500 shadow-2xs">
                  app.genmatika.id/dashboard
                </div>
                <Badge variant="success" className="text-[10px]">
                  Live Rust API
                </Badge>
              </div>

              {/* Simulated GENMATIKA Shell Preview */}
              <div className="grid grid-cols-12 text-left">
                <div className="col-span-3 hidden bg-[#0B2857] p-4 text-white sm:block">
                  <div className="mb-4 text-xs font-bold tracking-wider text-[#00D4FF]">
                    GENMATIKA SHELL
                  </div>
                  <div className="space-y-2 text-xs text-slate-300">
                    <div className="rounded-md bg-[#1688D4] px-2.5 py-1.5 font-semibold text-white">
                      Dashboard Utama
                    </div>
                    <div className="px-2.5 py-1">GM-LEARN (LMS)</div>
                    <div className="px-2.5 py-1">GM-EXAM (CBT)</div>
                    <div className="px-2.5 py-1">GM-CAREER</div>
                    <div className="px-2.5 py-1">Sekolah Mitra</div>
                  </div>
                </div>
                <div className="col-span-12 bg-[#F4F7FA] p-5 sm:col-span-9">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: "Siswa Aktif", val: "12.480", delta: "+16.2%" },
                      { label: "Ujian CBT", val: "3.894", delta: "+12.8%" },
                      { label: "Sekolah Mitra", val: "148", delta: "+29.1%" },
                      { label: "E-Sertifikat", val: "8.240", delta: "+18.5%" },
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-lg border border-slate-200 bg-white p-3">
                        <div className="text-[10px] font-semibold uppercase text-slate-400">
                          {stat.label}
                        </div>
                        <div className="mt-1 text-lg font-bold text-[#0B2857]">{stat.val}</div>
                        <div className="text-[10px] font-semibold text-[#159B79]">{stat.delta}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 grid grid-cols-12 gap-3">
                    <div className="col-span-8 rounded-lg border border-slate-200 bg-white p-4">
                      <div className="mb-3 flex items-center justify-between text-xs font-semibold text-[#0B2857]">
                        <span>Tren Enrollment & Kelulusan CBT</span>
                        <span className="text-[10px] text-[#1688D4]">TanStack Charts</span>
                      </div>
                      <div className="flex h-28 items-end gap-2">
                        {[55, 72, 60, 88, 70, 78, 62, 74, 92, 82, 95, 100].map((h, i) => (
                          <div key={i} className="flex-1 rounded-t bg-[#159B79]/85" style={{ height: `${h}%` }} />
                        ))}
                      </div>
                    </div>
                    <div className="col-span-4 rounded-lg border border-slate-200 bg-white p-4">
                      <div className="mb-2 text-xs font-semibold text-[#0B2857]">Sebaran Wilayah</div>
                      <div className="space-y-2 text-[11px]">
                        {[
                          { name: "Jawa Barat", pct: 85 },
                          { name: "DKI Jakarta", pct: 72 },
                          { name: "Jawa Timur", pct: 64 },
                          { name: "DI Yogyakarta", pct: 52 },
                        ].map((r) => (
                          <div key={r.name}>
                            <div className="flex justify-between text-slate-600">
                              <span>{r.name}</span>
                              <span>{r.pct}%</span>
                            </div>
                            <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-[#1688D4]"
                                style={{ width: `${r.pct}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trusted By Partner Schools */}
      <section className="border-y border-slate-100 bg-white py-10">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            Dirancang untuk Sekolah Mitra & Ekosistem Pendidikan Indonesia
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-sm font-bold text-slate-400">
            <span>SMAN 1 Nusantara</span>
            <span>SMK Telkom Digital</span>
            <span>MAN Insan Cendekia</span>
            <span>SMAN 3 Cendekia</span>
            <span>SMK Informatika</span>
          </div>
        </div>
      </section>

      {/* 3x3 Feature Grid */}
      <section id="fitur" className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="info" className="mb-3">
              Lima Modul Utama + AI Gateway
            </Badge>
            <h2 className="text-2xl font-bold tracking-tight text-[#0B2857] sm:text-3xl">
              Satu Platform Lengkap dari Literasi hingga Penyaluran Karier
            </h2>
            <p className="mt-3 text-sm text-slate-600 sm:text-base">
              Setiap modul saling terhubung dalam satu identitas portabel—siswa membawa seluruh
              riwayat belajar, nilai kompetensi, dan e-sertifikat hingga menjadi alumni.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="velzon-card p-6 transition-all hover:-translate-y-1"
                >
                  <div
                    className={`mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl ${feat.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#0B2857]">{feat.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{feat.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Product Showcase */}
      <section id="showcase" className="bg-[#F4F7FA] py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <Badge variant="orange" className="mb-3">
              Arsitektur Modern v2.1
            </Badge>
            <h2 className="text-2xl font-bold tracking-tight text-[#0B2857] sm:text-3xl">
              Performa Ekstrem Rust Backend + Interaktivitas Frontend Terstandar
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
              Backend modular monolith menggunakan <strong>Rust (Loco.rs / Axum + SeaORM)</strong>{" "}
              untuk menangani ribuan sesi ujian CBT serentak, dipadukan dengan frontend{" "}
              <strong>Next.js + Redux Toolkit + TanStack Table & Charts</strong>.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-700">
              {[
                "Isolasi Multi-Sekolah otomatis via Axum SchoolScope Extractor (Anti-IDOR)",
                "Video pembelajaran efisien berbasis YouTube IFrame Player API terpublikasi",
                "OpenAPI 3.1 Swagger otomatis langsung dari struct Rust (utoipa)",
                "State management terpusat RTK Query + offline buffer CBT",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#159B79]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-[#0B2857] p-6 font-mono text-xs text-slate-200 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <span className="text-[#00D4FF]">genmatika-stack.blueprint.v2.1</span>
              <span className="rounded bg-[#159B79]/20 px-2 py-0.5 text-[#34D399]">
                100% Type-Safe
              </span>
            </div>
            <pre className="overflow-x-auto leading-relaxed">
{`Frontend  : Next.js App Router + TypeScript
State     : Redux Toolkit (RTK + RTK Query)
Tables    : TanStack Table v8 (Server-Side)
Charts    : TanStack Charts (Cartesian & Polar)
UI System : Tailwind CSS + shadcn/ui (AdminLTE/Velzon)

Backend   : Rust — Loco.rs (Axum + Tokio + SeaORM)
Database  : PostgreSQL + pgvector (RAG AI)
Security  : Argon2id + HttpOnly JWT + SchoolScope
API Spec  : OpenAPI 3.1 (/swagger-ui)`}
            </pre>
          </div>
        </div>
      </section>

      {/* Navy CTA Banner */}
      <section className="bg-[#0B2857] py-14 text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 text-center sm:px-6 lg:flex-row lg:px-8 lg:text-left">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">
              Siap Memulai Transformasi Digital Sekolah Anda?
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Coba dashboard interaktif GENMATIKA dengan akun demo Super Admin, School Admin, atau
              Siswa sekarang juga.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="cta" size="lg" asChild>
              <Link href="/login">Masuk ke Dashboard</Link>
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="border-white/25 bg-white/10 text-white hover:bg-white/20"
              asChild
            >
              <a href="/swagger-ui/" target="_blank" rel="noreferrer">
                Buka OpenAPI Swagger
              </a>
            </Button>
          </div>
        </div>
      </section>

      {/* Statistics & Process */}
      <section id="alur" className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-6 rounded-2xl border border-slate-200 bg-[#F4F7FA] p-8 text-center lg:grid-cols-4">
            {[
              { value: "11 Role", label: "Granular Multi-Role RBAC" },
              { value: "5 Modul", label: "News, Learn, Exam, Career, Inspire" },
              { value: "1.000+", label: "Target Concurrency CBT Serentak" },
              { value: "UU PDP", label: "Privacy & Perlindungan Anak" },
            ].map((s) => (
              <div key={s.label}>
                <div className="font-[family-name:var(--font-poppins)] text-2xl font-extrabold text-[#0B2857] sm:text-3xl">
                  {s.value}
                </div>
                <div className="mt-1 text-xs font-medium text-slate-500">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="mt-16 text-center">
            <h2 className="text-2xl font-bold text-[#0B2857] sm:text-3xl">
              Alur Pengembangan Talenta GENMATIKA
            </h2>
            <div className="mt-10 grid gap-8 md:grid-cols-3">
              {[
                {
                  step: "01",
                  icon: Users,
                  title: "Daftar & Gabung Kelas",
                  desc: "Siswa bergabung melalui kode kelas sekolah atau pendaftaran mandiri dengan persetujuan UU PDP.",
                },
                {
                  step: "02",
                  icon: BookOpen,
                  title: "Belajar Proyek & Ujian CBT",
                  desc: "Ikuti jalur belajar AI & TIK, bimbingan mentor, GEN-Bot AI, serta evaluasi ujian CBT anti-cheat.",
                },
                {
                  step: "03",
                  icon: Lock,
                  title: "E-Sertifikat & Karier",
                  desc: "Dapatkan sertifikat QR terverifikasi, pemetaan karier, dan peluang magang/kerja alumni opt-in.",
                },
              ].map((p) => {
                const Icon = p.icon;
                return (
                  <div key={p.step} className="velzon-card p-6 text-center">
                    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#1688D4]/10 text-[#1688D4]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="text-xs font-bold text-[#FF9418]">LANGKAH {p.step}</div>
                    <h3 className="mt-1 text-base font-bold text-[#0B2857]">{p.title}</h3>
                    <p className="mt-2 text-sm text-slate-600">{p.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="bg-[#F4F7FA] py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-[#0B2857] sm:text-3xl">
              Pertanyaan yang Sering Diajukan
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Informasi utama mengenai tata kelola sekolah, ujian CBT, dan privasi data.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {FAQS.map((item) => (
              <div key={item.q} className="velzon-card p-5">
                <h3 className="text-sm font-bold text-[#0B2857]">{item.q}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0B2857] py-12 text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:px-6 md:flex-row lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white p-1">
              <img
                src="/images/logo-genmatika.png"
                alt="Logo GENMATIKA"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <div className="font-[family-name:var(--font-poppins)] text-base font-bold text-white">
                GENMATIKA
              </div>
              <div className="text-xs text-slate-400">
                Generasi Terampil AI & TIK — Cakap Digital, Cerdas Ber-AI
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <Link href="/login" className="hover:text-white">
              Masuk
            </Link>
            <Link href="/register" className="hover:text-white">
              Daftar
            </Link>
            <Link href="/dashboard" className="hover:text-white">
              Dashboard
            </Link>
            <a href="/swagger-ui/" target="_blank" rel="noreferrer" className="hover:text-white">
              API Docs
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
