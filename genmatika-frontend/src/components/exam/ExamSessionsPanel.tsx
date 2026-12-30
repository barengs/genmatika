"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  FileText,
  Loader2,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Timer,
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
  useGetExamResultQuery,
  useGetExamSessionsQuery,
  useGradeExamSessionMutation,
} from "@/store/api/baseApi";
import type { ExamResult, ExamSessionListItem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { requestDocumentFullscreen } from "@/lib/fullscreen";
import { sanitizeArticleHtml } from "@/lib/html-content";
import { notify } from "@/lib/notify";
import {
  EXAM_TYPE_LABELS,
  formatDateTimeId,
  formatScore,
  SESSION_STATUS_LABELS,
  sessionStatusVariant,
} from "./examUtils";
import { describeUserAnswer, ExamResultView } from "./ExamResultView";

interface ExamSessionsPanelProps {
  mode: "manage" | "own";
  canGrade?: boolean;
  title?: string;
  onOpenCatalog?: () => void;
}

export function ExamSessionsPanel({
  mode,
  canGrade = false,
  title,
  onOpenCatalog,
}: ExamSessionsPanelProps) {
  const pathname = usePathname();
  const router = useRouter();
  const wsPrefix = pathname.startsWith("/admin")
    ? "/admin"
    : pathname.startsWith("/school")
      ? "/school"
      : pathname.startsWith("/portal")
        ? "/portal"
        : "";
  const examHomeHref = `${wsPrefix}/exam`;

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data, isLoading, isFetching, isError, error: queryError, refetch } = useGetExamSessionsQuery({
    page,
    per_page: 10,
    search,
    status: statusFilter,
    all: mode === "manage" ? true : undefined,
  });

  const sessions = data?.data ?? [];
  const meta = data?.meta;

  const [resultDialog, setResultDialog] = useState<{
    sessionId: string;
    mode: "view" | "grade";
    dialogKey: number;
  } | null>(null);
  const dialogCounter = useRef(0);

  const openDialog = (sessionId: string, dialogMode: "view" | "grade") => {
    dialogCounter.current += 1;
    setResultDialog({ sessionId, mode: dialogMode, dialogKey: dialogCounter.current });
  };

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
                mode === "manage"
                  ? "Cari nama peserta atau judul ujian..."
                  : "Cari riwayat ujian Anda..."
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
            {Object.entries(SESSION_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Muat Ulang
          </Button>
        </CardContent>
      </Card>

      {title && (
        <h2 className="text-sm font-bold text-[var(--text-primary)]">{title}</h2>
      )}

      {isError && (
        <div className="flex items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-red-700 dark:bg-slate-900/50 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
          <span>
            {getApiErrorMessage(
              queryError,
              "Gagal memuat sesi ujian. Coba muat ulang beberapa saat lagi.",
            )}
          </span>
        </div>
      )}

      {isLoading ? (
        <Card className="space-y-3 p-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <Skeleton className="h-10 w-10 rounded" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="h-7 w-24" />
            </div>
          ))}
        </Card>
      ) : sessions.length === 0 ? (
        <Card className="p-10 text-center">
          <ClipboardCheck className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">
            {mode === "manage" ? "Belum ada sesi ujian masuk" : "Belum ada riwayat sesi ujian"}
          </h3>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {mode === "manage"
              ? "Sesi peserta akan tampil di sini setelah mereka memulai CBT."
              : "Mulai paket CBT dari katalog untuk melihat riwayat dan hasil pengerjaan Anda."}
          </p>
          {mode === "own" &&
            (onOpenCatalog ? (
              <Button variant="cta" size="sm" className="mt-4" onClick={onOpenCatalog}>
                <ArrowRight className="h-4 w-4" /> Buka Katalog CBT
              </Button>
            ) : (
              <Button variant="cta" size="sm" className="mt-4" asChild>
                <Link href={examHomeHref}>
                  <ArrowRight className="h-4 w-4" /> Buka Katalog CBT
                </Link>
              </Button>
            ))}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-page)] text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
                <tr>
                  {mode === "manage" && <th className="px-4 py-3">Peserta</th>}
                  <th className="px-4 py-3">Paket Ujian</th>
                  <th className="px-4 py-3">Waktu Mulai</th>
                  <th className="px-4 py-3">Skor</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Peringatan</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session: ExamSessionListItem) => {
                  const isActive = session.status === "in_progress";
                  const hasResult = !isActive;
                  return (
                    <tr
                      key={session.id}
                      className="border-b border-[var(--border-subtle)]/70 transition-colors last:border-0 hover:bg-[var(--bg-page)]/60"
                    >
                      {mode === "manage" && (
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[var(--text-primary)]">
                            {session.user_name}
                          </div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]">
                            {session.id.slice(0, 8)}
                          </div>
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--text-primary)]">
                          {session.exam_title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <Badge variant="outline">
                            {EXAM_TYPE_LABELS[session.exam_type] ?? session.exam_type}
                          </Badge>
                          {mode === "own" && (
                            <span className="font-mono">{session.id.slice(0, 8)}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-[var(--text-secondary)]">
                        <div className="inline-flex items-center gap-1.5">
                          <Timer className="h-3.5 w-3.5 text-[#1688D4]" />
                          {formatDateTimeId(session.started_at)}
                        </div>
                        {session.submitted_at && (
                          <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            Kumpul: {formatDateTimeId(session.submitted_at)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {session.total_score !== null && session.total_score !== undefined ? (
                          <div>
                            <span
                              className={`text-base font-extrabold ${
                                session.passed === true
                                  ? "text-[#159B79]"
                                  : session.passed === false
                                    ? "text-[#DC2626]"
                                    : "text-[var(--text-primary)]"
                              }`}
                            >
                              {formatScore(session.total_score)}
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {" "}
                              / lulus {formatScore(session.passing_score)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={sessionStatusVariant(session.status)}>
                          {SESSION_STATUS_LABELS[session.status] ?? session.status}
                        </Badge>
                        {session.passed === true && (
                          <div className="mt-1 text-[10px] font-semibold text-[#159B79]">LULUS</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {session.cheat_warnings_count > 0 ? (
                          <Badge variant="warning">
                            <ShieldAlert className="mr-1 h-3 w-3" />
                            {session.cheat_warnings_count}
                          </Badge>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          {isActive && mode === "own" && (
                            <Button
                              variant="cta"
                              size="sm"
                              onClick={() => {
                                void requestDocumentFullscreen();
                                router.push(
                                  `/exam/${session.id}?from=${encodeURIComponent(examHomeHref)}`,
                                );
                              }}
                            >
                              <Timer className="h-3.5 w-3.5" /> Lanjutkan
                            </Button>
                          )}
                          {isActive && mode === "manage" && (
                            <Badge variant="purple">Sedang Berlangsung</Badge>
                          )}
                          {hasResult && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openDialog(session.id, "view")}
                            >
                              <FileText className="h-3.5 w-3.5" /> Lihat Hasil
                            </Button>
                          )}
                          {hasResult && canGrade && session.status === "submitted" && (
                            <Button
                              variant="cta"
                              size="sm"
                              onClick={() => openDialog(session.id, "grade")}
                            >
                              <Save className="h-3.5 w-3.5" /> Nilai Esai
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {meta && meta.total_pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-xs text-[var(--text-muted)]">
            Halaman {meta.page} dari {meta.total_pages} • Total {meta.total} sesi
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

      <Dialog
        open={Boolean(resultDialog)}
        onOpenChange={(open) => {
          if (!open) setResultDialog(null);
        }}
      >
        <DialogContent className="max-h-[94vh] max-w-4xl overflow-y-auto">
          {resultDialog && (
            <SessionResultDialog
              key={resultDialog.dialogKey}
              sessionId={resultDialog.sessionId}
              initialMode={resultDialog.mode}
              canGrade={canGrade}
              workspacePrefix={wsPrefix}
              onClose={() => setResultDialog(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface SessionResultDialogProps {
  sessionId: string;
  initialMode: "view" | "grade";
  canGrade: boolean;
  workspacePrefix: string;
  onClose: () => void;
}

function SessionResultDialog({
  sessionId,
  initialMode,
  canGrade,
  workspacePrefix,
  onClose,
}: SessionResultDialogProps) {
  const { data, isLoading, isError, error: resultError, refetch } = useGetExamResultQuery(sessionId);
  const [gradeSession, { isLoading: grading }] = useGradeExamSessionMutation();

  const result: ExamResult | undefined = data?.data;
  const [mode, setMode] = useState<"view" | "grade">(initialMode);
  const gradeInitRef = useRef(false);
  const [scores, setScores] = useState<Record<string, { score: string; feedback: string }>>({});
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [gradeSuccess, setGradeSuccess] = useState<string | null>(null);

  const essayQuestions = (result?.questions ?? []).filter((q) => q.question_type === "essay");

  useEffect(() => {
    if (mode !== "grade" || !result || gradeInitRef.current) return;
    gradeInitRef.current = true;
    const init: Record<string, { score: string; feedback: string }> = {};
    for (const q of result.questions.filter((item) => item.question_type === "essay")) {
      init[q.question_id] = {
        score: q.awarded_score !== null && q.awarded_score !== undefined ? String(q.awarded_score) : "",
        feedback: q.feedback ?? "",
      };
    }
    setScores(init);
  }, [mode, result]);

  const openGradeMode = () => {
    setGradeError(null);
    setGradeSuccess(null);
    setMode("grade");
  };

  const handleGradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    setGradeError(null);
    setGradeSuccess(null);

    if (essayQuestions.length === 0) {
      const msg = "Tidak ada soal esai pada sesi ujian ini.";
      setGradeError(msg);
      notify.warning(msg);
      return;
    }

    const payload: { question_id: string; score: number; feedback?: string }[] = [];
    for (const q of essayQuestions) {
      const entry = scores[q.question_id] ?? { score: "", feedback: "" };
      if (entry.score.trim() === "") {
        const msg = "Seluruh skor esai wajib diisi (0 sampai poin maksimum).";
        setGradeError(msg);
        notify.warning(msg);
        return;
      }
      const numeric = Number(entry.score);
      if (!Number.isFinite(numeric) || numeric < 0 || numeric > q.points) {
        const msg = `Skor esai harus berada pada rentang 0 sampai ${formatScore(q.points)} poin.`;
        setGradeError(msg);
        notify.warning(msg);
        return;
      }
      payload.push({
        question_id: q.question_id,
        score: numeric,
        feedback: entry.feedback.trim() || undefined,
      });
    }

    try {
      await gradeSession({
        sessionId,
        body: { essay_scores: payload },
      }).unwrap();
      const successMsg = "Penilaian esai berhasil disimpan. Skor akhir dan sertifikat telah diperbarui.";
      setGradeSuccess(successMsg);
      notify.success(successMsg);
      setMode("view");
      refetch();
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan penilaian esai. Silakan coba lagi.");
      setGradeError(msg);
      notify.error(msg);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {mode === "grade" ? "Penilaian Esai Peserta" : "Hasil Sesi Ujian CBT"}
        </DialogTitle>
        <DialogDescription>
          {mode === "grade"
            ? "Berikan skor sesuai rubrik untuk setiap jawaban esai. Skor akhir dihitung ulang otomatis."
            : "Rincian skor, pemetaan kompetensi, rekomendasi remedial, audit anti-cheat, dan sertifikat."}
        </DialogDescription>
      </DialogHeader>

      {gradeSuccess && (
        <div className="mb-3 flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-3.5 py-2.5 text-xs text-[var(--text-primary)] dark:bg-slate-900/50">
          <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#159B79]" />
          <span>{gradeSuccess}</span>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3 py-2">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : isError || !result ? (
        <div className="space-y-3 py-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-red-500" />
          <p className="text-sm text-[var(--text-muted)]">
            {getApiErrorMessage(
              resultError,
              "Gagal memuat hasil sesi ujian. Pastikan sesi telah dikumpulkan.",
            )}
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="h-3.5 w-3.5" /> Coba Lagi
          </Button>
        </div>
      ) : mode === "grade" ? (
        <form onSubmit={handleGradeSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-xs">
            <div>
              <span className="font-semibold text-[var(--text-primary)]">{result.user_name}</span>
              <span className="text-[var(--text-muted)]"> • {result.exam_title}</span>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="warning">
                {result.essay_pending_count} esai menunggu nilai
              </Badge>
              <Button type="button" variant="outline" size="sm" onClick={() => setMode("view")}>
                Kembali ke Hasil
              </Button>
            </div>
          </div>

          {essayQuestions.length === 0 ? (
            <div className="rounded border border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-muted)]">
              Tidak ada soal esai pada sesi ujian ini.
            </div>
          ) : (
            <div className="space-y-4">
              {essayQuestions.map((q, idx) => {
                const entry = scores[q.question_id] ?? { score: "", feedback: "" };
                const isPending = q.awarded_score === null || q.awarded_score === undefined;
                return (
                  <div
                    key={q.question_id}
                    className="rounded border border-[var(--border-subtle)] p-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Badge variant="info">Esai {idx + 1}</Badge>
                      <Badge variant="purple">{q.competency_tag}</Badge>
                      <Badge variant={isPending ? "warning" : "success"}>
                        {isPending
                          ? "Belum dinilai"
                          : `Sudah dinilai: ${formatScore(q.awarded_score)}/${formatScore(q.points)}`}
                      </Badge>
                    </div>
                    <div
                      className="genmatika-prose text-sm"
                      dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(q.question_text) }}
                    />
                    <div className="mt-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                      <div className="mb-1 text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
                        Jawaban Peserta
                      </div>
                      <p className="text-sm leading-relaxed whitespace-pre-line text-[var(--text-secondary)]">
                        {describeUserAnswer(q)}
                      </p>
                    </div>
                    {q.explanation && (
                      <div className="mt-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs text-[var(--text-secondary)] dark:bg-slate-900/50">
                        <span className="font-semibold text-[#1688D4]">Panduan / Pembahasan: </span>
                        {q.explanation}
                      </div>
                    )}
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          Skor (0 – {formatScore(q.points)})
                        </label>
                        <Input
                          type="number"
                          min={0}
                          max={q.points}
                          step="0.25"
                          value={entry.score}
                          onChange={(e) =>
                            setScores((prev) => ({
                              ...prev,
                              [q.question_id]: { ...entry, score: e.target.value },
                            }))
                          }
                          placeholder="0"
                          required
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-semibold">
                          Umpan Balik Mentor{" "}
                          <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                        </label>
                        <textarea
                          rows={2}
                          value={entry.feedback}
                          onChange={(e) =>
                            setScores((prev) => ({
                              ...prev,
                              [q.question_id]: { ...entry, feedback: e.target.value },
                            }))
                          }
                          placeholder="Catatan penguatan untuk peserta..."
                          className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {gradeError && (
            <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-red-700 dark:bg-slate-900/50 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
              <span>{gradeError}</span>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Tutup
            </Button>
            <Button type="button" variant="outline" onClick={() => setMode("view")}>
              Lihat Hasil
            </Button>
            <Button type="submit" variant="cta" disabled={grading || essayQuestions.length === 0}>
              {grading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Simpan Penilaian Esai
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          {canGrade && essayQuestions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5 text-xs">
              <span className="text-[var(--text-secondary)]">
                {result.essay_pending_count > 0
                  ? `Terdapat ${result.essay_pending_count} jawaban esai yang menunggu penilaian.`
                  : "Anda dapat meninjau atau menyesuaikan skor esai sesi ini."}
              </span>
              <Button variant="cta" size="sm" onClick={openGradeMode}>
                <Save className="h-3.5 w-3.5" /> Nilai Esai
              </Button>
            </div>
          )}
          <ExamResultView result={result} variant="modal" workspacePrefix={workspacePrefix} />
          <div className="flex justify-end border-t border-[var(--border-subtle)] pt-3">
            <Button variant="outline" size="sm" onClick={onClose}>
              Tutup
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
