"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  Ban,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useGetCertificatesQuery,
  useGetCoursesQuery,
  useGetExamsQuery,
  useGetUsersQuery,
  useIssueCertificateMutation,
  useRevokeCertificateMutation,
} from "@/store/api/baseApi";
import { useAppSelector } from "@/store";
import type { CertificateItem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import { formatDateTimeId, formatScore, hasAnyRole } from "./examUtils";

interface CertificatesPanelProps {
  canManage: boolean;
}

export function CertificatesPanel({ canManage }: CertificatesPanelProps) {
  const user = useAppSelector((s) => s.auth.user);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data, isLoading, isFetching, isError, error: queryError, refetch } = useGetCertificatesQuery({
    page,
    per_page: 9,
    search,
    status: statusFilter,
    all: canManage ? true : undefined,
  });

  const certificates = data?.data ?? [];
  const meta = data?.meta;

  const [panelMessage, setPanelMessage] = useState<string | null>(null);
  const [qrCertificate, setQrCertificate] = useState<CertificateItem | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<CertificateItem | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [revokeCertificate, { isLoading: revoking }] = useRevokeCertificateMutation();

  const [issueOpen, setIssueOpen] = useState(false);
  const [issueSuccess, setIssueSuccess] = useState<string | null>(null);

  const openIssueDialog = () => {
    setIssueSuccess(null);
    setIssueOpen(true);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      notify.success("Kode verifikasi berhasil disalin.");
    } catch (err) {
      notify.error(getApiErrorMessage(err, "Gagal menyalin kode verifikasi."));
    }
  };

  const handleCopyLink = async (code: string) => {
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      await navigator.clipboard.writeText(`${origin}/verify/${encodeURIComponent(code)}`);
      notify.success("Tautan verifikasi publik berhasil disalin.");
    } catch (err) {
      notify.error(getApiErrorMessage(err, "Gagal menyalin tautan verifikasi."));
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevokeError(null);
    try {
      const res = await revokeCertificate(revokeTarget.id).unwrap();
      const msg = `Sertifikat ${res.data?.certificate_number ?? revokeTarget.certificate_number} berhasil dicabut.`;
      setPanelMessage(msg);
      notify.success(msg);
      setRevokeTarget(null);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal mencabut sertifikat. Silakan coba lagi.");
      setRevokeError(msg);
      notify.error(msg);
    }
  };

  const canListUsers = hasAnyRole(user, ["super_admin", "admin", "school_admin", "mentor"]);

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                canManage
                  ? "Cari nomor sertifikat, kode verifikasi, judul, atau nama peserta..."
                  : "Cari nomor sertifikat, kode verifikasi, atau judul..."
              }
              className="pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="all">Semua Status</option>
            <option value="valid">Aktif / Valid</option>
            <option value="revoked">Dicabut</option>
          </select>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Muat Ulang
          </Button>
          {canManage && (
            <Button variant="cta" size="sm" onClick={openIssueDialog}>
              <Plus className="h-4 w-4" /> Terbitkan Manual
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
        <ShieldCheck className="h-4 w-4 text-[#159B79]" />
        {canManage ? (
          <span>
            Menampilkan seluruh sertifikat lintas peserta. Verifikasi publik tersedia di halaman{" "}
            <span className="font-mono">/verify/&#123;kode&#125;</span>.
          </span>
        ) : (
          <span>
            Menampilkan e-sertifikat milik akun Anda. Setiap sertifikat dilengkapi QR verifikasi
            publik dan berkas PDF.
          </span>
        )}
      </div>

      {panelMessage && (
        <div className="flex items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-[var(--text-primary)] dark:bg-slate-900/50">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#159B79]" />
          <span className="flex-1">{panelMessage}</span>
          <button
            type="button"
            aria-label="Tutup pesan"
            onClick={() => setPanelMessage(null)}
            className="rounded p-0.5 text-[var(--text-muted)] hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <XCircle className="h-4 w-4" />
          </button>
        </div>
      )}

      {isError && (
        <div className="flex items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-red-700 dark:bg-slate-900/50 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
          <span>
            {getApiErrorMessage(
              queryError,
              "Gagal memuat daftar sertifikat. Coba muat ulang beberapa saat lagi.",
            )}
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="space-y-3 p-5">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-9 w-full" />
            </Card>
          ))}
        </div>
      ) : certificates.length === 0 ? (
        <Card className="p-10 text-center">
          <Award className="mx-auto h-12 w-12 text-[var(--text-muted)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">
            {canManage ? "Belum ada sertifikat terbit" : "Belum ada e-sertifikat"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--text-muted)]">
            {search || statusFilter !== "all"
              ? "Tidak ada sertifikat yang cocok dengan filter pencarian Anda."
              : canManage
                ? "Sertifikat akan terbit otomatis saat peserta lulus CBT atau menyelesaikan course, atau dapat diterbitkan manual."
                : "Selesaikan course atau lulus ujian CBT untuk memperoleh e-sertifikat ber-QR verifikasi."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {canManage && (
              <Button variant="cta" size="sm" onClick={openIssueDialog}>
                <Plus className="h-4 w-4" /> Terbitkan Sertifikat Manual
              </Button>
            )}
            {!canManage && (
              <Button variant="cta" size="sm" asChild>
                <Link href="/exam">
                  <GraduationCap className="h-4 w-4" /> Buka Katalog CBT
                </Link>
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {certificates.map((cert) => (
            <CertificateCard
              key={cert.id}
              certificate={cert}
              canManage={canManage}
              onShowQr={() => setQrCertificate(cert)}
              onCopyCode={() => void handleCopyCode(cert.verification_code)}
              onRequestRevoke={() => {
                setRevokeError(null);
                setRevokeTarget(cert);
              }}
            />
          ))}
        </div>
      )}

      {meta && meta.total_pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-xs text-[var(--text-muted)]">
            Halaman {meta.page} dari {meta.total_pages} • Total {meta.total} sertifikat
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Sebelumnya
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= meta.total_pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Berikutnya
            </Button>
          </div>
        </div>
      )}

      {/* QR Preview Dialog */}
      <Dialog open={Boolean(qrCertificate)} onOpenChange={(open) => !open && setQrCertificate(null)}>
        <DialogContent className="max-h-[94vh] max-w-md overflow-y-auto">
          {qrCertificate && (
            <>
              <DialogHeader>
                <DialogTitle>QR Verifikasi Publik</DialogTitle>
                <DialogDescription>
                  Pindai QR untuk membuka halaman verifikasi keaslian e-sertifikat GENMATIKA.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="mx-auto flex h-60 w-60 items-center justify-center rounded border border-[var(--border-subtle)] bg-white p-3 shadow-inner">
                  <img
                    src={qrCertificate.qr_svg_url}
                    alt={`QR verifikasi ${qrCertificate.verification_code}`}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs">
                  <div className="font-semibold text-[var(--text-primary)]">
                    {qrCertificate.title}
                  </div>
                  <div className="mt-1 text-[var(--text-secondary)]">
                    Penerima: <strong>{qrCertificate.user_name}</strong>
                  </div>
                  <div className="mt-1 text-[var(--text-muted)]">
                    No. Sertifikat:{" "}
                    <span className="font-mono text-[var(--text-secondary)]">
                      {qrCertificate.certificate_number}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[var(--text-muted)]">
                    <span>
                      Kode Verifikasi:{" "}
                      <span className="font-mono font-semibold text-[#1688D4]">
                        {qrCertificate.verification_code}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyLink(qrCertificate.verification_code)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#1688D4] hover:bg-slate-200/70 dark:hover:bg-slate-800"
                    >
                      <Copy className="h-3 w-3" /> Salin Tautan
                    </button>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button variant="cta" size="sm" className="flex-1" asChild>
                    <a href={qrCertificate.pdf_url} target="_blank" rel="noreferrer">
                      <Download className="h-4 w-4" /> Unduh PDF
                    </a>
                  </Button>
                  <Button variant="outline" size="sm" className="flex-1" asChild>
                    <Link
                      href={`/verify/${encodeURIComponent(qrCertificate.verification_code)}`}
                      target="_blank"
                    >
                      <ExternalLink className="h-4 w-4" /> Halaman Verifikasi
                    </Link>
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Revoke Confirm Dialog */}
      <Dialog open={Boolean(revokeTarget)} onOpenChange={(open) => !open && setRevokeTarget(null)}>
        <DialogContent className="max-w-md">
          {revokeTarget && (
            <>
              <DialogHeader>
                <DialogTitle>Cabut Sertifikat?</DialogTitle>
                <DialogDescription>
                  Sertifikat yang dicabut tidak lagi valid saat diverifikasi publik. Tindakan ini
                  tercatat pada waktu pencabutan.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3.5 text-xs text-[var(--text-primary)] dark:bg-slate-900/50">
                  <div className="font-bold">{revokeTarget.title}</div>
                  <div className="mt-1 text-[var(--text-secondary)]">Penerima: {revokeTarget.user_name}</div>
                  <div className="text-[var(--text-secondary)]">
                    Nomor:{" "}
                    <span className="font-mono">{revokeTarget.certificate_number}</span>
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    Kode Verifikasi:{" "}
                    <span className="font-mono">{revokeTarget.verification_code}</span>
                  </div>
                </div>
                {revokeError && (
                  <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-red-700 dark:bg-slate-900/50 dark:text-red-300">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                    <span>{revokeError}</span>
                  </div>
                )}
                <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <Button
                    variant="outline"
                    onClick={() => setRevokeTarget(null)}
                    disabled={revoking}
                  >
                    Batal
                  </Button>
                  <Button variant="destructive" onClick={() => void handleRevoke()} disabled={revoking}>
                    {revoking ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Ban className="h-4 w-4" />
                    )}
                    Ya, Cabut Sertifikat
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Manual Issue Dialog */}
      <Dialog open={issueOpen} onOpenChange={setIssueOpen}>
        <DialogContent className="max-h-[94vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Terbitkan E-Sertifikat Manual</DialogTitle>
            <DialogDescription>
              Pilih peserta dan kaitkan ke course atau paket ujian. Sertifikat ber-QR dan PDF dibuat
              otomatis oleh server.
            </DialogDescription>
          </DialogHeader>
          <IssueCertificateForm
            canListUsers={canListUsers}
            existingSuccess={issueSuccess}
            onCancel={() => setIssueOpen(false)}
            onIssued={(message) => {
              setIssueSuccess(message);
              setPanelMessage(message);
              setIssueOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CertificateCard({
  certificate,
  canManage,
  onShowQr,
  onCopyCode,
  onRequestRevoke,
}: {
  certificate: CertificateItem;
  canManage: boolean;
  onShowQr: () => void;
  onCopyCode: () => void;
  onRequestRevoke: () => void;
}) {
  return (
    <Card className="flex flex-col overflow-hidden">
      <CardContent className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={certificate.is_valid ? "success" : "danger"}>
              {certificate.is_valid ? (
                <>
                  <BadgeCheck className="mr-1 h-3 w-3" /> Valid
                </>
              ) : (
                <>
                  <ShieldAlert className="mr-1 h-3 w-3" /> Dicabut
                </>
              )}
            </Badge>
            <Badge variant="outline" className="font-mono">
              {certificate.certificate_number}
            </Badge>
          </div>
          <button
            type="button"
            onClick={onShowQr}
            title="Lihat QR verifikasi"
            className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-[var(--border-subtle)] bg-white p-1 transition-transform hover:scale-105"
          >
            <img
              src={certificate.qr_svg_url}
              alt={`QR ${certificate.verification_code}`}
              className="h-full w-full object-contain"
            />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2 text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
          <Award className="h-3.5 w-3.5 text-[#D4A017]" /> E-Sertifikat Kompetensi
        </div>
        <h3 className="mt-1 text-base leading-snug font-bold text-[var(--text-primary)]">
          {certificate.title}
        </h3>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
          {certificate.description || "Sertifikat kompetensi resmi GENMATIKA."}
        </p>

        <div className="mt-3 space-y-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">Penerima</span>
            <span className="max-w-[65%] truncate text-right font-semibold text-[var(--text-primary)]">
              {certificate.user_name}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">Kode Verifikasi</span>
            <span className="inline-flex items-center gap-1">
              <Link
                href={`/verify/${encodeURIComponent(certificate.verification_code)}`}
                target="_blank"
                className="font-mono text-[11px] font-semibold text-[#1688D4] hover:underline"
              >
                {certificate.verification_code}
              </Link>
              <button
                type="button"
                onClick={onCopyCode}
                title="Salin kode verifikasi"
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-slate-200/70 hover:text-[var(--text-primary)] dark:hover:bg-slate-800"
              >
                <Copy className="h-3 w-3" />
              </button>
            </span>
          </div>
          {certificate.course_title && (
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-[var(--text-muted)]">Course</span>
              <span className="max-w-[65%] truncate text-right text-[var(--text-secondary)]">
                {certificate.course_title}
              </span>
            </div>
          )}
          {certificate.exam_title && (
            <div className="flex items-center justify-between gap-2">
              <span className="shrink-0 text-[var(--text-muted)]">Ujian</span>
              <span className="max-w-[65%] truncate text-right text-[var(--text-secondary)]">
                {certificate.exam_title}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">Skor</span>
            <span className="font-semibold text-[var(--text-primary)]">
              {certificate.score !== null && certificate.score !== undefined
                ? formatScore(certificate.score)
                : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
              <CalendarDays className="h-3 w-3" /> Terbit
            </span>
            <span className="text-[var(--text-secondary)]">
              {formatDateTimeId(certificate.issued_at)}
            </span>
          </div>
          {certificate.revoked_at && (
            <div className="flex items-center justify-between gap-2 text-red-600 dark:text-red-300">
              <span className="text-[var(--text-muted)]">Dicabut</span>
              <span>{formatDateTimeId(certificate.revoked_at)}</span>
            </div>
          )}
        </div>

        <div className="mt-4 flex-1" />
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3.5">
          <Button variant="cta" size="sm" asChild>
            <a href={certificate.pdf_url} target="_blank" rel="noreferrer">
              <Download className="h-3.5 w-3.5" /> Unduh PDF
            </a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link
              href={`/verify/${encodeURIComponent(certificate.verification_code)}`}
              target="_blank"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Verifikasi
            </Link>
          </Button>
          <Button variant="subtle" size="sm" onClick={onShowQr}>
            <QrCode className="h-3.5 w-3.5" /> Lihat QR
          </Button>
          {canManage ? (
            <Button
              variant={certificate.is_valid ? "destructive" : "outline"}
              size="sm"
              onClick={onRequestRevoke}
              disabled={!certificate.is_valid}
            >
              <Ban className="h-3.5 w-3.5" /> {certificate.is_valid ? "Cabut" : "Dicabut"}
            </Button>
          ) : (
            <Button variant="outline" size="sm" asChild>
              <Link href="/exam">
                <FileText className="h-3.5 w-3.5" /> Riwayat Ujian
              </Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function IssueCertificateForm({
  canListUsers,
  existingSuccess,
  onCancel,
  onIssued,
}: {
  canListUsers: boolean;
  existingSuccess: string | null;
  onCancel: () => void;
  onIssued: (message: string) => void;
}) {
  const [userId, setUserId] = useState("");
  const [manualUserMode, setManualUserMode] = useState(!canListUsers);
  const [manualUserId, setManualUserId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [examId, setExamId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [score, setScore] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const { data: usersRes, isFetching: usersFetching } = useGetUsersQuery(
    { page: 1, per_page: 100 },
    { skip: !canListUsers || manualUserMode },
  );
  const { data: coursesRes } = useGetCoursesQuery({ page: 1, per_page: 100 });
  const { data: examsRes } = useGetExamsQuery({ page: 1, per_page: 100 });
  const [issueCertificate, { isLoading: issuing }] = useIssueCertificateMutation();

  const users = usersRes?.data ?? [];
  const courses = coursesRes?.data ?? [];
  const exams = (examsRes?.data ?? []).filter((exam) => exam.status !== "archived");

  const resolvedUserId = manualUserMode ? manualUserId.trim() : userId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!resolvedUserId) {
      const msg = "Pilih peserta atau masukkan User ID terlebih dahulu.";
      setFormError(msg);
      notify.warning(msg);
      return;
    }
    if (!courseId && !examId) {
      const msg = "Sertifikat manual wajib dikaitkan dengan minimal satu course atau paket ujian.";
      setFormError(msg);
      notify.warning(msg);
      return;
    }
    let numericScore: number | undefined;
    if (score.trim() !== "") {
      const parsed = Number(score);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
        const msg = "Skor harus berada pada rentang 0 sampai 100.";
        setFormError(msg);
        notify.warning(msg);
        return;
      }
      numericScore = parsed;
    }
    try {
      const res = await issueCertificate({
        user_id: resolvedUserId,
        course_id: courseId || undefined,
        exam_id: examId || undefined,
        title: title.trim() || undefined,
        description: description.trim() || undefined,
        score: numericScore,
      }).unwrap();
      const issued = res.data;
      const successMsg = issued
        ? `Sertifikat ${issued.certificate_number} berhasil diterbitkan untuk ${issued.user_name}.`
        : "Sertifikat berhasil diterbitkan.";
      notify.success(successMsg);
      onIssued(successMsg);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menerbitkan sertifikat manual. Silakan coba lagi.");
      setFormError(msg);
      notify.error(msg);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {existingSuccess && (
        <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-[var(--text-primary)] dark:bg-slate-900/50">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#159B79]" />
          <span>{existingSuccess}</span>
        </div>
      )}

      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Peserta / Pengguna
          </label>
          {canListUsers && (
            <button
              type="button"
              onClick={() => {
                setManualUserMode((value) => !value);
                setFormError(null);
              }}
              className="text-[11px] font-medium text-[#1688D4] hover:underline"
            >
              {manualUserMode ? "Pilih dari daftar pengguna" : "Masukkan UUID manual"}
            </button>
          )}
        </div>
        {manualUserMode ? (
          <>
            <Input
              value={manualUserId}
              onChange={(e) => setManualUserId(e.target.value)}
              placeholder="Tempel UUID pengguna (contoh: 0190f3c2-...)"
              className="font-mono text-xs"
              required={!canListUsers}
            />
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              {canListUsers
                ? "Gunakan UUID pengguna jika peserta tidak muncul pada daftar."
                : "Peran Anda tidak memiliki akses daftar pengguna; masukkan UUID pengguna penerima sertifikat."}
            </p>
          </>
        ) : (
          <select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
            disabled={usersFetching}
          >
            <option value="">
              {usersFetching ? "Memuat pengguna..." : "— Pilih pengguna —"}
            </option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} — {u.email}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Course Terkait
          </label>
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="">— Tidak ada course —</option>
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Paket Ujian Terkait
          </label>
          <select
            value={examId}
            onChange={(e) => setExamId(e.target.value)}
            className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="">— Tidak ada ujian —</option>
            {exams.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {exam.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="-mt-1 text-[11px] text-[var(--text-muted)]">
        Wajib memilih minimal satu course atau paket ujian. Jika keduanya dipilih, sertifikat
        dikaitkan ke keduanya.
      </p>

      <div>
        <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
          Judul Sertifikat{" "}
          <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
        </label>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Otomatis mengikuti judul course/ujian jika dikosongkan"
          maxLength={200}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
          Deskripsi{" "}
          <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
        </label>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Deskripsi kompetensi atau keterangan tambahan..."
          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm text-[var(--text-primary)]"
          maxLength={500}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
          Skor{" "}
          <span className="font-normal text-[var(--text-muted)]">(opsional, 0–100)</span>
        </label>
        <Input
          type="number"
          min={0}
          max={100}
          step="0.01"
          value={score}
          onChange={(e) => setScore(e.target.value)}
          placeholder="Contoh: 88.5"
        />
      </div>

      {formError && (
        <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-red-700 dark:bg-slate-900/50 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
          <span>{formError}</span>
        </div>
      )}

      <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
        <Button type="button" variant="outline" onClick={onCancel} disabled={issuing}>
          Batal
        </Button>
        <Button type="submit" variant="cta" disabled={issuing}>
          {issuing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Award className="h-4 w-4" />}
          Terbitkan Sertifikat
        </Button>
      </div>
    </form>
  );
}
