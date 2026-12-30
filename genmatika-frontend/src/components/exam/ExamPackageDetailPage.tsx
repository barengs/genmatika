"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Edit3,
  Eye,
  FileQuestion,
  ListChecks,
  Plus,
  RefreshCw,
  ShieldAlert,
  Target,
  Timer,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PagePlaceholder } from "@/components/ui/page-placeholder";
import {
  useGetExamDetailQuery,
  useUpdateExamMutation,
} from "@/store/api/baseApi";
import type { CreateExamRequest, ExamDetail, QuestionItem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { stripHtmlText } from "@/lib/html-content";
import { notify } from "@/lib/notify";
import {
  DIFFICULTY_LABELS,
  EXAM_STATUS_LABELS,
  EXAM_TYPE_LABELS,
  examStatusVariant,
  formatDateTimeId,
  formatScore,
  QUESTION_TYPE_LABELS,
} from "./examUtils";
import { ExamAnalyticsView } from "./ExamAnalyticsView";
import { QuestionDetailModal, QuestionFormModal } from "./QuestionModals";

function buildPayloadFromExam(
  exam: ExamDetail,
  questions: { question_id: string; points: number; order_index: number }[],
): CreateExamRequest {
  const status: "draft" | "published" | "archived" =
    exam.status === "draft" || exam.status === "archived" ? exam.status : "published";

  return {
    title: exam.title,
    description: exam.description || undefined,
    course_id: exam.course_id || undefined,
    school_id: exam.school_id || undefined,
    exam_type: exam.exam_type,
    duration_minutes: exam.duration_minutes,
    passing_score: exam.passing_score,
    max_attempts: exam.max_attempts,
    is_randomized: exam.is_randomized,
    strict_anticheat: exam.strict_anticheat,
    max_cheat_warnings: exam.max_cheat_warnings,
    start_time: exam.start_time || undefined,
    end_time: exam.end_time || undefined,
    status,
    questions,
  };
}

function ExamPackageDetailInner({ examId }: { examId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isSchoolWorkspace = pathname.startsWith("/school/exam");
  const basePath = isSchoolWorkspace ? "/school/exam" : "/admin/exam";
  const workspaceLabel = isSchoolWorkspace ? "Workspace Sekolah" : "Backoffice";
  const workspaceHref = isSchoolWorkspace ? "/school" : "/admin";

  const initialTab = searchParams.get("tab") === "analytics" ? "analytics" : "questions";
  const [tab, setTab] = useState<"questions" | "analytics">(initialTab);
  const [addQuestionOpen, setAddQuestionOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionItem | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    question: QuestionItem;
    points: number;
  } | null>(null);
  const [updatingPackage, setUpdatingPackage] = useState(false);

  const { data, isLoading, isError, error, refetch } = useGetExamDetailQuery(examId);
  const [updateExam] = useUpdateExamMutation();
  const exam = data?.data;

  const handleQuestionCreated = async (created: QuestionItem, pkgPoints?: number) => {
    if (!exam) return;
    const sorted = [...exam.questions].sort((a, b) => a.order_index - b.order_index);
    const nextQuestions = [
      ...sorted.map((eq, idx) => ({
        question_id: eq.question_id,
        points: eq.points,
        order_index: idx + 1,
      })),
      {
        question_id: created.id,
        points: pkgPoints ?? 10,
        order_index: sorted.length + 1,
      },
    ];
    setUpdatingPackage(true);
    try {
      await updateExam({
        id: exam.id,
        body: buildPayloadFromExam(exam, nextQuestions),
      }).unwrap();
      notify.success("Paket ujian berhasil diperbarui dengan soal baru.");
    } catch (err) {
      notify.error(
        getApiErrorMessage(
          err,
          "Soal tersimpan di Bank Soal, namun gagal menautkan ke paket. Silakan tambahkan lewat Edit Paket.",
        ),
      );
    } finally {
      setUpdatingPackage(false);
    }
  };

  const handleRemoveQuestion = async (questionId: string) => {
    if (!exam) return;
    if (exam.questions.length <= 1) {
      notify.warning("Paket ujian minimal harus memiliki 1 soal.");
      return;
    }
    const remaining = [...exam.questions]
      .sort((a, b) => a.order_index - b.order_index)
      .filter((eq) => eq.question_id !== questionId)
      .map((eq, idx) => ({
        question_id: eq.question_id,
        points: eq.points,
        order_index: idx + 1,
      }));
    setUpdatingPackage(true);
    try {
      await updateExam({
        id: exam.id,
        body: buildPayloadFromExam(exam, remaining),
      }).unwrap();
      notify.success("Soal berhasil dikeluarkan dari paket ujian.");
    } catch (err) {
      notify.error(getApiErrorMessage(err, "Gagal mengeluarkan soal dari paket."));
    } finally {
      setUpdatingPackage(false);
    }
  };

  if (isLoading && !exam) {
    return <PagePlaceholder variant="detail" title="Memuat detail paket ujian..." />;
  }

  if (isError || !exam) {
    return (
      <Card>
        <CardContent className="space-y-3 py-12 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-[#DC2626]" />
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            Paket Ujian Tidak Ditemukan
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {getApiErrorMessage(
              error,
              "Paket ujian mungkin telah dihapus atau Anda tidak memiliki akses.",
            )}
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              <RefreshCw className="h-3.5 w-3.5" /> Coba Lagi
            </Button>
            <Button size="sm" asChild>
              <Link href={basePath}>
                <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke Manajemen CBT
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const sortedQuestions = [...exam.questions].sort((a, b) => a.order_index - b.order_index);

  return (
    <div className="space-y-6">
      <PageHeader
        title={exam.title}
        subtitle={exam.description || "Tanpa deskripsi paket ujian."}
        breadcrumbs={[
          { label: workspaceLabel, href: workspaceHref },
          { label: "Manajemen CBT", href: basePath },
          { label: "Detail Paket" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={basePath}>
                <ArrowLeft className="h-3.5 w-3.5" /> Kembali
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={updatingPackage}
              onClick={() => {
                setEditingQuestion(null);
                setAddQuestionOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Tambah Soal
            </Button>
            <Button variant="cta" size="sm" asChild>
              <Link href={`${basePath}/${exam.id}/edit`}>
                <Edit3 className="h-3.5 w-3.5" /> Edit Paket
              </Link>
            </Button>
          </div>
        }
      />

      {/* 4 KPI Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Durasi & Status</span>
              <Timer className="h-4 w-4 text-[#1688D4]" />
            </div>
            <div className="text-xl font-extrabold text-[var(--text-primary)]">
              {exam.duration_minutes} menit
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="info">{EXAM_TYPE_LABELS[exam.exam_type] ?? exam.exam_type}</Badge>
              <Badge variant={examStatusVariant(exam.status)}>
                {EXAM_STATUS_LABELS[exam.status] ?? exam.status}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Kelulusan & Percobaan</span>
              <Target className="h-4 w-4 text-[#159B79]" />
            </div>
            <div className="text-xl font-extrabold text-[var(--text-primary)]">
              Lulus {formatScore(exam.passing_score)}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Maks. {exam.max_attempts}x percobaan per peserta
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Soal & Total Poin</span>
              <FileQuestion className="h-4 w-4 text-[#7546B8]" />
            </div>
            <div className="text-xl font-extrabold text-[var(--text-primary)]">
              {exam.questions_count} soal
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Total bobot {formatScore(exam.total_points)} poin
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Kebijakan Keamanan</span>
              <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
            </div>
            <div className="text-base font-extrabold text-[var(--text-primary)]">
              {exam.strict_anticheat ? "Anti-Cheat Ketat" : "Standar"}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              {exam.strict_anticheat
                ? `Maks. ${exam.max_cheat_warnings} peringatan`
                : "Tanpa kunci layar penuh"}{" "}
              • Acak: {exam.is_randomized ? "Ya" : "Tidak"}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5">
        <button
          type="button"
          onClick={() => setTab("questions")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded px-3.5 py-2 text-sm font-medium transition-all ${
            tab === "questions"
              ? "bg-[#0B2857] text-white"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]"
          }`}
        >
          <ListChecks className="h-4 w-4" /> Daftar Soal ({sortedQuestions.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("analytics")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded px-3.5 py-2 text-sm font-medium transition-all ${
            tab === "analytics"
              ? "bg-[#0B2857] text-white"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]"
          }`}
        >
          <BarChart3 className="h-4 w-4" /> Analitik & Kompetensi
        </button>
      </div>

      {tab === "questions" && (
        <div className="space-y-5">
          {/* Konfigurasi Paket */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Konfigurasi Paket</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <div className="text-[var(--text-muted)]">Jenis Ujian</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {EXAM_TYPE_LABELS[exam.exam_type] ?? exam.exam_type}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Sekolah Terkait</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {exam.school_name || "Ujian Global"}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Course Terkait</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {exam.course_title || "—"}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Jadwal</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {exam.start_time || exam.end_time
                    ? `${exam.start_time ? formatDateTimeId(exam.start_time) : "Sekarang"} — ${
                        exam.end_time ? formatDateTimeId(exam.end_time) : "Selesai"
                      }`
                    : "Kapan saja (selama terbit)"}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Status Publikasi</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {EXAM_STATUS_LABELS[exam.status] ?? exam.status}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Acak Soal & Opsi</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {exam.is_randomized ? "Ya (Deterministik)" : "Tidak"}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Anti-Cheat Ketat</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {exam.strict_anticheat
                    ? `Ya (maks. ${exam.max_cheat_warnings} peringatan)`
                    : "Tidak"}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Dibuat Pada</div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {formatDateTimeId(exam.created_at)}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Daftar Soal dalam Paket */}
          <Card>
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-sm">Daftar Soal dalam Paket</CardTitle>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Klik baris soal untuk melihat detail pertanyaan, kunci jawaban, dan pembahasan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="cta"
                  size="sm"
                  disabled={updatingPackage}
                  onClick={() => {
                    setEditingQuestion(null);
                    setAddQuestionOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Buat & Tambah Soal
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`${basePath}/${exam.id}/edit`}>
                    <Edit3 className="h-3.5 w-3.5" /> Atur Urutan & Bank Soal
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {sortedQuestions.length === 0 ? (
                <div className="px-6 py-10 text-center text-xs text-[var(--text-muted)]">
                  Belum ada soal dalam paket ini. Klik <strong>Buat & Tambah Soal</strong> untuk
                  menambahkan soal pertama.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-y border-[var(--border-subtle)] bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] dark:bg-slate-900/60">
                      <tr>
                        <th className="w-12 px-4 py-3 text-center">#</th>
                        <th className="px-4 py-3">Pertanyaan</th>
                        <th className="px-4 py-3">Tipe</th>
                        <th className="px-4 py-3">Kesulitan</th>
                        <th className="px-4 py-3">Kompetensi</th>
                        <th className="px-4 py-3 text-right">Poin</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {sortedQuestions.map((eq, idx) => {
                        const q = eq.question;
                        const diffVariant =
                          q.difficulty === "easy"
                            ? "success"
                            : q.difficulty === "medium"
                              ? "warning"
                              : "danger";
                        return (
                          <tr
                            key={eq.question_id}
                            onClick={(e) => {
                              const target = e.target as HTMLElement | null;
                              if (target?.closest("a, button")) return;
                              setDetailTarget({ question: q, points: eq.points });
                            }}
                            className="cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-4 py-3 text-center font-bold text-[var(--text-muted)]">
                              {idx + 1}
                            </td>
                            <td className="max-w-md px-4 py-3">
                              <p className="line-clamp-2 font-medium text-[var(--text-primary)]">
                                {stripHtmlText(q.question_text)}
                              </p>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <Badge variant="info">
                                {QUESTION_TYPE_LABELS[q.question_type] ?? q.question_type}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <Badge variant={diffVariant}>
                                {DIFFICULTY_LABELS[q.difficulty] ?? q.difficulty}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <Badge variant="purple">{q.competency_tag}</Badge>
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-[var(--text-primary)]">
                              {formatScore(eq.points)}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setDetailTarget({ question: q, points: eq.points })}
                                  title="Lihat detail soal"
                                >
                                  <Eye className="h-3.5 w-3.5" /> Detail
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setEditingQuestion(q);
                                    setAddQuestionOpen(true);
                                  }}
                                >
                                  <Edit3 className="h-3.5 w-3.5" /> Edit
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={updatingPackage}
                                  className="text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626]"
                                  onClick={() => void handleRemoveQuestion(eq.question_id)}
                                  title="Keluarkan dari paket"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "analytics" && <ExamAnalyticsView examId={exam.id} />}

      {/* Modal Tambah / Edit Soal di dalam paket */}
      <QuestionFormModal
        open={addQuestionOpen}
        onOpenChange={(open) => {
          setAddQuestionOpen(open);
          if (!open) setEditingQuestion(null);
        }}
        editingQuestion={editingQuestion}
        showPackagePoints={!editingQuestion}
        defaultPoints="10"
        onSaved={(saved, pkgPoints) => {
          if (!editingQuestion) {
            void handleQuestionCreated(saved, pkgPoints);
          }
        }}
      />

      {/* Modal Detail Soal */}
      <QuestionDetailModal
        open={Boolean(detailTarget)}
        onOpenChange={(open) => !open && setDetailTarget(null)}
        question={detailTarget?.question ?? null}
        points={detailTarget?.points}
        onEdit={(q) => {
          setEditingQuestion(q);
          setAddQuestionOpen(true);
        }}
      />
    </div>
  );
}

export function ExamPackageDetailPage({ examId }: { examId: string }) {
  return (
    <Suspense fallback={<PagePlaceholder variant="detail" title="Memuat detail paket ujian..." />}>
      <ExamPackageDetailInner examId={examId} />
    </Suspense>
  );
}
