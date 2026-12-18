"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ClipboardCheck,
  Clock,
  FileQuestion,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Target,
  Timer,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetExamsQuery, useStartExamMutation } from "@/store/api/baseApi";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import {
  EXAM_TYPE_LABELS,
  examStatusVariant,
  formatDateTimeId,
  formatScore,
  SESSION_STATUS_LABELS,
} from "./examUtils";

export function ExamCatalogPanel() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [examType, setExamType] = useState("all");
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, isFetching, isError, error: queryError, refetch } = useGetExamsQuery({
    page: 1,
    per_page: 50,
    search,
    exam_type: examType,
  });
  const [startExam] = useStartExamMutation();

  const exams = (data?.data ?? []).filter((exam) => exam.status === "published");

  const handleStart = async (examId: string, isResume: boolean) => {
    setError(null);
    setStartingId(examId);
    try {
      const res = await startExam(examId).unwrap();
      notify.success(
        isResume
          ? "Melanjutkan sesi CBT aktif Anda."
          : "Sesi CBT berhasil dimulai. Selamat mengerjakan!",
      );
      router.push(`/exam/${res.data.session_id}`);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal memulai sesi CBT. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
      setStartingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari paket ujian, tryout, atau sertifikasi..."
              className="pl-9"
            />
          </div>
          <select
            value={examType}
            onChange={(e) => setExamType(e.target.value)}
            className="h-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="all">Semua Jenis Ujian</option>
            <option value="tryout">Tryout</option>
            <option value="midterm">PTS / Tengah Semester</option>
            <option value="final">PAS / Akhir Semester</option>
            <option value="certification">Sertifikasi</option>
          </select>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Muat Ulang
          </Button>
        </CardContent>
      </Card>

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

      {isLoading ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="space-y-3 p-5">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-10 w-full" />
            </Card>
          ))}
        </div>
      ) : exams.length === 0 ? (
        <Card className="p-10 text-center">
          <FileQuestion className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">
            Belum ada paket ujian yang tersedia
          </h3>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {search
              ? "Tidak ada paket ujian yang cocok dengan pencarian Anda."
              : "Pengelola ujian belum mempublikasikan paket CBT untuk sekolah/akun Anda."}
          </p>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {exams.map((exam) => {
            const isActiveResume = exam.last_session_status === "in_progress";
            const attemptsExhausted = exam.attempts_used >= exam.max_attempts && !isActiveResume;
            const isStarting = startingId === exam.id;
            return (
              <Card key={exam.id} className="flex flex-col overflow-hidden">
                <CardContent className="flex flex-1 flex-col p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">{EXAM_TYPE_LABELS[exam.exam_type] ?? exam.exam_type}</Badge>
                    <Badge variant={examStatusVariant(exam.status)}>{exam.status}</Badge>
                    {exam.strict_anticheat && (
                      <Badge variant="danger">
                        <Lock className="mr-1 h-3 w-3" /> Anti-Cheat Ketat
                      </Badge>
                    )}
                    {exam.school_name && (
                      <Badge variant="purple">{exam.school_name}</Badge>
                    )}
                  </div>

                  <h3 className="mt-3 text-base leading-snug font-bold text-[var(--text-primary)]">
                    {exam.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                    {exam.description || "Paket CBT GM-EXAM dengan timer server & auto-save."}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center gap-1.5 rounded bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-secondary)]">
                      <Timer className="h-3.5 w-3.5 text-[#1688D4]" />
                      {exam.duration_minutes} menit
                    </div>
                    <div className="flex items-center gap-1.5 rounded bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-secondary)]">
                      <Target className="h-3.5 w-3.5 text-[#159B79]" />
                      Lulus {formatScore(exam.passing_score)}
                    </div>
                    <div className="flex items-center gap-1.5 rounded bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-secondary)]">
                      <ClipboardCheck className="h-3.5 w-3.5 text-[#7546B8]" />
                      {exam.questions_count} soal • {formatScore(exam.total_points)} poin
                    </div>
                    <div className="flex items-center gap-1.5 rounded bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-secondary)]">
                      <RefreshCw className="h-3.5 w-3.5 text-[#FF9418]" />
                      {exam.attempts_used}/{exam.max_attempts} percobaan
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 text-[11px] text-[var(--text-muted)]">
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-3 w-3" />
                      Jadwal:{" "}
                      {exam.start_time || exam.end_time
                        ? `${exam.start_time ? formatDateTimeId(exam.start_time) : "Sekarang"} — ${
                            exam.end_time ? formatDateTimeId(exam.end_time) : "Selesai"
                          }`
                        : "Kapan saja (paket aktif)"}
                    </div>
                    {exam.best_score !== null && exam.best_score !== undefined && (
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck className="h-3 w-3 text-[#159B79]" />
                        Skor terbaik:{" "}
                        <strong className="text-[var(--text-secondary)]">{formatScore(exam.best_score)}</strong>
                        {exam.last_session_status && (
                          <span>
                            • Status terakhir:{" "}
                            {SESSION_STATUS_LABELS[exam.last_session_status] ?? exam.last_session_status}
                          </span>
                        )}
                      </div>
                    )}
                    {exam.strict_anticheat && (
                      <div className="flex items-center gap-1.5 text-red-600">
                        <Lock className="h-3 w-3" />
                        Wajib layar penuh; maks. {exam.max_cheat_warnings} pelanggaran sebelum diskualifikasi.
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex-1" />
                  <Button
                    variant={isActiveResume ? "cta" : "default"}
                    className="w-full"
                    disabled={attemptsExhausted || isStarting}
                    onClick={() => handleStart(exam.id, isActiveResume)}
                  >
                    {isStarting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    {isActiveResume
                      ? "Lanjutkan Sesi CBT Aktif"
                      : attemptsExhausted
                        ? "Kesempatan Habis"
                        : "Mulai CBT Sekarang"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
