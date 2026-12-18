"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Loader2,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useVerifyCertificatePublicQuery } from "@/store/api/baseApi";
import type { PublicCertificateVerification } from "@/lib/types";
import { formatDateTimeId, formatScore } from "@/components/exam/examUtils";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function PublicCertificateVerifyPage() {
  const params = useParams<{ code: string }>();
  const code = safeDecode(params.code ?? "");
  const { data, isLoading, isError, isFetching, refetch } =
    useVerifyCertificatePublicQuery(code, { skip: !code, refetchOnMountOrArgChange: true });
  const certificate = data?.data;

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F7FA]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/images/logo-genmatika.png"
              alt="Logo GENMATIKA"
              className="h-8 w-8 object-contain"
            />
            <span className="font-[family-name:var(--font-poppins)] text-base font-bold text-[#0B2857]">
              GENMATIKA <span className="text-[#1688D4]">VERIFY</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/verify">
                <Search className="h-4 w-4" /> Verifikasi Lain
              </Link>
            </Button>
            <Button variant="cta" size="sm" asChild>
              <Link href="/">Beranda</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        {isLoading ? (
          <Card className="p-8">
            <div className="flex flex-col items-center gap-3 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#1688D4]" />
              <p className="text-sm font-medium text-slate-600">
                Memeriksa keaslian sertifikat...
              </p>
            </div>
            <div className="mx-auto mt-6 max-w-xl space-y-3">
              <Skeleton className="mx-auto h-6 w-48" />
              <Skeleton className="mx-auto h-9 w-3/4" />
              <Skeleton className="h-28 w-full" />
            </div>
          </Card>
        ) : isError || !certificate ? (
          <NotFoundCard code={code} onRetry={() => void refetch()} retrying={isFetching} />
        ) : (
          <CertificateVerification certificate={certificate} />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="mx-auto max-w-4xl px-4 text-center text-xs text-slate-500 sm:px-6">
          Halaman verifikasi publik resmi GENMATIKA — Generasi Terampil AI &amp; TIK. Keaslian
          sertifikat dapat dipastikan melalui kode verifikasi dan QR Code.
        </div>
      </footer>
    </div>
  );
}

function NotFoundCard({
  code,
  onRetry,
  retrying,
}: {
  code: string;
  onRetry: () => void;
  retrying: boolean;
}) {
  const router = useRouter();
  const [nextCode, setNextCode] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nextCode.trim();
    if (trimmed) router.push(`/verify/${encodeURIComponent(trimmed)}`);
  };

  return (
    <Card className="overflow-hidden">
      <div className="h-1.5 w-full bg-gradient-to-r from-slate-700 to-slate-400" />
      <CardContent className="p-8 text-center sm:p-10">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
          <XCircle className="h-9 w-9" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold text-[#0B2857] sm:text-2xl">
          Sertifikat Tidak Ditemukan
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
          Kode verifikasi{" "}
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
            {code || "—"}
          </span>{" "}
          tidak terdaftar dalam basis data GENMATIKA. Periksa kembali penulisan kode pada dokumen
          atau pindai ulang QR Code.
        </p>
        <div className="mx-auto mt-6 max-w-md">
          <VerifyAnotherForm value={nextCode} onChange={setNextCode} onSubmit={handleSearch} />
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button variant="outline" size="sm" onClick={onRetry} disabled={retrying}>
            {retrying ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            Coba Lagi
          </Button>
          <Button variant="cta" size="sm" asChild>
            <Link href="/">
              <ArrowLeft className="h-4 w-4" /> Kembali ke Beranda
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function CertificateVerification({
  certificate,
}: {
  certificate: PublicCertificateVerification;
}) {
  const router = useRouter();
  const [nextCode, setNextCode] = useState("");
  const valid = certificate.valid && !certificate.revoked;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nextCode.trim();
    if (trimmed) router.push(`/verify/${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="space-y-5">
      {valid ? (
        <Card className="overflow-hidden">
          <div className="h-2 w-full bg-gradient-to-r from-[#0B2857] via-[#1688D4] to-[#00D4FF]" />
          <CardContent className="p-6 sm:p-8">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-[#159B79] ring-8 ring-emerald-50/60">
                <BadgeCheck className="h-9 w-9" />
              </div>
              <Badge variant="success" className="gap-1.5 px-3 py-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Sertifikat Valid &amp; Terverifikasi
              </Badge>
              <h1 className="text-xl font-extrabold leading-snug text-[#0B2857] sm:text-2xl">
                {certificate.title}
              </h1>
              {certificate.description && (
                <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
                  {certificate.description}
                </p>
              )}
            </div>

            <CertificateDetailGrid certificate={certificate} />
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="h-2 w-full bg-gradient-to-r from-[#7F1D1D] to-[#DC2626]" />
          <CardContent className="p-6 sm:p-8">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-[#DC2626] ring-8 ring-red-50/60">
                <ShieldAlert className="h-9 w-9" />
              </div>
              <Badge variant="danger" className="gap-1.5 px-3 py-1">
                <XCircle className="h-3.5 w-3.5" /> Sertifikat Dicabut / Tidak Berlaku
              </Badge>
              <h1 className="text-xl font-extrabold leading-snug text-[#0B2857] sm:text-2xl">
                {certificate.title}
              </h1>
              <p className="max-w-2xl rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs leading-relaxed text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200">
                Sertifikat ini telah dicabut
                {certificate.revoked_at
                  ? ` pada ${formatDateTimeId(certificate.revoked_at)}`
                  : ""}
                . Dokumen dengan nomor{" "}
                <span className="font-mono font-semibold">{certificate.certificate_number}</span>{" "}
                tidak lagi berlaku sebagai bukti kompetensi resmi.
              </p>
            </div>

            <CertificateDetailGrid certificate={certificate} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-6">
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-bold text-[#0B2857]">Verifikasi Keaslian Dokumen</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Pindai QR Code di samping atau unduh berkas PDF resmi. Halaman ini bersifat publik
                dan dapat dipakai sekolah, kampus, maupun industri untuk memvalidasi sertifikat.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {valid && (
                <Button variant="cta" size="sm" asChild>
                  <a href={certificate.pdf_url} target="_blank" rel="noreferrer">
                    <Download className="h-4 w-4" /> Unduh PDF Sertifikat
                  </a>
                </Button>
              )}
              <Button variant="outline" size="sm" asChild>
                <a
                  href={certificate.verification_url}
                  target="_blank"
                  rel="noreferrer"
                  title={certificate.verification_url}
                >
                  <ExternalLink className="h-4 w-4" /> Tautan Verifikasi
                </a>
              </Button>
            </div>
            <VerifyAnotherForm
              value={nextCode}
              onChange={setNextCode}
              onSubmit={handleSearch}
              placeholder="Periksa kode verifikasi lain..."
            />
          </div>

          <div className="flex flex-col items-center gap-2">
            <div className="flex h-44 w-44 items-center justify-center rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              {certificate.qr_svg_url ? (
                <img
                  src={certificate.qr_svg_url}
                  alt={`QR verifikasi ${certificate.verification_code}`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <QrCode className="h-24 w-24 text-slate-300" />
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <QrCode className="h-3 w-3" /> Pindai untuk verifikasi
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function CertificateDetailGrid({
  certificate,
}: {
  certificate: PublicCertificateVerification;
}) {
  return (
    <>
      <div className="mt-6 grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm sm:grid-cols-2">
        <DetailRow
          icon={<User className="h-4 w-4 text-[#1688D4]" />}
          label="Penerima Sertifikat"
          value={certificate.holder_name}
          emphasize
        />
        <DetailRow
          icon={<FileText className="h-4 w-4 text-[#1688D4]" />}
          label="Nomor Sertifikat"
          value={certificate.certificate_number}
          mono
        />
        <DetailRow
          icon={<ShieldCheck className="h-4 w-4 text-[#1688D4]" />}
          label="Kode Verifikasi"
          value={certificate.verification_code}
          mono
          accent
        />
        <DetailRow
          icon={<Award className="h-4 w-4 text-[#D4A017]" />}
          label="Skor"
          value={
            certificate.score !== null && certificate.score !== undefined
              ? formatScore(certificate.score)
              : "—"
          }
        />
        {certificate.course_title && (
          <DetailRow
            icon={<GraduationCap className="h-4 w-4 text-[#1688D4]" />}
            label="Course"
            value={certificate.course_title}
          />
        )}
        {certificate.exam_title && (
          <DetailRow
            icon={<BadgeCheck className="h-4 w-4 text-[#1688D4]" />}
            label="Paket Ujian"
            value={certificate.exam_title}
          />
        )}
        <DetailRow
          icon={<CalendarDays className="h-4 w-4 text-[#1688D4]" />}
          label="Tanggal Terbit"
          value={formatDateTimeId(certificate.issued_at)}
        />
        {certificate.revoked_at && (
          <DetailRow
            icon={<AlertTriangle className="h-4 w-4 text-[#DC2626]" />}
            label="Tanggal Dicabut"
            value={formatDateTimeId(certificate.revoked_at)}
            danger
          />
        )}
        <DetailRow
          icon={<ShieldCheck className="h-4 w-4 text-[#159B79]" />}
          label="Diterbitkan Oleh"
          value={certificate.issuer}
          className="sm:col-span-2"
        />
      </div>
    </>
  );
}

function DetailRow({
  icon,
  label,
  value,
  mono,
  accent,
  emphasize,
  danger,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  mono?: boolean;
  accent?: boolean;
  emphasize?: boolean;
  danger?: boolean;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 ${className ?? ""}`}>
      <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
        {icon}
        {label}
      </div>
      <div
        className={`mt-1 break-words ${
          mono ? "font-mono text-xs" : "text-sm"
        } ${emphasize ? "font-bold text-[#0B2857]" : ""} ${
          accent ? "font-semibold text-[#1688D4]" : ""
        } ${danger ? "font-semibold text-red-700 dark:text-red-300" : ""} ${
          !emphasize && !accent && !danger ? "text-slate-800" : ""
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function VerifyAnotherForm({
  value,
  onChange,
  onSubmit,
  placeholder = "Masukkan kode verifikasi sertifikat...",
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  placeholder?: string;
}) {
  return (
    <form onSubmit={onSubmit} className="flex gap-2">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Kode verifikasi sertifikat"
        className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-[#1688D4] focus:outline-none"
      />
      <Button type="submit" variant="default" size="sm" disabled={!value.trim()}>
        <Search className="h-4 w-4" /> Periksa
      </Button>
    </form>
  );
}
