"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  Loader2,
  Plus,
  Save,
  Search,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PagePlaceholder } from "@/components/ui/page-placeholder";
import {
  useCreateExamMutation,
  useGetCoursesQuery,
  useGetExamDetailQuery,
  useGetQuestionsQuery,
  useGetSchoolsQuery,
  useUpdateExamMutation,
} from "@/store/api/baseApi";
import type {
  CreateExamRequest,
  ExamDetail,
  ExamType,
  QuestionItem,
  QuestionType,
} from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { stripHtmlText } from "@/lib/html-content";
import { notify } from "@/lib/notify";
import {
  EXAM_STATUS_LABELS,
  EXAM_TYPE_LABELS,
  examStatusVariant,
  formatScore,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_SHORT_LABELS,
} from "./examUtils";
import { QuestionDetailModal, QuestionFormModal } from "./QuestionModals";

interface SelectedQuestion {
  question_id: string;
  question_text: string;
  question_type: string;
  points: string;
  question: QuestionItem;
}

interface ExamFormState {
  title: string;
  description: string;
  exam_type: ExamType;
  duration_minutes: string;
  passing_score: string;
  max_attempts: string;
  is_randomized: boolean;
  strict_anticheat: boolean;
  max_cheat_warnings: string;
  status: "draft" | "published" | "archived";
  course_id: string;
  school_id: string;
  start_time: string;
  end_time: string;
}

const DEFAULT_FORM: ExamFormState = {
  title: "",
  description: "",
  exam_type: "tryout",
  duration_minutes: "60",
  passing_score: "75",
  max_attempts: "1",
  is_randomized: true,
  strict_anticheat: true,
  max_cheat_warnings: "3",
  status: "published",
  course_id: "",
  school_id: "",
  start_time: "",
  end_time: "",
};

function toLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(value: string): string | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString();
}

function formFromDetail(detail: ExamDetail): ExamFormState {
  return {
    title: detail.title,
    description: detail.description || "",
    exam_type: detail.exam_type,
    duration_minutes: String(detail.duration_minutes),
    passing_score: String(detail.passing_score),
    max_attempts: String(detail.max_attempts),
    is_randomized: detail.is_randomized,
    strict_anticheat: detail.strict_anticheat,
    max_cheat_warnings: String(detail.max_cheat_warnings),
    status:
      detail.status === "draft" || detail.status === "archived" ? detail.status : "published",
    course_id: detail.course_id || "",
    school_id: detail.school_id || "",
    start_time: toLocalInput(detail.start_time),
    end_time: toLocalInput(detail.end_time),
  };
}

export function ExamPackageFormPage({ examId }: { examId?: string }) {
  const isEditMode = Boolean(examId);
  const router = useRouter();
  const pathname = usePathname();
  const isSchoolWorkspace = pathname.startsWith("/school/exam");
  const basePath = isSchoolWorkspace ? "/school/exam" : "/admin/exam";
  const workspaceLabel = isSchoolWorkspace ? "Workspace Sekolah" : "Backoffice";
  const workspaceHref = isSchoolWorkspace ? "/school" : "/admin";

  const initializedRef = useRef<string | null>(null);
  const [form, setForm] = useState<ExamFormState>(DEFAULT_FORM);
  const [selectedQuestions, setSelectedQuestions] = useState<SelectedQuestion[]>([]);
  const [questionSearch, setQuestionSearch] = useState("");
  const [questionTypeFilter, setQuestionTypeFilter] = useState("all");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modals inside exam package form
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<{
    question: QuestionItem;
    points?: number;
  } | null>(null);

  const {
    data: detailRes,
    isLoading: detailLoading,
    isError: detailError,
    error: detailErr,
  } = useGetExamDetailQuery(examId ?? "", { skip: !examId });
  const { data: coursesRes } = useGetCoursesQuery({ page: 1, per_page: 100 });
  const { data: schoolsRes } = useGetSchoolsQuery({ page: 1, per_page: 100 });
  const { data: questionsRes, isFetching: questionsFetching } = useGetQuestionsQuery({
    page: 1,
    per_page: 100,
    search: questionSearch,
    question_type: questionTypeFilter,
  });

  const [createExam] = useCreateExamMutation();
  const [updateExam] = useUpdateExamMutation();

  const courses = coursesRes?.data ?? [];
  const schools = schoolsRes?.data ?? [];

  useEffect(() => {
    if (!isEditMode || !examId) return;
    const detail = detailRes?.data;
    if (!detail || detail.id !== examId) return;
    if (initializedRef.current === examId) return;
    initializedRef.current = examId;
    setForm(formFromDetail(detail));
    const sorted = [...detail.questions].sort((a, b) => a.order_index - b.order_index);
    setSelectedQuestions(
      sorted.map((eq) => ({
        question_id: eq.question_id,
        question_text: eq.question.question_text,
        question_type: eq.question.question_type,
        points: String(eq.points),
        question: eq.question,
      })),
    );
  }, [isEditMode, examId, detailRes]);

  const selectedIds = useMemo(
    () => new Set(selectedQuestions.map((q) => q.question_id)),
    [selectedQuestions],
  );
  const availableQuestions = useMemo(
    () => (questionsRes?.data ?? []).filter((q) => !selectedIds.has(q.id)),
    [questionsRes, selectedIds],
  );

  const totalPoints = useMemo(
    () =>
      selectedQuestions.reduce((acc, q) => {
        const pts = Number(q.points);
        return acc + (Number.isFinite(pts) ? pts : 0);
      }, 0),
    [selectedQuestions],
  );

  const patchForm = <K extends keyof ExamFormState>(key: K, value: ExamFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const addQuestion = (q: QuestionItem, initialPoints = "1") => {
    setSelectedQuestions((prev) => {
      if (prev.some((item) => item.question_id === q.id)) return prev;
      return [
        ...prev,
        {
          question_id: q.id,
          question_text: q.question_text,
          question_type: q.question_type,
          points: initialPoints,
          question: q,
        },
      ];
    });
  };

  const removeQuestion = (questionId: string) => {
    setSelectedQuestions((prev) => prev.filter((q) => q.question_id !== questionId));
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    setSelectedQuestions((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const setQuestionPoints = (questionId: string, points: string) => {
    setSelectedQuestions((prev) =>
      prev.map((q) => (q.question_id === questionId ? { ...q, points } : q)),
    );
  };

  const buildRequest = (): CreateExamRequest => ({
    title: form.title.trim(),
    description: form.description.trim() || undefined,
    exam_type: form.exam_type,
    duration_minutes: Number(form.duration_minutes),
    passing_score: Number(form.passing_score),
    max_attempts: Number(form.max_attempts),
    is_randomized: form.is_randomized,
    strict_anticheat: form.strict_anticheat,
    max_cheat_warnings: Number(form.max_cheat_warnings),
    status: form.status,
    course_id: form.course_id.trim() || undefined,
    school_id: form.school_id.trim() || undefined,
    start_time: fromLocalInput(form.start_time),
    end_time: fromLocalInput(form.end_time),
    questions: selectedQuestions.map((q, idx) => ({
      question_id: q.question_id,
      points: Number(q.points),
      order_index: idx + 1,
    })),
  });

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);

    const failValidation = (msg: string) => {
      setFormError(msg);
      notify.warning(msg);
    };

    if (form.title.trim().length < 3) {
      failValidation("Judul paket ujian minimal 3 karakter.");
      return;
    }
    const duration = Number(form.duration_minutes);
    if (!Number.isFinite(duration) || duration < 1 || duration > 600) {
      failValidation("Durasi ujian harus antara 1 sampai 600 menit.");
      return;
    }
    const passing = Number(form.passing_score);
    if (!Number.isFinite(passing) || passing < 0 || passing > 100) {
      failValidation("Nilai ambang kelulusan harus antara 0 sampai 100.");
      return;
    }
    const maxAttempts = Number(form.max_attempts);
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
      failValidation("Maksimum percobaan minimal 1 kali.");
      return;
    }
    const maxWarnings = Number(form.max_cheat_warnings);
    if (!Number.isInteger(maxWarnings) || maxWarnings < 0) {
      failValidation("Batas peringatan anti-cheat tidak boleh negatif.");
      return;
    }
    if (form.start_time && form.end_time && new Date(form.end_time) <= new Date(form.start_time)) {
      failValidation("Waktu selesai harus setelah waktu mulai.");
      return;
    }
    if (selectedQuestions.length === 0) {
      failValidation("Paket ujian minimal memiliki 1 soal dari Bank Soal.");
      return;
    }
    for (const q of selectedQuestions) {
      const pts = Number(q.points);
      if (!Number.isFinite(pts) || pts < 0.25 || pts > 100) {
        failValidation("Bobot poin setiap soal harus antara 0.25 dan 100.");
        return;
      }
    }

    setSaving(true);
    try {
      const body = buildRequest();
      if (isEditMode && examId) {
        await updateExam({ id: examId, body }).unwrap();
        notify.success("Perubahan paket ujian berhasil disimpan.");
        router.push(`${basePath}/${examId}`);
      } else {
        const res = await createExam(body).unwrap();
        notify.success("Paket ujian baru berhasil dibuat.");
        router.replace(`${basePath}/${res.data.id}`);
      }
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan paket ujian. Silakan coba lagi.");
      setFormError(msg);
      notify.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (isEditMode && detailLoading) {
    return <PagePlaceholder variant="editor" title="Memuat konfigurasi paket ujian..." />;
  }

  if (isEditMode && (detailError || (!detailLoading && !detailRes?.data))) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-[#DC2626]" />
          <h2 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
            Paket Ujian Tidak Ditemukan
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {getApiErrorMessage(
              detailErr,
              "Paket ujian mungkin telah dihapus atau Anda tidak memiliki akses.",
            )}
          </p>
          <Button className="mt-4" asChild>
            <Link href={basePath}>
              <ArrowLeft className="h-4 w-4" /> Kembali ke Manajemen CBT
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEditMode ? "Edit Paket Ujian CBT" : "Buat Paket Ujian Baru"}
        subtitle={
          isEditMode
            ? "Perbarui konfigurasi paket, jadwal, kebijakan anti-cheat, serta susunan butir soal."
            : "Susun paket ujian baru, atur jadwal dan keamanan, serta tambahkan soal dari Bank Soal atau buat soal baru langsung."
        }
        breadcrumbs={[
          { label: workspaceLabel, href: workspaceHref },
          { label: "Manajemen CBT", href: basePath },
          ...(isEditMode
            ? [
                { label: "Detail Paket", href: `${basePath}/${examId}` },
                { label: "Edit Paket" },
              ]
            : [{ label: "Buat Paket Baru" }]),
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={basePath}>
                <ArrowLeft className="h-3.5 w-3.5" /> Kembali
              </Link>
            </Button>
            {isEditMode && examId && (
              <Button variant="outline" size="sm" asChild>
                <Link href={`${basePath}/${examId}`}>
                  <Eye className="h-3.5 w-3.5" /> Lihat Detail
                </Link>
              </Button>
            )}
            <Button
              type="button"
              variant="cta"
              size="sm"
              disabled={saving}
              onClick={() => void handleSubmit()}
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {isEditMode ? "Simpan Perubahan" : "Simpan Paket"}
            </Button>
          </div>
        }
      />

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
        {/* KOLOM KIRI: INFORMASI & SOAL */}
        <div className="space-y-5 lg:col-span-8">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Informasi Paket Ujian</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">Judul Paket Ujian *</label>
                <Input
                  value={form.title}
                  onChange={(e) => patchForm("title", e.target.value)}
                  placeholder="Contoh: Tryout Nasional Literasi AI Batch 5"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">Deskripsi</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => patchForm("description", e.target.value)}
                  placeholder="Deskripsi singkat cakupan materi dan ketentuan ujian..."
                  className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Jenis Ujian</label>
                <select
                  value={form.exam_type}
                  onChange={(e) => patchForm("exam_type", e.target.value as ExamType)}
                  className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                >
                  {Object.entries(EXAM_TYPE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Status Publikasi</label>
                <select
                  value={form.status}
                  onChange={(e) => patchForm("status", e.target.value as ExamFormState["status"])}
                  className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Terbit (Published)</option>
                  <option value="archived">Arsip</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Course Terkait{" "}
                  <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                </label>
                <select
                  value={form.course_id}
                  onChange={(e) => patchForm("course_id", e.target.value)}
                  className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                >
                  <option value="">— Tanpa course —</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Sekolah Terkait{" "}
                  <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                </label>
                <select
                  value={form.school_id}
                  onChange={(e) => patchForm("school_id", e.target.value)}
                  className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                >
                  <option value="">— Ujian Global —</option>
                  {schools.map((school) => (
                    <option key={school.id} value={school.id}>
                      {school.name} ({school.npsn})
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          {/* SOAL DALAM PAKET */}
          <Card>
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                  <span>Soal dalam Paket</span>
                  <Badge variant={selectedQuestions.length > 0 ? "success" : "warning"}>
                    {selectedQuestions.length} soal • {formatScore(totalPoints)} poin
                  </Badge>
                </CardTitle>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Atur urutan tampilan, bobot poin tiap soal, atau buat soal baru langsung ke dalam
                  paket ini.
                </p>
              </div>
              <Button
                type="button"
                variant="cta"
                size="sm"
                onClick={() => setQuestionModalOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" /> Buat Soal Baru
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {selectedQuestions.length > 0 ? (
                <div className="space-y-2">
                  {selectedQuestions.map((q, idx) => (
                    <div
                      key={q.question_id}
                      className="flex flex-wrap items-start gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 sm:flex-nowrap"
                    >
                      <div className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          aria-label="Naikkan urutan"
                          disabled={idx === 0}
                          onClick={() => moveQuestion(idx, -1)}
                          className="cursor-pointer rounded p-0.5 text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-800"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Turunkan urutan"
                          disabled={idx === selectedQuestions.length - 1}
                          onClick={() => moveQuestion(idx, 1)}
                          className="cursor-pointer rounded p-0.5 text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-800"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="mt-1 w-6 shrink-0 text-center text-xs font-bold text-[var(--text-muted)]">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="info">
                            {QUESTION_TYPE_SHORT_LABELS[q.question_type] ?? q.question_type}
                          </Badge>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {q.question.competency_tag}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-xs font-medium text-[var(--text-primary)]">
                          {stripHtmlText(q.question_text)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setPreviewTarget({
                              question: q.question,
                              points: Number.isFinite(Number(q.points))
                                ? Number(q.points)
                                : undefined,
                            })
                          }
                          title="Pratinjau detail soal"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Input
                          type="number"
                          min={0.25}
                          max={100}
                          step="0.25"
                          value={q.points}
                          onChange={(e) => setQuestionPoints(q.question_id, e.target.value)}
                          className="h-8 w-20 text-xs"
                          aria-label="Poin soal"
                        />
                        <span className="text-[11px] text-[var(--text-muted)]">poin</span>
                        <button
                          type="button"
                          aria-label="Hapus soal dari paket"
                          onClick={() => removeQuestion(q.question_id)}
                          className="cursor-pointer rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                  Belum ada soal terpilih. Klik <strong>Buat Soal Baru</strong> atau pilih soal dari
                  Bank Soal di bawah.
                </div>
              )}

              {/* Pilih Soal dari Bank Soal */}
              <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Pilih Soal dari Bank Soal
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                    <Input
                      value={questionSearch}
                      onChange={(e) => setQuestionSearch(e.target.value)}
                      placeholder="Cari teks soal atau kompetensi..."
                      className="h-9 pl-8 text-xs"
                    />
                  </div>
                  <select
                    value={questionTypeFilter}
                    onChange={(e) => setQuestionTypeFilter(e.target.value)}
                    aria-label="Filter tipe soal"
                    className="h-9 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs"
                  >
                    <option value="all">Semua Tipe</option>
                    {Object.entries(QUESTION_TYPE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {questionsFetching && availableQuestions.length === 0 ? (
                    <div className="flex items-center gap-2 p-3 text-xs text-[var(--text-muted)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat Bank Soal...
                    </div>
                  ) : availableQuestions.length === 0 ? (
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-4 text-center text-xs text-[var(--text-muted)] dark:bg-slate-900/40">
                      {questionsRes?.data?.length === 0
                        ? "Tidak ada soal yang cocok. Klik 'Buat Soal Baru' di atas untuk membuat soal."
                        : "Semua soal yang cocok sudah ditambahkan ke paket ini."}
                    </div>
                  ) : (
                    availableQuestions.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center gap-2 rounded border border-[var(--border-subtle)] px-3 py-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <Badge variant="outline" className="shrink-0">
                          {QUESTION_TYPE_SHORT_LABELS[q.question_type as QuestionType] ??
                            q.question_type}
                        </Badge>
                        <span className="line-clamp-2 min-w-0 flex-1 text-xs text-[var(--text-primary)]">
                          {stripHtmlText(q.question_text)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setPreviewTarget({ question: q })}
                          title="Pratinjau soal"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => addQuestion(q, "1")}
                        >
                          <Plus className="h-3.5 w-3.5" /> Tambah
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* KOLOM KANAN: WAKTU, KEAMANAN & RINGKASAN */}
        <div className="space-y-5 lg:col-span-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Waktu, Jadwal & Kelulusan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Durasi (menit)</label>
                <Input
                  type="number"
                  min={1}
                  max={600}
                  value={form.duration_minutes}
                  onChange={(e) => patchForm("duration_minutes", e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Nilai Lulus</label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={form.passing_score}
                    onChange={(e) => patchForm("passing_score", e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Maks. Percobaan</label>
                  <Input
                    type="number"
                    min={1}
                    value={form.max_attempts}
                    onChange={(e) => patchForm("max_attempts", e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Mulai Dibuka{" "}
                  <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                </label>
                <Input
                  type="datetime-local"
                  value={form.start_time}
                  onChange={(e) => patchForm("start_time", e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Batas Ditutup{" "}
                  <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
                </label>
                <Input
                  type="datetime-local"
                  value={form.end_time}
                  onChange={(e) => patchForm("end_time", e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Keamanan & Kebijakan CBT</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="flex cursor-pointer items-start gap-3 rounded border border-[var(--border-subtle)] p-3">
                <input
                  type="checkbox"
                  checked={form.is_randomized}
                  onChange={(e) => patchForm("is_randomized", e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-xs font-semibold text-[var(--text-primary)]">
                    Acak Urutan Soal & Opsi
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Deterministik per sesi peserta untuk meminimalkan saling menyalin jawaban.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded border border-[var(--border-subtle)] p-3">
                <input
                  type="checkbox"
                  checked={form.strict_anticheat}
                  onChange={(e) => patchForm("strict_anticheat", e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-xs font-semibold text-[var(--text-primary)]">
                    Mode Anti-Cheat Ketat (Aktif di Semua Sesi)
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Layar penuh wajib dan anti pindah tab diberlakukan pada seluruh sesi CBT;
                    batas maksimal peringatan mengatur toleransi sebelum diskualifikasi otomatis.
                  </span>
                </span>
              </label>

              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Maks. Peringatan Anti-Cheat
                </label>
                <Input
                  type="number"
                  min={0}
                  value={form.max_cheat_warnings}
                  onChange={(e) => patchForm("max_cheat_warnings", e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">Ringkasan Paket</CardTitle>
                <Badge variant={examStatusVariant(form.status)}>
                  {EXAM_STATUS_LABELS[form.status] ?? form.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1.5 rounded border border-[var(--border-subtle)] bg-slate-50 p-3 dark:bg-slate-900/40">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Total Soal</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {selectedQuestions.length} soal
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Total Poin</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatScore(totalPoints)} poin
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Durasi</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {form.duration_minutes || 0} menit
                  </span>
                </div>
              </div>

              {formError && (
                <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-red-700 dark:bg-slate-900/50 dark:text-red-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <Button type="submit" variant="cta" size="sm" disabled={saving} className="w-full">
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {isEditMode ? "Simpan Perubahan" : "Simpan & Buka Detail Paket"}
                </Button>
                <Button type="button" variant="outline" size="sm" className="w-full" asChild>
                  <Link href={isEditMode && examId ? `${basePath}/${examId}` : basePath}>
                    Batal
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </form>

      {/* Modal Tambah Soal Baru langsung ke dalam paket */}
      <QuestionFormModal
        open={questionModalOpen}
        onOpenChange={setQuestionModalOpen}
        showPackagePoints
        defaultPoints="10"
        onSaved={(created, pkgPoints) => {
          addQuestion(created, String(pkgPoints ?? 10));
        }}
      />

      {/* Modal Pratinjau Detail Soal */}
      <QuestionDetailModal
        open={Boolean(previewTarget)}
        onOpenChange={(open) => !open && setPreviewTarget(null)}
        question={previewTarget?.question ?? null}
        points={previewTarget?.points}
      />
    </div>
  );
}
