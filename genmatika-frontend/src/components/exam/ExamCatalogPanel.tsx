"use client";

import { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  ClipboardCheck,
  Clock,
  Eye,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { DataTable } from "@/components/data-table/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGetExamsQuery, useStartExamMutation } from "@/store/api/baseApi";
import type { ExamListItem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  exitDocumentFullscreen,
  requestDocumentFullscreen,
} from "@/lib/fullscreen";
import { notify } from "@/lib/notify";
import {
  EXAM_TYPE_LABELS,
  formatDateTimeId,
  formatScore,
  SESSION_STATUS_LABELS,
} from "./examUtils";

export function ExamCatalogPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const examHomeHref = pathname.startsWith("/portal")
    ? "/portal/exam"
    : pathname.startsWith("/admin")
      ? "/admin/exam"
      : pathname.startsWith("/school")
        ? "/school/exam"
        : "/exam";

  const [search, setSearch] = useState("");
  const [examType, setExamType] = useState("all");
  const [startingId, setStartingId] = useState<string | null>(null);
  const [selectedExam, setSelectedExam] = useState<ExamListItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, isFetching, isError, error: queryError, refetch } = useGetExamsQuery({
    page: 1,
    per_page: 50,
    search,
    exam_type: examType,
  });
  const [startExam] = useStartExamMutation();

  const exams = (data?.data ?? []).filter((exam) => exam.status === "published");

  const handleStart = useCallback(
    async (examId: string, isResume: boolean) => {
      setError(null);
      setStartingId(examId);
      // Masuk mode layar penuh tepat di dalam user gesture klik tombol
      void requestDocumentFullscreen();
      try {
        const res = await startExam(examId).unwrap();
        notify.success(
          isResume
            ? "Melanjutkan sesi CBT aktif Anda."
            : "Sesi CBT berhasil dimulai dalam mode layar penuh. Selamat mengerjakan!",
        );
        setSelectedExam(null);
        router.push(`/exam/${res.data.session_id}?from=${encodeURIComponent(examHomeHref)}`);
      } catch (err) {
        void exitDocumentFullscreen();
        const msg = getApiErrorMessage(err, "Gagal memulai sesi CBT. Silakan coba lagi.");
        setError(msg);
        notify.error(msg);
        setStartingId(null);
      }
    },
    [router, startExam, examHomeHref],
  );

  const columns = useMemo<ColumnDef<ExamListItem, unknown>[]>(
    () => [
      {
        accessorKey: "title",
        header: "Paket Ujian",
        cell: ({ row }) => {
          const exam = row.original;
          return (
            <div className="min-w-[220px] max-w-md space-y-1">
              <div className="font-semibold text-[var(--text-primary)]">{exam.title}</div>
              <p className="line-clamp-1 text-xs text-[var(--text-muted)]">
                {exam.description || "Paket CBT GM-EXAM dengan timer server & auto-save."}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {exam.school_name && <Badge variant="purple">{exam.school_name}</Badge>}
                <Badge variant="danger">
                  <Lock className="mr-1 h-3 w-3" /> Layar Penuh &amp; Anti Pindah Tab
                </Badge>
                <span className="text-[10px] text-red-600 dark:text-red-400">
                  Maks. {exam.max_cheat_warnings || 3} peringatan
                </span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "exam_type",
        header: "Jenis",
        cell: ({ row }) => (
          <Badge variant="info">
            {EXAM_TYPE_LABELS[row.original.exam_type] ?? row.original.exam_type}
          </Badge>
        ),
      },
      {
        accessorKey: "duration_minutes",
        header: "Ketentuan",
        cell: ({ row }) => {
          const exam = row.original;
          return (
            <div className="space-y-1 whitespace-nowrap text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-1.5">
                <Timer className="h-3.5 w-3.5 text-[#1688D4]" />
                <span>
                  {exam.duration_minutes} menit • Lulus {formatScore(exam.passing_score)}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <ClipboardCheck className="h-3.5 w-3.5 text-[#7546B8]" />
                <span>
                  {exam.questions_count} soal • {formatScore(exam.total_points)} poin
                </span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "start_time",
        header: "Jadwal",
        enableSorting: false,
        cell: ({ row }) => {
          const exam = row.original;
          return (
            <div className="flex min-w-[160px] items-start gap-1.5 text-xs text-[var(--text-muted)]">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {exam.start_time || exam.end_time
                  ? `${exam.start_time ? formatDateTimeId(exam.start_time) : "Sekarang"} — ${
                      exam.end_time ? formatDateTimeId(exam.end_time) : "Selesai"
                    }`
                  : "Kapan saja (paket aktif)"}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "attempts_used",
        header: "Percobaan & Skor",
        cell: ({ row }) => {
          const exam = row.original;
          return (
            <div className="space-y-1 whitespace-nowrap text-xs">
              <div className="font-medium text-[var(--text-primary)]">
                {exam.attempts_used}/{exam.max_attempts} percobaan
              </div>
              {exam.best_score !== null && exam.best_score !== undefined ? (
                <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#159B79]" />
                  <span>
                    Terbaik:{" "}
                    <strong className="text-[var(--text-secondary)]">
                      {formatScore(exam.best_score)}
                    </strong>
                    {exam.last_session_status
                      ? ` • ${SESSION_STATUS_LABELS[exam.last_session_status] ?? exam.last_session_status}`
                      : ""}
                  </span>
                </div>
              ) : (
                <div className="text-[11px] text-[var(--text-muted)]">Belum dikerjakan</div>
              )}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => {
          const exam = row.original;
          const isActiveResume = exam.last_session_status === "in_progress";
          const attemptsExhausted = exam.attempts_used >= exam.max_attempts && !isActiveResume;
          const notReady = exam.questions_count === 0 && !isActiveResume;
          const isStarting = startingId === exam.id;
          return (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedExam(exam)}
                title="Lihat detail paket ujian"
              >
                <Eye className="h-3.5 w-3.5" /> Detail
              </Button>
              <Button
                variant={isActiveResume ? "cta" : "default"}
                size="sm"
                disabled={attemptsExhausted || notReady || isStarting}
                onClick={() => handleStart(exam.id, isActiveResume)}
              >
                {isStarting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {isActiveResume
                  ? "Lanjutkan"
                  : notReady
                    ? "Belum Siap"
                    : attemptsExhausted
                      ? "Habis"
                      : "Mulai CBT"}
              </Button>
            </div>
          );
        },
      },
    ],
    [handleStart, startingId],
  );

  const selectedIsResume = selectedExam?.last_session_status === "in_progress";
  const selectedExhausted = selectedExam
    ? selectedExam.attempts_used >= selectedExam.max_attempts && !selectedIsResume
    : false;
  const selectedNotReady = selectedExam
    ? selectedExam.questions_count === 0 && !selectedIsResume
    : false;

  return (
    <div className="space-y-4">
      {(error || isError) && (
        <div className="flex items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-red-700 dark:bg-slate-900/50 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
          <span>
            {error ||
              getApiErrorMessage(
                queryError,
                "Gagal memuat katalog ujian. Coba muat ulang beberapa saat lagi.",
              )}
          </span>
        </div>
      )}

      <DataTable
        columns={columns}
        data={exams}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchPlaceholder="Cari paket ujian, tryout, atau sertifikasi..."
        searchValue={search}
        onSearchChange={setSearch}
        filterLabel="Jenis Ujian"
        filterValue={examType}
        onFilterChange={setExamType}
        filterOptions={[
          { label: "Semua Jenis Ujian", value: "all" },
          { label: "Tryout", value: "tryout" },
          { label: "PTS / Tengah Semester", value: "midterm" },
          { label: "PAS / Akhir Semester", value: "final" },
          { label: "Sertifikasi", value: "certification" },
        ]}
        toolbarExtra={
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Muat Ulang
          </Button>
        }
        emptyTitle="Belum ada paket ujian yang tersedia"
        emptyDescription={
          search
            ? "Tidak ada paket ujian yang cocok dengan pencarian Anda."
            : "Pengelola ujian belum mempublikasikan paket CBT untuk sekolah/akun Anda."
        }
      />

      {/* Read-only Detail Paket Modal untuk Peserta */}
      <Dialog open={Boolean(selectedExam)} onOpenChange={(open) => !open && setSelectedExam(null)}>
        <DialogContent className="max-w-lg">
          {selectedExam && (
            <>
              <DialogHeader>
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <Badge variant="info">
                    {EXAM_TYPE_LABELS[selectedExam.exam_type] ?? selectedExam.exam_type}
                  </Badge>
                  {selectedExam.school_name && (
                    <Badge variant="purple">{selectedExam.school_name}</Badge>
                  )}
                  <Badge variant="danger">
                    <Lock className="mr-1 h-3 w-3" /> Layar Penuh &amp; Anti Pindah Tab
                  </Badge>
                </div>
                <DialogTitle>{selectedExam.title}</DialogTitle>
                <DialogDescription>
                  {selectedExam.description ||
                    "Paket ujian berbasis komputer dengan timer server-side dan auto-save."}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                  <div className="text-[var(--text-muted)]">Durasi Ujian</div>
                  <div className="mt-0.5 font-bold text-[var(--text-primary)]">
                    {selectedExam.duration_minutes} menit
                  </div>
                </div>
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                  <div className="text-[var(--text-muted)]">Ambang Lulus</div>
                  <div className="mt-0.5 font-bold text-[var(--text-primary)]">
                    {formatScore(selectedExam.passing_score)}
                  </div>
                </div>
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                  <div className="text-[var(--text-muted)]">Jumlah Soal &amp; Poin</div>
                  <div className="mt-0.5 font-bold text-[var(--text-primary)]">
                    {selectedExam.questions_count} soal • {formatScore(selectedExam.total_points)}{" "}
                    poin
                  </div>
                </div>
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                  <div className="text-[var(--text-muted)]">Percobaan Anda</div>
                  <div className="mt-0.5 font-bold text-[var(--text-primary)]">
                    {selectedExam.attempts_used} / {selectedExam.max_attempts} kali
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 rounded border border-[var(--border-subtle)] bg-slate-50/70 p-3 text-xs text-[var(--text-secondary)] dark:bg-slate-900/40">
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#1688D4]" />
                  <span>
                    Jadwal:{" "}
                    {selectedExam.start_time || selectedExam.end_time
                      ? `${selectedExam.start_time ? formatDateTimeId(selectedExam.start_time) : "Sekarang"} — ${
                          selectedExam.end_time ? formatDateTimeId(selectedExam.end_time) : "Selesai"
                        }`
                      : "Kapan saja (paket aktif)"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#159B79]" />
                  <span>
                    Skor terbaik:{" "}
                    {selectedExam.best_score !== null && selectedExam.best_score !== undefined
                      ? `${formatScore(selectedExam.best_score)}${
                          selectedExam.last_session_status
                            ? ` (${SESSION_STATUS_LABELS[selectedExam.last_session_status] ?? selectedExam.last_session_status})`
                            : ""
                        }`
                      : "Belum dikerjakan"}
                  </span>
                </div>
                <p className="pt-1 text-[11px] text-red-600 dark:text-red-400">
                  Anti-Cheat aktif: wajib layar penuh &amp; dilarang berpindah tab (maks.{" "}
                  {selectedExam.max_cheat_warnings || 3} peringatan sebelum sesi didiskualifikasi
                  otomatis).
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setSelectedExam(null)}>
                  Tutup
                </Button>
                <Button
                  variant={selectedIsResume ? "cta" : "default"}
                  disabled={selectedExhausted || selectedNotReady || startingId === selectedExam.id}
                  onClick={() => handleStart(selectedExam.id, Boolean(selectedIsResume))}
                >
                  {startingId === selectedExam.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  {selectedIsResume
                    ? "Lanjutkan CBT"
                    : selectedNotReady
                      ? "Belum Siap"
                      : selectedExhausted
                        ? "Kesempatan Habis"
                        : "Mulai CBT"}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
