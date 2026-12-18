"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileQuestion,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Target,
  Timer,
  TrendingUp,
  X,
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
  useCreateExamMutation,
  useGetCoursesQuery,
  useGetExamAnalyticsQuery,
  useGetExamDetailQuery,
  useGetExamsQuery,
  useGetQuestionsQuery,
  useGetSchoolsQuery,
  useUpdateExamMutation,
} from "@/store/api/baseApi";
import type {
  CreateExamRequest,
  ExamAnalytics,
  ExamDetail,
  ExamListItem,
  ExamType,
  QuestionType,
} from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import {
  EXAM_STATUS_LABELS,
  EXAM_TYPE_LABELS,
  examStatusVariant,
  formatDateTimeId,
  formatScore,
  QUESTION_TYPE_SHORT_LABELS,
} from "./examUtils";

interface SelectedQuestion {
  question_id: string;
  question_text: string;
  question_type: string;
  points: string;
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
  strict_anticheat: false,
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

export function ExamManagerPanel() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data, isLoading, isFetching, refetch, isError, error: queryError } = useGetExamsQuery({
    page,
    per_page: 9,
    search,
    exam_type: typeFilter,
    status: statusFilter,
  });
  const [createExam] = useCreateExamMutation();
  const [updateExam] = useUpdateExamMutation();

  const exams = data?.data ?? [];
  const meta = data?.meta;

  // Dialog & form state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const editLoadedRef = useRef<string | null>(null);
  const [form, setForm] = useState<ExamFormState>(DEFAULT_FORM);
  const [selectedQuestions, setSelectedQuestions] = useState<SelectedQuestion[]>([]);
  const [questionSearch, setQuestionSearch] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [analyticsExamId, setAnalyticsExamId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const { data: coursesRes } = useGetCoursesQuery({ page: 1, per_page: 100 });
  const { data: schoolsRes } = useGetSchoolsQuery({ page: 1, per_page: 100 });

  const { data: detailRes, isFetching: detailFetching } = useGetExamDetailQuery(
    editingExamId ?? "",
    { skip: !editingExamId || !dialogOpen },
  );

  const { data: questionsRes, isFetching: questionsFetching } = useGetQuestionsQuery(
    { page: 1, per_page: 100, search: questionSearch },
    { skip: !dialogOpen },
  );

  const courses = coursesRes?.data ?? [];
  const schools = schoolsRes?.data ?? [];
  const selectedIds = useMemo(
    () => new Set(selectedQuestions.map((q) => q.question_id)),
    [selectedQuestions],
  );
  const availableQuestions = useMemo(
    () => (questionsRes?.data ?? []).filter((q) => !selectedIds.has(q.id)),
    [questionsRes, selectedIds],
  );

  useEffect(() => {
    if (!dialogOpen || !editingExamId) return;
    const detail = detailRes?.data;
    if (!detail || detail.id !== editingExamId) return;
    if (editLoadedRef.current === editingExamId) return;
    editLoadedRef.current = editingExamId;
    setForm(formFromDetail(detail));
    setSelectedQuestions(
      detail.questions.map((eq) => ({
        question_id: eq.question_id,
        question_text: eq.question.question_text,
        question_type: eq.question.question_type,
        points: String(eq.points),
      })),
    );
  }, [dialogOpen, editingExamId, detailRes]);

  const patchForm = <K extends keyof ExamFormState>(key: K, value: ExamFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const openCreate = () => {
    setEditingExamId(null);
    editLoadedRef.current = null;
    setForm(DEFAULT_FORM);
    setSelectedQuestions([]);
    setQuestionSearch("");
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (examId: string) => {
    editLoadedRef.current = null;
    setFormError(null);
    setQuestionSearch("");
    setEditingExamId(examId);
    setDialogOpen(true);
  };

  const addQuestion = (q: NonNullable<typeof questionsRes>["data"][number]) => {
    setSelectedQuestions((prev) => [
      ...prev,
      {
        question_id: q.id,
        question_text: q.question_text,
        question_type: q.question_type,
        points: "1",
      },
    ]);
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

  const buildRequest = (): CreateExamRequest => {
    const courseId = form.course_id.trim();
    const schoolId = form.school_id.trim();
    return {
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
      course_id: courseId || undefined,
      school_id: schoolId || undefined,
      start_time: fromLocalInput(form.start_time),
      end_time: fromLocalInput(form.end_time),
      questions: selectedQuestions.map((q, idx) => ({
        question_id: q.question_id,
        points: Number(q.points),
        order_index: idx + 1,
      })),
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      if (editingExamId) {
        await updateExam({ id: editingExamId, body }).unwrap();
        notify.success("Perubahan paket ujian berhasil disimpan.");
      } else {
        await createExam(body).unwrap();
        notify.success("Paket ujian baru berhasil dibuat.");
      }
      setDialogOpen(false);
      setEditingExamId(null);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan paket ujian. Silakan coba lagi.");
      setFormError(msg);
      notify.error(msg);
    } finally {
      setSaving(false);
    }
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
              placeholder="Cari judul atau deskripsi paket ujian..."
              className="pl-9"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="all">Semua Jenis Ujian</option>
            {Object.entries(EXAM_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="all">Semua Status</option>
            {Object.entries(EXAM_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Muat Ulang
          </Button>
          <Button variant="cta" size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Buat Paket Ujian
          </Button>
        </CardContent>
      </Card>

      {(listError || isError) && (
        <div className="flex items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-red-700 dark:bg-slate-900/50 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
          <span>
            {listError ||
              getApiErrorMessage(
                queryError,
                "Gagal memuat daftar paket ujian. Coba muat ulang beberapa saat lagi.",
              )}
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="space-y-3 p-5">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-9 w-full" />
            </Card>
          ))}
        </div>
      ) : exams.length === 0 ? (
        <Card className="p-10 text-center">
          <FileQuestion className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">
            Belum ada paket ujian
          </h3>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Buat paket CBT pertama dari Bank Soal, atur jadwal, durasi, nilai lulus, dan kebijakan
            anti-cheat.
          </p>
          <Button variant="cta" size="sm" className="mt-4" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Buat Paket Ujian Pertama
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {exams.map((exam: ExamListItem) => (
            <Card key={exam.id} className="flex flex-col overflow-hidden">
              <CardContent className="flex flex-1 flex-col p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">{EXAM_TYPE_LABELS[exam.exam_type] ?? exam.exam_type}</Badge>
                  <Badge variant={examStatusVariant(exam.status)}>
                    {EXAM_STATUS_LABELS[exam.status] ?? exam.status}
                  </Badge>
                  {exam.strict_anticheat && (
                    <Badge variant="danger">
                      <ShieldAlert className="mr-1 h-3 w-3" /> Ketat
                    </Badge>
                  )}
                  {exam.school_name && <Badge variant="purple">{exam.school_name}</Badge>}
                </div>
                <h3 className="mt-3 text-base leading-snug font-bold text-[var(--text-primary)]">
                  {exam.title}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  {exam.description || "Tanpa deskripsi."}
                </p>

                <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-1.5 rounded bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-secondary)]">
                    <Timer className="h-3.5 w-3.5 text-[#1688D4]" /> {exam.duration_minutes} menit
                  </div>
                  <div className="flex items-center gap-1.5 rounded bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-secondary)]">
                    <Target className="h-3.5 w-3.5 text-[#159B79]" /> Lulus{" "}
                    {formatScore(exam.passing_score)}
                  </div>
                  <div className="flex items-center gap-1.5 rounded bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-secondary)]">
                    <FileQuestion className="h-3.5 w-3.5 text-[#7546B8]" /> {exam.questions_count}{" "}
                    soal • {formatScore(exam.total_points)} poin
                  </div>
                  <div className="flex items-center gap-1.5 rounded bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-secondary)]">
                    <Calendar className="h-3.5 w-3.5 text-[#FF9418]" /> Maks. {exam.max_attempts}x
                    percobaan
                  </div>
                </div>

                <div className="mt-3 space-y-1 text-[11px] text-[var(--text-muted)]">
                  <div>
                    Jadwal:{" "}
                    {exam.start_time || exam.end_time
                      ? `${exam.start_time ? formatDateTimeId(exam.start_time) : "Sekarang"} — ${
                          exam.end_time ? formatDateTimeId(exam.end_time) : "Selesai"
                        }`
                      : "Kapan saja (selama terbit)"}
                  </div>
                  {exam.course_title && <div>Course terkait: {exam.course_title}</div>}
                  <div>
                    Acak soal: {exam.is_randomized ? "Ya" : "Tidak"} • Anti-cheat ketat:{" "}
                    {exam.strict_anticheat
                      ? `Ya (maks. ${exam.max_cheat_warnings} peringatan)`
                      : "Tidak"}
                  </div>
                </div>

                <div className="mt-4 flex-1" />
                <div className="mt-3 flex items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(exam.id)}>
                    <Edit3 className="h-3.5 w-3.5" /> Edit Paket
                  </Button>
                  <Button
                    variant="subtle"
                    size="sm"
                    className="flex-1"
                    onClick={() => setAnalyticsExamId(exam.id)}
                  >
                    <BarChart3 className="h-3.5 w-3.5" /> Analitik
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {meta && meta.total_pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-xs text-[var(--text-muted)]">
            Halaman {meta.page} dari {meta.total_pages} • Total {meta.total} paket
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

      {/* Create / Edit Exam Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[94vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingExamId ? "Edit Paket Ujian" : "Buat Paket Ujian Baru"}</DialogTitle>
            <DialogDescription>
              Atur identitas paket, jadwal, timer server-side, nilai lulus, percobaan, dan kebijakan
              Anti-Cheat Engine GM-EXAM.
            </DialogDescription>
          </DialogHeader>

          {editingExamId && detailFetching && !detailRes?.data ? (
            <div className="space-y-3 py-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold">Judul Paket Ujian</label>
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
                    rows={2}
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
                    onChange={(e) =>
                      patchForm("status", e.target.value as ExamFormState["status"])
                    }
                    className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Terbit (Published)</option>
                    <option value="archived">Arsip</option>
                  </select>
                </div>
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
                <div>
                  <label className="mb-1 block text-xs font-semibold">Nilai Lulus (0–100)</label>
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
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Course Terkait <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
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
                    Sekolah Terkait <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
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
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-3 rounded border border-[var(--border-subtle)] p-3">
                  <input
                    type="checkbox"
                    checked={form.is_randomized}
                    onChange={(e) => patchForm("is_randomized", e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block text-sm font-semibold">Acak Urutan Soal & Opsi</span>
                    <span className="text-xs text-[var(--text-muted)]">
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
                    <span className="block text-sm font-semibold">Mode Anti-Cheat Ketat</span>
                    <span className="text-xs text-[var(--text-muted)]">
                      Wajib layar penuh; pelanggaran menambah peringatan dan diskualifikasi otomatis
                      jika melampaui batas.
                    </span>
                  </span>
                </label>
              </div>

              {/* Question picker */}
              <div className="rounded border border-[var(--border-subtle)] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-[var(--text-primary)]">
                      Soal dalam Paket{" "}
                      <Badge variant={selectedQuestions.length > 0 ? "success" : "warning"}>
                        {selectedQuestions.length} dipilih
                      </Badge>
                    </h4>
                    <p className="text-xs text-[var(--text-muted)]">
                      Atur urutan tampilan dan bobot poin tiap soal. Minimal 1 soal.
                    </p>
                  </div>
                </div>

                {selectedQuestions.length > 0 ? (
                  <div className="mb-4 space-y-2">
                    {selectedQuestions.map((q, idx) => (
                      <div
                        key={q.question_id}
                        className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5"
                      >
                        <div className="flex flex-col gap-0.5">
                          <button
                            type="button"
                            aria-label="Naikkan urutan"
                            disabled={idx === 0}
                            onClick={() => moveQuestion(idx, -1)}
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-200 disabled:opacity-30"
                          >
                            <ChevronUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Turunkan urutan"
                            disabled={idx === selectedQuestions.length - 1}
                            onClick={() => moveQuestion(idx, 1)}
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-200 disabled:opacity-30"
                          >
                            <ChevronDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="mt-0.5 w-5 shrink-0 text-center text-xs font-bold text-[var(--text-muted)]">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="info">
                              {QUESTION_TYPE_SHORT_LABELS[q.question_type] ?? q.question_type}
                            </Badge>
                            <span className="line-clamp-2 text-xs font-medium text-[var(--text-primary)]">
                              {q.question_text}
                            </span>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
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
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mb-4 rounded border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                    Belum ada soal terpilih. Tambahkan dari daftar Bank Soal di bawah.
                  </div>
                )}

                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                  <Input
                    value={questionSearch}
                    onChange={(e) => setQuestionSearch(e.target.value)}
                    placeholder="Cari soal dari Bank Soal untuk ditambahkan..."
                    className="h-9 pl-8 text-sm"
                  />
                </div>
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {questionsFetching && availableQuestions.length === 0 ? (
                    <div className="flex items-center gap-2 p-3 text-xs text-[var(--text-muted)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat Bank Soal...
                    </div>
                  ) : availableQuestions.length === 0 ? (
                    <div className="p-3 text-center text-xs text-[var(--text-muted)]">
                      {questionsRes?.data?.length === 0
                        ? "Tidak ada soal yang cocok. Tambahkan soal baru di tab Bank Soal."
                        : "Semua soal yang cocok sudah ditambahkan ke paket ini."}
                    </div>
                  ) : (
                    availableQuestions.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center gap-2 rounded border border-[var(--border-subtle)] px-3 py-2"
                      >
                        <Badge variant="outline" className="shrink-0">
                          {QUESTION_TYPE_SHORT_LABELS[q.question_type as QuestionType] ??
                            q.question_type}
                        </Badge>
                        <span className="line-clamp-2 min-w-0 flex-1 text-xs text-[var(--text-primary)]">
                          {q.question_text}
                        </span>
                        <Button type="button" variant="ghost" size="sm" onClick={() => addQuestion(q)}>
                          <Plus className="h-3.5 w-3.5" /> Tambah
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {formError && (
                <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-red-700 dark:bg-slate-900/50 dark:text-red-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingExamId ? "Simpan Perubahan" : "Simpan & Publikasikan Paket"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Analytics Dialog */}
      <Dialog open={Boolean(analyticsExamId)} onOpenChange={(open) => !open && setAnalyticsExamId(null)}>
        <DialogContent className="max-h-[94vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Analitik Ujian & Pemetaan Kompetensi</DialogTitle>
            <DialogDescription>
              Statistik sesi, sebaran nilai, penguasaan kompetensi, kualitas butir soal, dan ringkasan
              anti-cheat.
            </DialogDescription>
          </DialogHeader>
          {analyticsExamId && <ExamAnalyticsView examId={analyticsExamId} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function masteryBarColor(level: string): string {
  if (level === "Menguasai") return "bg-[#159B79]";
  if (level === "Berkembang") return "bg-[#F59E0B]";
  return "bg-[#DC2626]";
}

function masteryBadgeVariant(level: string): "success" | "warning" | "danger" {
  if (level === "Menguasai") return "success";
  if (level === "Berkembang") return "warning";
  return "danger";
}

function ExamAnalyticsView({ examId }: { examId: string }) {
  const { data, isLoading, isError, error, refetch } = useGetExamAnalyticsQuery(examId);
  const analytics: ExamAnalytics | undefined = data?.data;

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (isError || !analytics) {
    return (
      <div className="space-y-3 py-4 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-red-500" />
        <p className="text-sm text-[var(--text-muted)]">
          {getApiErrorMessage(
            error,
            "Gagal memuat analitik. Pastikan Anda pengelola ujian atau mentor sekolah terkait.",
          )}
        </p>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <RefreshCw className="h-3.5 w-3.5" /> Coba Lagi
        </Button>
      </div>
    );
  }

  const maxBucket = Math.max(1, ...analytics.score_distribution.map((b) => b.count));

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-bold text-[var(--text-primary)]">{analytics.title}</h3>
        <p className="text-xs text-[var(--text-muted)]">
          Total {analytics.total_sessions} sesi • {analytics.completed_sessions} selesai •{" "}
          {analytics.pending_grading_sessions} menunggu nilai esai
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
            <TrendingUp className="h-3.5 w-3.5 text-[#1688D4]" /> Rata-rata Skor
          </div>
          <div className="mt-1 text-2xl font-extrabold text-[var(--text-primary)]">
            {formatScore(analytics.average_score)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Tertinggi {formatScore(analytics.highest_score)} • Terendah{" "}
            {formatScore(analytics.lowest_score)}
          </div>
        </div>
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#159B79]" /> Tingkat Kelulusan
          </div>
          <div className="mt-1 text-2xl font-extrabold text-[#159B79]">
            {formatScore(analytics.pass_rate)}%
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {analytics.passed_count} lulus • {analytics.failed_count} belum lulus
          </div>
        </div>
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
            <FileQuestion className="h-3.5 w-3.5 text-[#7546B8]" /> Status Sesi
          </div>
          <div className="mt-2 space-y-0.5 text-xs text-[var(--text-secondary)]">
            <div>Berlangsung: {analytics.in_progress_sessions}</div>
            <div>Dinilai: {analytics.graded_sessions}</div>
            <div>Auto-submit: {analytics.auto_submitted_sessions}</div>
            <div>Diskualifikasi: {analytics.disqualified_sessions}</div>
          </div>
        </div>
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
            <ShieldAlert className="h-3.5 w-3.5 text-[#DC2626]" /> Anti-Cheat
          </div>
          <div className="mt-1 text-2xl font-extrabold text-[#DC2626]">
            {analytics.total_cheat_events}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            {analytics.sessions_with_warnings} sesi dengan peringatan
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded border border-[var(--border-subtle)] p-4">
          <h4 className="mb-3 text-sm font-bold text-[var(--text-primary)]">Sebaran Nilai</h4>
          {analytics.score_distribution.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Belum ada data nilai.</p>
          ) : (
            <div className="space-y-2.5">
              {analytics.score_distribution.map((bucket) => (
                <div key={bucket.label}>
                  <div className="mb-1 flex justify-between text-xs text-[var(--text-secondary)]">
                    <span>{bucket.label}</span>
                    <span className="font-semibold">{bucket.count} sesi</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-sm bg-slate-200/70 dark:bg-slate-700/60">
                    <div
                      className="h-full rounded-sm bg-[#1688D4]"
                      style={{ width: `${Math.max(2, (bucket.count / maxBucket) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded border border-[var(--border-subtle)] p-4">
          <h4 className="mb-3 text-sm font-bold text-[var(--text-primary)]">
            Penguasaan Kompetensi
          </h4>
          {analytics.competency_mastery.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Belum ada data kompetensi.</p>
          ) : (
            <div className="space-y-3">
              {analytics.competency_mastery.map((comp) => (
                <div key={comp.competency_tag}>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {comp.competency_tag}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="text-[var(--text-muted)]">
                        {formatScore(comp.score_percentage)}%
                      </span>
                      <Badge variant={masteryBadgeVariant(comp.mastery_level)}>
                        {comp.mastery_level}
                      </Badge>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-sm bg-slate-200/70 dark:bg-slate-700/60">
                    <div
                      className={`h-full rounded-sm ${masteryBarColor(comp.mastery_level)}`}
                      style={{ width: `${Math.min(100, Math.max(0, comp.score_percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {analytics.cheat_summary.length > 0 && (
        <div className="rounded border border-[var(--border-subtle)] p-4">
          <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
            <ShieldAlert className="h-4 w-4 text-[#DC2626]" /> Ringkasan Event Anti-Cheat
          </h4>
          <div className="flex flex-wrap gap-2">
            {analytics.cheat_summary.map((item) => (
              <Badge key={item.event_type} variant="danger">
                {item.event_type}: {item.count}
              </Badge>
            ))}
          </div>
        </div>
      )}

      <div className="rounded border border-[var(--border-subtle)] p-4">
        <h4 className="mb-3 text-sm font-bold text-[var(--text-primary)]">Kualitas Butir Soal</h4>
        {analytics.question_stats.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">Belum ada data pengerjaan soal.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
                  <th className="py-2 pr-3">Soal</th>
                  <th className="py-2 pr-3">Tipe</th>
                  <th className="py-2 pr-3">Kompetensi</th>
                  <th className="py-2 pr-3 text-right">Percobaan</th>
                  <th className="py-2 pr-3 text-right">Benar</th>
                  <th className="py-2 pr-3 text-right">Akurasi</th>
                  <th className="py-2 text-right">Rata-rata Skor</th>
                </tr>
              </thead>
              <tbody>
                {analytics.question_stats.map((stat) => (
                  <tr
                    key={stat.question_id}
                    className="border-b border-[var(--border-subtle)]/60 last:border-0"
                  >
                    <td className="max-w-[240px] py-2 pr-3 text-[var(--text-primary)]">
                      <span className="line-clamp-2">{stat.question_text}</span>
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <Badge variant="outline">
                        {QUESTION_TYPE_SHORT_LABELS[stat.question_type] ?? stat.question_type}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap text-[var(--text-secondary)]">
                      {stat.competency_tag}
                    </td>
                    <td className="py-2 pr-3 text-right">{stat.attempts}</td>
                    <td className="py-2 pr-3 text-right">{stat.correct_count}</td>
                    <td
                      className={`py-2 pr-3 text-right font-semibold ${
                        stat.correct_rate >= 70
                          ? "text-[#159B79]"
                          : stat.correct_rate >= 40
                            ? "text-[#B45309]"
                            : "text-[#DC2626]"
                      }`}
                    >
                      {formatScore(stat.correct_rate)}%
                    </td>
                    <td className="py-2 text-right font-semibold text-[var(--text-secondary)]">
                      {formatScore(stat.average_score_percentage)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
