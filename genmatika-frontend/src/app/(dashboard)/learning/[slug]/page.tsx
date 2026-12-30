"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  HelpCircle,
  Loader2,
  MessageSquare,
  Pencil,
  PlayCircle,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Video,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { YouTubeEmbedPlayer } from "@/components/video/YouTubeEmbedPlayer";
import { CourseFormModal } from "@/components/learning/CourseFormModal";
import { ModuleFormModal } from "@/components/learning/ModuleFormModal";
import { LessonFormModal } from "@/components/learning/LessonFormModal";
import { AssignmentFormModal } from "@/components/learning/AssignmentFormModal";
import { QuizFormModal } from "@/components/learning/QuizFormModal";
import {
  useCreateDiscussionMutation,
  useDeleteAssignmentMutation,
  useDeleteCourseMutation,
  useDeleteLessonMutation,
  useDeleteModuleMutation,
  useDeleteQuizMutation,
  useEnrollCourseMutation,
  useGetAssignmentSubmissionsQuery,
  useGetCourseDetailQuery,
  useGetDiscussionsQuery,
  useGradeSubmissionMutation,
  useSubmitAssignmentMutation,
  useSubmitQuizMutation,
  useUpdateLessonProgressMutation,
} from "@/store/api/baseApi";
import { useAppSelector } from "@/store";
import type {
  AssignmentItem,
  CourseModuleItem,
  CourseQuizItem,
  LessonItem,
  QuizAttemptResult,
} from "@/lib/types";
import { sanitizeArticleHtml } from "@/lib/html-content";
import { formatShortDate } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

type DeleteTarget =
  | { kind: "course"; id: string; label: string }
  | { kind: "module"; id: string; label: string }
  | { kind: "lesson"; id: string; label: string }
  | { kind: "assignment"; id: string; label: string }
  | { kind: "quiz"; id: string; label: string };

function LessonTypeIcon({ type, className }: { type: LessonItem["lesson_type"]; className?: string }) {
  if (type === "pdf") return <FileText className={className} />;
  if (type === "live_link") return <Video className={className} />;
  if (type === "article") return <BookOpen className={className} />;
  return <PlayCircle className={className} />;
}

function MentorGradingSection({ assignment }: { assignment: AssignmentItem }) {
  const {
    data: subsRes,
    isLoading,
    isError: subsError,
    error: subsErr,
  } = useGetAssignmentSubmissionsQuery(assignment.id);
  const [gradeSubmission, { isLoading: isGrading }] = useGradeSubmissionMutation();
  const [activeSubId, setActiveSubId] = useState<string | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState("");
  const [gradedMsg, setGradedMsg] = useState<string | null>(null);

  const submissions = subsRes?.data ?? [];

  const openGrader = (subId: string) => {
    setActiveSubId(subId);
    setGradedMsg(null);
    const initial: Record<string, number> = {};
    assignment.rubric_criteria.forEach((c) => {
      initial[c.id] = 85;
    });
    setScores(initial);
    setFeedback("Karya sudah baik, terus tingkatkan ketajaman verifikasi fakta.");
  };

  const handleGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubId) return;
    const criteria_scores = assignment.rubric_criteria.map((c) => ({
      criterion_id: c.id,
      score: Number(scores[c.id] ?? 80),
    }));
    try {
      const res = await gradeSubmission({
        submissionId: activeSubId,
        criteria_scores,
        feedback,
        status: "graded",
      }).unwrap();
      const msg = `Nilai rubrik tersimpan: ${res.data.score} untuk ${res.data.user_name}`;
      setGradedMsg(msg);
      notify.success(msg);
      setActiveSubId(null);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal menyimpan nilai rubrik. Silakan coba lagi."));
    }
  };

  return (
    <div className="mt-6 rounded border border-[var(--border-subtle)] bg-slate-50/70 p-4 dark:bg-slate-900/50">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-sm font-bold text-[#0B2857] dark:text-sky-200">
          Panel Penilaian Rubrik Mentor ({submissions.length} Pengumpulan)
        </h4>
        <Badge variant="info">Rubrik Berbobot</Badge>
      </div>

      {gradedMsg && (
        <div className="mb-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold text-[#159B79]">
          {gradedMsg}
        </div>
      )}

      {isLoading ? (
        <p className="text-xs text-[var(--text-muted)]">Memuat daftar pengumpulan...</p>
      ) : subsError ? (
        <p className="text-xs text-[#DC2626]">
          {getApiErrorMessage(subsErr, "Gagal memuat daftar pengumpulan tugas.")}
        </p>
      ) : submissions.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">Belum ada peserta yang mengumpulkan tugas ini.</p>
      ) : (
        <div className="space-y-3">
          {submissions.map((sub) => (
            <div
              key={sub.id}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold">{sub.user_name}</span>
                  <span className="ml-2 text-xs text-[var(--text-muted)]">
                    {formatShortDate(sub.submitted_at)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {sub.score != null && (
                    <Badge variant="success">Skor: {sub.score}</Badge>
                  )}
                  <Badge variant={sub.status === "graded" ? "success" : "warning"}>
                    {sub.status}
                  </Badge>
                  {assignment.rubric_criteria.length > 0 && (
                    <Button size="sm" variant="electric" onClick={() => openGrader(sub.id)}>
                      Nilai Rubrik
                    </Button>
                  )}
                </div>
              </div>
              <p className="mt-2 text-xs text-[var(--text-secondary)]">{sub.submission_text}</p>
              {sub.repo_or_demo_url && (
                <a
                  href={sub.repo_or_demo_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#1688D4] hover:underline"
                >
                  {sub.repo_or_demo_url} <ExternalLink className="h-3 w-3" />
                </a>
              )}

              {activeSubId === sub.id && (
                <form
                  onSubmit={handleGrade}
                  className="mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3"
                >
                  {assignment.rubric_criteria.map((c) => (
                    <div key={c.id} className="grid grid-cols-12 items-center gap-2 text-xs">
                      <div className="col-span-8">
                        <span className="font-semibold">{c.criterion_name}</span>{" "}
                        <span className="text-[var(--text-muted)]">(Bobot {c.weight}%)</span>
                      </div>
                      <div className="col-span-4">
                        <Input
                          type="number"
                          min={0}
                          max={c.max_points}
                          value={scores[c.id] ?? 85}
                          onChange={(e) =>
                            setScores((prev) => ({ ...prev, [c.id]: Number(e.target.value) }))
                          }
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Umpan Balik Mentor</label>
                    <Input
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => setActiveSubId(null)}>
                      Batal
                    </Button>
                    <Button type="submit" size="sm" variant="success" disabled={isGrading}>
                      {isGrading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Simpan Nilai Rubrik
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CoursePlayerPage() {
  const params = useParams<{ slug: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const slug = params.slug;

  const wsPrefix = pathname.startsWith("/admin")
    ? "/admin"
    : pathname.startsWith("/school")
      ? "/school"
      : pathname.startsWith("/portal")
        ? "/portal"
        : "";
  const learningHomeHref = `${wsPrefix}/learning`;
  const workspaceHome =
    wsPrefix === "/admin"
      ? { label: "Backoffice", href: "/admin", sectionLabel: "Studio Kurikulum" }
      : wsPrefix === "/school"
        ? { label: "Workspace Sekolah", href: "/school", sectionLabel: "Kurikulum & LMS" }
        : wsPrefix === "/portal"
          ? { label: "Portal Peserta", href: "/portal", sectionLabel: "Kursus & Materi" }
          : { label: "GENMATIKA", href: "/dashboard", sectionLabel: "GM-LEARN" };

  const user = useAppSelector((s) => s.auth.user);
  const roles = user?.roles ?? [];
  const hasManageRole = roles.some((r) => ["super_admin", "admin", "course_manager"].includes(r));
  const hasGradeRole = roles.some((r) =>
    ["super_admin", "admin", "course_manager", "mentor"].includes(r),
  );
  const hasStaffRole = roles.some((r) =>
    ["super_admin", "admin", "course_manager", "school_admin", "mentor"].includes(r),
  );
  const hasLearnerRole = roles.some((r) => ["student", "alumni"].includes(r));
  const canManage = hasManageRole && wsPrefix !== "/portal";
  const canGrade = hasGradeRole && wsPrefix !== "/portal";
  const showLearnerControls =
    wsPrefix !== "/admin" && wsPrefix !== "/school" && (hasLearnerRole || !hasStaffRole);

  const {
    data: courseRes,
    isLoading,
    isError: courseError,
    error: courseErr,
    refetch: refetchCourse,
  } = useGetCourseDetailQuery(slug);
  const course = courseRes?.data;

  useEffect(() => {
    if (courseError) {
      notify.error(
        getApiErrorMessage(courseErr, "Gagal memuat detail course. Silakan coba muat ulang."),
      );
    }
  }, [courseError, courseErr]);

  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "discussion" | "assignment" | "quiz">(
    "overview",
  );

  // Discussion state
  const [discBody, setDiscBody] = useState("");
  const [replyToId, setReplyToId] = useState<string | null>(null);

  // Assignment submission state
  const [subText, setSubText] = useState("");
  const [subUrl, setSubUrl] = useState("");
  const [subNotice, setSubNotice] = useState<string | null>(null);

  // Quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizResults, setQuizResults] = useState<Record<string, QuizAttemptResult>>({});

  // Management modals state
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [modModalOpen, setModModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<CourseModuleItem | null>(null);
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [defaultLessonModuleId, setDefaultLessonModuleId] = useState<string | undefined>(undefined);
  const [editingLesson, setEditingLesson] = useState<LessonItem | null>(null);
  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<AssignmentItem | null>(null);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const { data: discussionsRes } = useGetDiscussionsQuery(course?.id ?? "", {
    skip: !course?.id,
  });

  const [enrollCourse, { isLoading: isEnrolling }] = useEnrollCourseMutation();
  const [updateProgress] = useUpdateLessonProgressMutation();
  const [createDiscussion, { isLoading: isPostingDisc }] = useCreateDiscussionMutation();
  const [submitAssignment, { isLoading: isSubmittingAssign }] = useSubmitAssignmentMutation();
  const [submitQuiz, { isLoading: isSubmittingQuiz }] = useSubmitQuizMutation();
  const [deleteCourse, { isLoading: isDeletingCourse }] = useDeleteCourseMutation();
  const [deleteModule, { isLoading: isDeletingModule }] = useDeleteModuleMutation();
  const [deleteLesson, { isLoading: isDeletingLesson }] = useDeleteLessonMutation();
  const [deleteAssignment, { isLoading: isDeletingAssignment }] = useDeleteAssignmentMutation();
  const [deleteQuiz, { isLoading: isDeletingQuiz }] = useDeleteQuizMutation();

  const isDeletingAny =
    isDeletingCourse ||
    isDeletingModule ||
    isDeletingLesson ||
    isDeletingAssignment ||
    isDeletingQuiz;

  const allLessons = useMemo(
    () => (course?.modules ?? []).flatMap((m) => m.lessons),
    [course],
  );

  useEffect(() => {
    if (allLessons.length === 0) {
      setSelectedLessonId(null);
      return;
    }
    if (!selectedLessonId || !allLessons.some((l) => l.id === selectedLessonId)) {
      setSelectedLessonId(allLessons[0].id);
    }
  }, [allLessons, selectedLessonId]);

  const currentLesson: LessonItem | undefined =
    allLessons.find((l) => l.id === selectedLessonId) || allLessons[0];

  const handleEnroll = async () => {
    if (!course) return;
    try {
      await enrollCourse(course.id).unwrap();
      notify.success("Berhasil mendaftar ke course ini! Selamat belajar.");
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal mendaftar ke course. Silakan coba lagi."));
    }
  };

  const handleSyncProgress = async (lessonId: string, watchedSeconds: number, completed: boolean) => {
    try {
      await updateProgress({ lessonId, watched_seconds: watchedSeconds, completed }).unwrap();
      if (completed) {
        notify.success("Materi ditandai selesai!");
      }
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal memperbarui progres belajar."));
    }
  };

  const handlePostDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course) return;
    if (!discBody.trim()) {
      notify.warning("Mohon tulis pertanyaan atau tanggapan terlebih dahulu.");
      return;
    }
    try {
      await createDiscussion({
        courseId: course.id,
        body: discBody.trim(),
        lesson_id: currentLesson?.id,
        parent_id: replyToId || undefined,
      }).unwrap();
      notify.success(
        replyToId ? "Balasan diskusi berhasil dikirim." : "Pertanyaan berhasil dikirim ke forum Q&A.",
      );
      setDiscBody("");
      setReplyToId(null);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal mengirim diskusi. Silakan coba lagi."));
    }
  };

  const handleAssignmentSubmit = async (e: React.FormEvent, assignmentId: string) => {
    e.preventDefault();
    if (!subText.trim()) {
      notify.warning("Mohon isi ringkasan hasil proyek terlebih dahulu.");
      return;
    }
    try {
      await submitAssignment({
        assignmentId,
        submission_text: subText.trim(),
        repo_or_demo_url: subUrl.trim() || undefined,
      }).unwrap();
      const msg = "Tugas proyek berhasil dikumpulkan dan siap dinilai mentor!";
      setSubNotice(msg);
      notify.success(msg);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal mengumpulkan tugas proyek. Silakan coba lagi."));
    }
  };

  const handleQuizSubmit = async (quizId: string, questionIds: string[]) => {
    const unanswered = questionIds.filter((qid) => quizAnswers[qid] === undefined).length;
    if (unanswered > 0) {
      notify.warning(`Mohon jawab semua pertanyaan kuis (${unanswered} pertanyaan belum dijawab).`);
      return;
    }
    const answers = questionIds.map((qid) => ({
      question_id: qid,
      selected_index: quizAnswers[qid] ?? -1,
    }));
    try {
      const res = await submitQuiz({ quizId, answers }).unwrap();
      setQuizResults((prev) => ({ ...prev, [quizId]: res.data }));
      if (res.data.passed) {
        notify.success(`Selamat! Anda lulus kuis dengan skor ${res.data.score}.`);
      } else {
        notify.info(`Jawaban kuis tersimpan. Skor Anda: ${res.data.score}.`);
      }
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal mengirim jawaban kuis. Silakan coba lagi."));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === "course") {
        await deleteCourse(deleteTarget.id).unwrap();
        notify.success("Course berhasil diarsipkan.");
        setDeleteTarget(null);
        router.replace(learningHomeHref);
        return;
      }
      if (deleteTarget.kind === "module") {
        await deleteModule(deleteTarget.id).unwrap();
        notify.success("Modul beserta seluruh materinya berhasil dihapus.");
      } else if (deleteTarget.kind === "lesson") {
        await deleteLesson(deleteTarget.id).unwrap();
        notify.success("Materi berhasil dihapus.");
      } else if (deleteTarget.kind === "assignment") {
        await deleteAssignment(deleteTarget.id).unwrap();
        notify.success("Tugas proyek berhasil dihapus.");
      } else if (deleteTarget.kind === "quiz") {
        await deleteQuiz(deleteTarget.id).unwrap();
        notify.success("Kuis dasar berhasil dihapus.");
      }
      setDeleteTarget(null);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal menghapus data. Silakan coba lagi."));
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (courseError) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-[#DC2626]">
          {getApiErrorMessage(courseErr, "Gagal memuat detail course. Silakan coba lagi.")}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" onClick={() => refetchCourse()}>
            Muat Ulang
          </Button>
          <Button asChild>
            <Link href={learningHomeHref}>Kembali ke {workspaceHome.sectionLabel}</Link>
          </Button>
        </div>
      </Card>
    );
  }

  if (!course) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm text-[var(--text-muted)]">Course tidak ditemukan.</p>
        <Button className="mt-4" asChild>
          <Link href={learningHomeHref}>Kembali ke {workspaceHome.sectionLabel}</Link>
        </Button>
      </Card>
    );
  }

  const discussions = discussionsRes?.data ?? [];
  const rootDiscussions = discussions.filter((d) => !d.parent_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href={learningHomeHref}>
            <ArrowLeft className="h-4 w-4" /> {workspaceHome.sectionLabel}
          </Link>
        </Button>

        {showLearnerControls ? (
          !course.is_enrolled ? (
            <Button variant="cta" size="sm" disabled={isEnrolling} onClick={handleEnroll}>
              {isEnrolling && <Loader2 className="h-4 w-4 animate-spin" />}
              Daftar ke Course Ini
            </Button>
          ) : (
            <div className="flex items-center gap-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs">
              <span className="text-[var(--text-muted)]">Progres Anda:</span>
              <div className="h-2 w-28 overflow-hidden rounded-sm bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-sm bg-[#159B79]"
                  style={{ width: `${Math.min(100, course.progress_percentage)}%` }}
                />
              </div>
              <span className="font-bold text-[#159B79]">
                {Math.round(course.progress_percentage)}%
              </span>
            </div>
          )
        ) : (
          <div className="flex items-center gap-2">
            <Badge variant={canManage ? "info" : "outline"} className="gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              {canManage ? "Mode Studio Kurikulum" : "Pratinjau Pengelola / Mentor"}
            </Badge>
            <Badge variant={course.status === "published" ? "success" : "warning"}>
              {course.status === "published" ? "Terbit" : course.status === "draft" ? "Draf" : course.status}
            </Badge>
          </div>
        )}
      </div>

      <PageHeader
        title={course.title}
        subtitle={`${course.category_name || "GENMATIKA LMS"} • Level ${course.level} • ${course.duration_hours} Jam • Passing Score ${course.passing_score}`}
        breadcrumbs={[
          { label: workspaceHome.label, href: workspaceHome.href },
          { label: workspaceHome.sectionLabel, href: learningHomeHref },
          { label: course.title },
        ]}
        actions={
          canManage && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setCourseModalOpen(true)}>
                <Pencil className="h-3.5 w-3.5" /> Edit Course
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="border-red-200 text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626] dark:border-red-900/60 dark:hover:bg-red-950/30"
                onClick={() =>
                  setDeleteTarget({ kind: "course", id: course.id, label: course.title })
                }
              >
                <Trash2 className="h-3.5 w-3.5" /> Hapus Course
              </Button>
            </div>
          )
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Main Learning Stage (8 Cols) */}
        <div className="space-y-5 xl:col-span-8">
          <Card>
            <CardContent className="p-5">
              {currentLesson ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge variant="info" className="uppercase">
                          {currentLesson.lesson_type.replace("_", " ")}
                        </Badge>
                        {currentLesson.is_preview && <Badge variant="outline">Pratinjau</Badge>}
                        <span className="text-xs text-[var(--text-muted)]">
                          {currentLesson.duration_minutes} menit
                        </span>
                      </div>
                      <h2 className="text-lg font-bold text-[var(--text-primary)]">
                        {currentLesson.title}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canManage && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingLesson(currentLesson);
                              setDefaultLessonModuleId(currentLesson.module_id);
                              setLessonModalOpen(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" /> Edit Materi
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/30"
                            onClick={() =>
                              setDeleteTarget({
                                kind: "lesson",
                                id: currentLesson.id,
                                label: currentLesson.title,
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Hapus
                          </Button>
                        </>
                      )}

                      {showLearnerControls && currentLesson.lesson_type !== "youtube_video" && (
                        <Button
                          size="sm"
                          variant={
                            currentLesson.progress_status === "completed" ? "outline" : "success"
                          }
                          onClick={() => handleSyncProgress(currentLesson.id, 600, true)}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {currentLesson.progress_status === "completed"
                            ? "Sudah Selesai"
                            : "Tandai Selesai"}
                        </Button>
                      )}
                    </div>
                  </div>

                  {currentLesson.lesson_type === "youtube_video" &&
                  (currentLesson.video_external_id || currentLesson.video_url) ? (
                    <YouTubeEmbedPlayer
                      videoIdOrUrl={
                        currentLesson.video_external_id || currentLesson.video_url || ""
                      }
                      title={currentLesson.title}
                      initialWatchedSeconds={
                        showLearnerControls ? currentLesson.watched_seconds : 0
                      }
                      isCompleted={
                        showLearnerControls && currentLesson.progress_status === "completed"
                      }
                      onSyncProgress={
                        showLearnerControls
                          ? (sec, done) => handleSyncProgress(currentLesson.id, sec, done)
                          : undefined
                      }
                    />
                  ) : currentLesson.lesson_type === "pdf" ? (
                    <div className="space-y-4">
                      <div className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-6 text-center dark:bg-slate-900/50">
                        <FileText className="mx-auto h-10 w-10 text-[#1688D4]" />
                        <h3 className="mt-2 font-semibold">Modul Dokumen PDF</h3>
                        {currentLesson.pdf_url ? (
                          <Button variant="electric" size="sm" className="mt-4" asChild>
                            <a href={currentLesson.pdf_url} target="_blank" rel="noreferrer">
                              Buka / Unduh PDF <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        ) : (
                          <p className="mt-1 text-xs text-[var(--text-muted)]">
                            Tautan dokumen PDF belum ditambahkan.
                          </p>
                        )}
                      </div>
                      {currentLesson.content_markdown && (
                        <div
                          className="genmatika-prose rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5"
                          dangerouslySetInnerHTML={{
                            __html: sanitizeArticleHtml(currentLesson.content_markdown),
                          }}
                        />
                      )}
                    </div>
                  ) : currentLesson.lesson_type === "live_link" ? (
                    <div className="space-y-4">
                      <div className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-6 text-center dark:bg-slate-900/50">
                        <Video className="mx-auto h-10 w-10 text-[#FF9418]" />
                        <h3 className="mt-2 font-semibold">Sesi Live Class / Mentoring</h3>
                        {currentLesson.live_meeting_url ? (
                          <Button variant="cta" size="sm" className="mt-4" asChild>
                            <a
                              href={currentLesson.live_meeting_url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Gabung Ruang Meeting <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        ) : (
                          <p className="mt-1 text-xs text-[var(--text-muted)]">
                            Tautan ruang meeting belum ditambahkan.
                          </p>
                        )}
                      </div>
                      {currentLesson.content_markdown && (
                        <div
                          className="genmatika-prose rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5"
                          dangerouslySetInnerHTML={{
                            __html: sanitizeArticleHtml(currentLesson.content_markdown),
                          }}
                        />
                      )}
                    </div>
                  ) : (
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50/50 p-6 dark:bg-slate-900/40">
                      {currentLesson.content_markdown ? (
                        <div
                          className="genmatika-prose"
                          dangerouslySetInnerHTML={{
                            __html: sanitizeArticleHtml(currentLesson.content_markdown),
                          }}
                        />
                      ) : (
                        <p className="text-sm text-[var(--text-muted)]">
                          Konten materi belum tersedia.
                          {canManage ? ' Klik "Edit Materi" untuk mulai menulis.' : ""}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-12 text-center text-sm text-[var(--text-muted)]">
                  Course ini belum memiliki materi.
                  {canManage ? " Tambahkan modul & lesson di panel kanan." : ""}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Interactive Tabs */}
          <Card>
            <div className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)] px-4 pt-3">
              {[
                { id: "overview", label: "Ringkasan", icon: BookOpen },
                { id: "discussion", label: `Forum Q&A (${discussions.length})`, icon: MessageSquare },
                {
                  id: "assignment",
                  label: `Tugas & Rubrik (${course.assignments.length})`,
                  icon: ClipboardList,
                },
                { id: "quiz", label: `Kuis Dasar (${course.quizzes.length})`, icon: HelpCircle },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id as typeof activeTab)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                      active
                        ? "border-[#1688D4] text-[#1688D4]"
                        : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            <CardContent className="p-5">
              {activeTab === "overview" && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-3 dark:bg-slate-900/40">
                      <div className="text-[11px] text-[var(--text-muted)]">Total Modul</div>
                      <div className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                        {course.modules.length}
                      </div>
                    </div>
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-3 dark:bg-slate-900/40">
                      <div className="text-[11px] text-[var(--text-muted)]">Total Materi</div>
                      <div className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                        {allLessons.length}
                      </div>
                    </div>
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-3 dark:bg-slate-900/40">
                      <div className="text-[11px] text-[var(--text-muted)]">Durasi Estimasi</div>
                      <div className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                        {course.duration_hours} Jam
                      </div>
                    </div>
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-3 dark:bg-slate-900/40">
                      <div className="text-[11px] text-[var(--text-muted)]">Passing Score</div>
                      <div className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
                        {course.passing_score}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Deskripsi Course
                    </h3>
                    {course.description ? (
                      <div
                        className="genmatika-prose"
                        dangerouslySetInnerHTML={{
                          __html: sanitizeArticleHtml(course.description),
                        }}
                      />
                    ) : (
                      <p className="text-sm text-[var(--text-muted)]">
                        Belum ada deskripsi course.
                      </p>
                    )}
                  </div>

                  {currentLesson &&
                    currentLesson.lesson_type !== "article" &&
                    currentLesson.content_markdown && (
                      <div className="border-t border-[var(--border-subtle)] pt-4">
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                          Catatan Materi Ini
                        </h3>
                        <div
                          className="genmatika-prose"
                          dangerouslySetInnerHTML={{
                            __html: sanitizeArticleHtml(currentLesson.content_markdown),
                          }}
                        />
                      </div>
                    )}
                </div>
              )}

              {activeTab === "discussion" && (
                <div className="space-y-5">
                  <form onSubmit={handlePostDiscussion} className="space-y-2">
                    {replyToId && (
                      <div className="flex items-center justify-between rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-1.5 text-xs text-[#1688D4] dark:bg-slate-900/50">
                        <span>Membalas thread diskusi...</span>
                        <button
                          type="button"
                          onClick={() => setReplyToId(null)}
                          className="cursor-pointer underline"
                        >
                          Batal
                        </button>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Input
                        value={discBody}
                        onChange={(e) => setDiscBody(e.target.value)}
                        placeholder="Ajukan pertanyaan atau bantu jawab diskusi peserta..."
                      />
                      <Button type="submit" variant="electric" disabled={isPostingDisc}>
                        {isPostingDisc ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                        Kirim
                      </Button>
                    </div>
                  </form>

                  <div className="space-y-4">
                    {rootDiscussions.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        Belum ada pertanyaan di forum Q&amp;A course ini.
                      </p>
                    ) : (
                      rootDiscussions.map((d) => {
                        const replies = discussions.filter((r) => r.parent_id === d.id);
                        return (
                          <div
                            key={d.id}
                            className="rounded border border-[var(--border-subtle)] p-4"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {d.user_name}
                                </span>
                                <Badge variant={d.user_role === "mentor" ? "info" : "default"}>
                                  {d.user_role}
                                </Badge>
                              </div>
                              <button
                                type="button"
                                onClick={() => setReplyToId(d.id)}
                                className="cursor-pointer font-medium text-[#1688D4] hover:underline"
                              >
                                Balas
                              </button>
                            </div>
                            <p className="mt-2 text-sm text-[var(--text-secondary)]">{d.body}</p>
                            {replies.length > 0 && (
                              <div className="mt-3 space-y-2 border-l-2 border-[var(--border-subtle)] pl-4">
                                {replies.map((rep) => (
                                  <div
                                    key={rep.id}
                                    className="rounded bg-slate-50 p-3 text-xs dark:bg-slate-900/50"
                                  >
                                    <div className="flex items-center gap-2 font-semibold">
                                      <span>{rep.user_name}</span>
                                      <Badge variant="success">{rep.user_role}</Badge>
                                    </div>
                                    <p className="mt-1 text-[var(--text-secondary)]">{rep.body}</p>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {activeTab === "assignment" && (
                <div className="space-y-6">
                  {canManage && (
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="cta"
                        onClick={() => {
                          setEditingAssignment(null);
                          setAssignmentModalOpen(true);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" /> Tambah Tugas
                      </Button>
                    </div>
                  )}

                  {course.assignments.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      Belum ada tugas proyek untuk course ini.
                    </p>
                  ) : (
                    course.assignments.map((assign) => (
                      <div
                        key={assign.id}
                        className="space-y-4 rounded border border-[var(--border-subtle)] p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-[var(--text-primary)]">
                                {assign.title}
                              </h3>
                              <Badge variant="outline">Maks. {assign.max_score} poin</Badge>
                              {assign.deadline_at && (
                                <Badge variant="warning">
                                  Tenggat: {formatShortDate(assign.deadline_at)}
                                </Badge>
                              )}
                              {showLearnerControls && assign.my_submission && (
                                <Badge
                                  variant={
                                    assign.my_submission.status === "graded"
                                      ? "success"
                                      : "warning"
                                  }
                                >
                                  {assign.my_submission.status === "graded"
                                    ? `Dinilai: ${assign.my_submission.score}`
                                    : "Sudah Dikumpulkan"}
                                </Badge>
                              )}
                            </div>
                            {assign.description && (
                              <div
                                className="genmatika-prose text-xs"
                                dangerouslySetInnerHTML={{
                                  __html: sanitizeArticleHtml(assign.description),
                                }}
                              />
                            )}
                          </div>

                          {canManage && (
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingAssignment(assign);
                                  setAssignmentModalOpen(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" /> Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/30"
                                onClick={() =>
                                  setDeleteTarget({
                                    kind: "assignment",
                                    id: assign.id,
                                    label: assign.title,
                                  })
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </div>

                        {/* Weighted Rubric Criteria */}
                        {assign.rubric_criteria.length > 0 && (
                          <div className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-4 dark:bg-slate-900/40">
                            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                              {assign.rubric_name || "Rubrik Penilaian Berbobot"}
                            </div>
                            <div className="space-y-2">
                              {assign.rubric_criteria.map((c) => (
                                <div
                                  key={c.id}
                                  className="flex items-center justify-between gap-3 text-xs"
                                >
                                  <div>
                                    <span className="font-semibold text-[var(--text-primary)]">
                                      {c.criterion_name}
                                    </span>
                                    {c.description && (
                                      <span className="ml-2 text-[var(--text-muted)]">
                                        — {c.description}
                                      </span>
                                    )}
                                  </div>
                                  <Badge variant="info">Bobot {c.weight}%</Badge>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {showLearnerControls && assign.my_submission?.feedback && (
                          <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs text-[#159B79] dark:bg-slate-900/50">
                            <strong>Umpan Balik Mentor:</strong> {assign.my_submission.feedback}
                          </div>
                        )}

                        {/* Student Submission Form — Learner Mode Only */}
                        {showLearnerControls && (
                          <form
                            onSubmit={(e) => handleAssignmentSubmit(e, assign.id)}
                            className="space-y-3 rounded border border-[var(--border-subtle)] p-4"
                          >
                            <div className="text-xs font-bold text-[var(--text-primary)]">
                              Kumpulkan Karya / Proyek Anda
                            </div>
                            <textarea
                              rows={3}
                              value={subText}
                              onChange={(e) => setSubText(e.target.value)}
                              placeholder="Ringkasan hasil proyek atau jawaban studi kasus..."
                              required
                              className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
                            />
                            <Input
                              value={subUrl}
                              onChange={(e) => setSubUrl(e.target.value)}
                              placeholder="Tautan GitHub / Demo / Dokumen (opsional)"
                            />
                            {subNotice && (
                              <p className="text-xs font-medium text-[#159B79]">{subNotice}</p>
                            )}
                            <Button
                              type="submit"
                              variant="cta"
                              size="sm"
                              disabled={isSubmittingAssign}
                            >
                              {isSubmittingAssign && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              Kirim Tugas Proyek
                            </Button>
                          </form>
                        )}

                        {canGrade && <MentorGradingSection assignment={assign} />}
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === "quiz" && (
                <div className="space-y-6">
                  {canManage && (
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="cta"
                        onClick={() => {
                          setEditingQuizId(null);
                          setQuizModalOpen(true);
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" /> Tambah Kuis
                      </Button>
                    </div>
                  )}

                  {course.quizzes.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      Belum ada kuis dasar pada course ini.
                    </p>
                  ) : (
                    course.quizzes.map((quiz: CourseQuizItem) => {
                      const quizResult = quizResults[quiz.id];
                      return (
                        <div
                          key={quiz.id}
                          className="space-y-4 rounded border border-[var(--border-subtle)] p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h3 className="text-base font-bold text-[var(--text-primary)]">
                                {quiz.title}
                              </h3>
                              <p className="text-xs text-[var(--text-muted)]">
                                {quiz.description} • KKM: {quiz.passing_score} •{" "}
                                {quiz.time_limit_minutes} menit • {quiz.questions.length} soal
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {showLearnerControls && quiz.best_score != null && (
                                <Badge variant={quiz.passed ? "success" : "warning"}>
                                  Skor Terbaik: {quiz.best_score}
                                </Badge>
                              )}
                              {!showLearnerControls && (
                                <Badge variant="outline">Pratinjau Soal</Badge>
                              )}
                              {canManage && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setEditingQuizId(quiz.id);
                                      setQuizModalOpen(true);
                                    }}
                                  >
                                    <Pencil className="h-3.5 w-3.5" /> Edit
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/30"
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: "quiz",
                                        id: quiz.id,
                                        label: quiz.title,
                                      })
                                    }
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>

                          {showLearnerControls && quizResult && (
                            <div
                              className={`rounded border border-[var(--border-subtle)] bg-slate-50 p-4 text-sm dark:bg-slate-900/50 ${
                                quizResult.passed
                                  ? "text-[#159B79]"
                                  : "text-amber-700 dark:text-amber-400"
                              }`}
                            >
                              <div className="font-bold">
                                Skor Anda: {quizResult.score} ({quizResult.correct_count}/
                                {quizResult.total_questions} benar) —{" "}
                                {quizResult.passed ? "LULUS!" : "Belum Mencapai KKM"}
                              </div>
                            </div>
                          )}

                          <div className="space-y-4">
                            {quiz.questions.map((q, qIdx) => {
                              const review = showLearnerControls
                                ? quizResult?.reviews.find((r) => r.question_id === q.id)
                                : undefined;
                              return (
                                <div
                                  key={q.id}
                                  className="rounded border border-[var(--border-subtle)] p-4"
                                >
                                  <div className="text-sm font-semibold">
                                    {qIdx + 1}. {q.question_text}
                                  </div>
                                  <div className="mt-3 space-y-2">
                                    {q.options.map((opt, optIdx) =>
                                      showLearnerControls ? (
                                        <label
                                          key={optIdx}
                                          className={`flex cursor-pointer items-center gap-2.5 rounded border px-3 py-2 text-xs transition-colors ${
                                            quizAnswers[q.id] === optIdx
                                              ? "border-[#0B2857] bg-slate-100 font-semibold dark:border-slate-400 dark:bg-slate-800"
                                              : "border-[var(--border-subtle)] hover:bg-slate-50 dark:hover:bg-slate-800"
                                          }`}
                                        >
                                          <input
                                            type="radio"
                                            name={`quiz-${q.id}`}
                                            checked={quizAnswers[q.id] === optIdx}
                                            onChange={() =>
                                              setQuizAnswers((prev) => ({
                                                ...prev,
                                                [q.id]: optIdx,
                                              }))
                                            }
                                            className="accent-[#0B2857]"
                                          />
                                          <span>{opt}</span>
                                        </label>
                                      ) : (
                                        <div
                                          key={optIdx}
                                          className="flex items-center gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50/50 px-3 py-2 text-xs text-[var(--text-secondary)] dark:bg-slate-900/40"
                                        >
                                          <span className="font-mono font-semibold text-[var(--text-muted)]">
                                            {String.fromCharCode(65 + optIdx)}.
                                          </span>
                                          <span>{opt}</span>
                                        </div>
                                      ),
                                    )}
                                  </div>
                                  {review && (
                                    <div
                                      className={`mt-2.5 rounded-sm border border-[var(--border-subtle)] bg-slate-50 px-3 py-1.5 text-xs dark:bg-slate-900/50 ${
                                        review.is_correct ? "text-[#159B79]" : "text-[#DC2626]"
                                      }`}
                                    >
                                      {review.is_correct ? "Benar! " : "Kurang tepat. "}
                                      {review.explanation}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {showLearnerControls && (
                            <Button
                              variant="cta"
                              disabled={isSubmittingQuiz}
                              onClick={() =>
                                handleQuizSubmit(
                                  quiz.id,
                                  quiz.questions.map((q) => q.id),
                                )
                              }
                            >
                              {isSubmittingQuiz && <Loader2 className="h-4 w-4 animate-spin" />}
                              Kirim Jawaban Kuis
                            </Button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Curriculum Sidebar (4 Cols) */}
        <div className="space-y-4 xl:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Kurikulum Course</CardTitle>
              {canManage && (
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingModule(null);
                      setModModalOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" /> Modul
                  </Button>

                  {course.modules.length > 0 && (
                    <Button
                      size="sm"
                      variant="electric"
                      onClick={() => {
                        setEditingLesson(null);
                        setDefaultLessonModuleId(course.modules[0].id);
                        setLessonModalOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" /> Lesson
                    </Button>
                  )}
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {course.modules.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                  Belum ada modul.
                  {canManage ? ' Klik "+ Modul" untuk menyusun kurikulum.' : ""}
                </p>
              ) : (
                course.modules.map((mod) => (
                  <div key={mod.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 truncate text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                        {mod.title}
                      </div>
                      {canManage && (
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            title="Tambah materi ke modul ini"
                            onClick={() => {
                              setEditingLesson(null);
                              setDefaultLessonModuleId(mod.id);
                              setLessonModalOpen(true);
                            }}
                            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-slate-100 hover:text-[#1688D4] dark:hover:bg-slate-800"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit modul"
                            onClick={() => {
                              setEditingModule(mod);
                              setModModalOpen(true);
                            }}
                            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-slate-100 hover:text-[var(--text-primary)] dark:hover:bg-slate-800"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title="Hapus modul"
                            onClick={() =>
                              setDeleteTarget({
                                kind: "module",
                                id: mod.id,
                                label: mod.title,
                              })
                            }
                            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      {mod.lessons.length === 0 ? (
                        <p className="rounded border border-dashed border-[var(--border-subtle)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
                          Belum ada materi pada modul ini.
                        </p>
                      ) : (
                        mod.lessons.map((lesson) => {
                          const active = currentLesson?.id === lesson.id;
                          const done = showLearnerControls && lesson.progress_status === "completed";
                          return (
                            <div
                              key={lesson.id}
                              className={`flex items-center justify-between gap-1 rounded transition-colors ${
                                active
                                  ? "bg-[#1688D4] text-white"
                                  : "bg-slate-50/70 text-[var(--text-primary)] hover:bg-slate-100 dark:bg-slate-900/50 dark:hover:bg-slate-800"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedLessonId(lesson.id)}
                                className={`flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left text-xs ${
                                  active ? "font-semibold" : ""
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  {done ? (
                                    <CheckCircle2
                                      className={`h-4 w-4 shrink-0 ${
                                        active ? "text-white" : "text-[#159B79]"
                                      }`}
                                    />
                                  ) : (
                                    <LessonTypeIcon
                                      type={lesson.lesson_type}
                                      className="h-4 w-4 shrink-0 opacity-80"
                                    />
                                  )}
                                  <span className="truncate">{lesson.title}</span>
                                </span>
                                <span className="shrink-0 opacity-75">
                                  {lesson.duration_minutes}m
                                </span>
                              </button>

                              {canManage && (
                                <div className="flex shrink-0 items-center gap-0.5 pr-1.5">
                                  <button
                                    type="button"
                                    title="Edit materi"
                                    onClick={() => {
                                      setEditingLesson(lesson);
                                      setDefaultLessonModuleId(lesson.module_id);
                                      setLessonModalOpen(true);
                                    }}
                                    className={`cursor-pointer rounded p-1 transition-colors ${
                                      active
                                        ? "text-white/85 hover:bg-white/20 hover:text-white"
                                        : "text-[var(--text-muted)] hover:bg-slate-200 hover:text-[var(--text-primary)] dark:hover:bg-slate-700"
                                    }`}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Hapus materi"
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: "lesson",
                                        id: lesson.id,
                                        label: lesson.title,
                                      })
                                    }
                                    className={`cursor-pointer rounded p-1 transition-colors ${
                                      active
                                        ? "text-white/85 hover:bg-white/20 hover:text-white"
                                        : "text-[var(--text-muted)] hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/30"
                                    }`}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Authoring Modals */}
      <CourseFormModal
        open={courseModalOpen}
        onOpenChange={setCourseModalOpen}
        editingCourse={course}
        onSaved={(updated) => {
          if (updated.slug !== course.slug) {
            router.replace(`${wsPrefix}/learning/${updated.slug}`);
          }
        }}
      />

      <ModuleFormModal
        open={modModalOpen}
        onOpenChange={setModModalOpen}
        courseId={course.id}
        nextOrderIndex={course.modules.length + 1}
        editingModule={editingModule}
      />

      <LessonFormModal
        open={lessonModalOpen}
        onOpenChange={setLessonModalOpen}
        modules={course.modules}
        defaultModuleId={defaultLessonModuleId}
        editingLesson={editingLesson}
      />

      <AssignmentFormModal
        open={assignmentModalOpen}
        onOpenChange={setAssignmentModalOpen}
        courseId={course.id}
        editingAssignment={editingAssignment}
      />

      <QuizFormModal
        open={quizModalOpen}
        onOpenChange={setQuizModalOpen}
        courseId={course.id}
        quizId={editingQuizId}
      />

      {/* Unified Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {deleteTarget?.kind === "course"
                ? "Arsipkan Course?"
                : deleteTarget?.kind === "module"
                  ? "Hapus Modul?"
                  : deleteTarget?.kind === "lesson"
                    ? "Hapus Materi?"
                    : deleteTarget?.kind === "assignment"
                      ? "Hapus Tugas Proyek?"
                      : "Hapus Kuis Dasar?"}
            </DialogTitle>
            <DialogDescription>
              {deleteTarget?.kind === "course" && (
                <>
                  Course <strong>{deleteTarget.label}</strong> akan diarsipkan dan disembunyikan
                  dari katalog aktif.
                </>
              )}
              {deleteTarget?.kind === "module" && (
                <>
                  Modul <strong>{deleteTarget.label}</strong> beserta seluruh materi di dalamnya
                  akan dihapus permanen.
                </>
              )}
              {deleteTarget?.kind === "lesson" && (
                <>
                  Materi <strong>{deleteTarget.label}</strong> akan dihapus permanen dari modul.
                </>
              )}
              {deleteTarget?.kind === "assignment" && (
                <>
                  Tugas proyek <strong>{deleteTarget.label}</strong> beserta seluruh data
                  pengumpulannya akan dihapus permanen.
                </>
              )}
              {deleteTarget?.kind === "quiz" && (
                <>
                  Kuis dasar <strong>{deleteTarget.label}</strong> beserta pertanyaan dan riwayat
                  percobaannya akan dihapus permanen.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button variant="destructive" disabled={isDeletingAny} onClick={handleConfirmDelete}>
              {isDeletingAny && <Loader2 className="h-4 w-4 animate-spin" />}
              {deleteTarget?.kind === "course" ? "Arsipkan Course" : "Ya, Hapus"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
