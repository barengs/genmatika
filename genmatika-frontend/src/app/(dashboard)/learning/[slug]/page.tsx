"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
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
  PlayCircle,
  Plus,
  Send,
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { YouTubeEmbedPlayer } from "@/components/video/YouTubeEmbedPlayer";
import {
  useCreateDiscussionMutation,
  useCreateLessonMutation,
  useCreateModuleMutation,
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
import type { AssignmentItem, LessonItem, QuizAttemptResult } from "@/lib/types";
import { formatShortDate } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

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
                  <Button size="sm" variant="electric" onClick={() => openGrader(sub.id)}>
                    Nilai Rubrik
                  </Button>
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
  const slug = params.slug;
  const user = useAppSelector((s) => s.auth.user);
  const canManage =
    user?.roles.some((r) => ["super_admin", "admin", "course_manager"].includes(r)) ?? false;
  const canGrade =
    user?.roles.some((r) => ["super_admin", "admin", "course_manager", "mentor"].includes(r)) ??
    false;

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
  const [quizResult, setQuizResult] = useState<QuizAttemptResult | null>(null);

  // Curriculum builder modals
  const [modModalOpen, setModModalOpen] = useState(false);
  const [modTitle, setModTitle] = useState("");
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [lessonModuleId, setLessonModuleId] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonType, setLessonType] = useState("youtube_video");
  const [lessonVideoUrl, setLessonVideoUrl] = useState("");
  const [lessonMarkdown, setLessonMarkdown] = useState("");

  const { data: discussionsRes } = useGetDiscussionsQuery(course?.id ?? "", {
    skip: !course?.id,
  });

  const [enrollCourse, { isLoading: isEnrolling }] = useEnrollCourseMutation();
  const [updateProgress] = useUpdateLessonProgressMutation();
  const [createDiscussion, { isLoading: isPostingDisc }] = useCreateDiscussionMutation();
  const [submitAssignment, { isLoading: isSubmittingAssign }] = useSubmitAssignmentMutation();
  const [submitQuiz, { isLoading: isSubmittingQuiz }] = useSubmitQuizMutation();
  const [createModule, { isLoading: isCreatingMod }] = useCreateModuleMutation();
  const [createLesson, { isLoading: isCreatingLesson }] = useCreateLessonMutation();

  const allLessons = useMemo(
    () => (course?.modules ?? []).flatMap((m) => m.lessons),
    [course],
  );

  useEffect(() => {
    if (!selectedLessonId && allLessons.length > 0) {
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
      setQuizResult(res.data);
      if (res.data.passed) {
        notify.success(`Selamat! Anda lulus kuis dengan skor ${res.data.score}.`);
      } else {
        notify.info(`Jawaban kuis tersimpan. Skor Anda: ${res.data.score}.`);
      }
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal mengirim jawaban kuis. Silakan coba lagi."));
    }
  };

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course) return;
    if (!modTitle.trim()) {
      notify.warning("Judul modul wajib diisi.");
      return;
    }
    try {
      await createModule({
        courseId: course.id,
        title: modTitle.trim(),
        order_index: course.modules.length + 1,
      }).unwrap();
      notify.success("Modul baru berhasil ditambahkan!");
      setModTitle("");
      setModModalOpen(false);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal menambahkan modul baru. Silakan coba lagi."));
    }
  };

  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonModuleId) {
      notify.warning("Silakan pilih modul terlebih dahulu.");
      return;
    }
    if (!lessonTitle.trim()) {
      notify.warning("Judul materi wajib diisi.");
      return;
    }
    if (lessonType === "youtube_video" && !lessonVideoUrl.trim()) {
      notify.warning("Tautan video YouTube wajib diisi.");
      return;
    }
    try {
      await createLesson({
        moduleId: lessonModuleId,
        title: lessonTitle.trim(),
        lesson_type: lessonType,
        video_url: lessonType === "youtube_video" ? lessonVideoUrl.trim() : undefined,
        content_markdown: lessonMarkdown || undefined,
        duration_minutes: 12,
      }).unwrap();
      notify.success("Materi baru berhasil ditambahkan!");
      setLessonTitle("");
      setLessonVideoUrl("");
      setLessonMarkdown("");
      setLessonModalOpen(false);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal menambahkan materi baru. Silakan coba lagi."));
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
            <Link href="/learning">Kembali ke Katalog</Link>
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
          <Link href="/learning">Kembali ke Katalog</Link>
        </Button>
      </Card>
    );
  }

  const discussions = discussionsRes?.data ?? [];
  const rootDiscussions = discussions.filter((d) => !d.parent_id);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/learning">
            <ArrowLeft className="h-4 w-4" /> Katalog Course
          </Link>
        </Button>

        {!course.is_enrolled ? (
          <Button
            variant="cta"
            size="sm"
            disabled={isEnrolling}
            onClick={handleEnroll}
          >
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
            <span className="font-bold text-[#159B79]">{Math.round(course.progress_percentage)}%</span>
          </div>
        )}
      </div>

      <PageHeader
        title={course.title}
        subtitle={`${course.category_name || "GENMATIKA LMS"} • Level ${course.level} • ${course.duration_hours} Jam • Passing Score ${course.passing_score}`}
        breadcrumbs={[
          { label: "GENMATIKA", href: "/dashboard" },
          { label: "GM-LEARN", href: "/learning" },
          { label: course.title },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Main Learning Stage (8 Cols) */}
        <div className="space-y-5 xl:col-span-8">
          <Card>
            <CardContent className="p-5">
              {currentLesson ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Badge variant="info" className="mb-1.5 uppercase">
                        {currentLesson.lesson_type.replace("_", " ")}
                      </Badge>
                      <h2 className="text-lg font-bold text-[var(--text-primary)]">
                        {currentLesson.title}
                      </h2>
                    </div>
                    {currentLesson.lesson_type !== "youtube_video" && (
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

                  {currentLesson.lesson_type === "youtube_video" &&
                  (currentLesson.video_external_id || currentLesson.video_url) ? (
                    <YouTubeEmbedPlayer
                      videoIdOrUrl={
                        currentLesson.video_external_id || currentLesson.video_url || ""
                      }
                      title={currentLesson.title}
                      initialWatchedSeconds={currentLesson.watched_seconds}
                      isCompleted={currentLesson.progress_status === "completed"}
                      onSyncProgress={(sec, done) =>
                        handleSyncProgress(currentLesson.id, sec, done)
                      }
                    />
                  ) : currentLesson.lesson_type === "pdf" ? (
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-6 text-center dark:bg-slate-900/50">
                      <FileText className="mx-auto h-10 w-10 text-[#1688D4]" />
                      <h3 className="mt-2 font-semibold">Modul Dokumen PDF</h3>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {currentLesson.content_markdown}
                      </p>
                      {currentLesson.pdf_url && (
                        <Button variant="electric" size="sm" className="mt-4" asChild>
                          <a href={currentLesson.pdf_url} target="_blank" rel="noreferrer">
                            Buka / Unduh PDF <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      )}
                    </div>
                  ) : currentLesson.lesson_type === "live_link" ? (
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-6 text-center dark:bg-slate-900/50">
                      <Video className="mx-auto h-10 w-10 text-[#FF9418]" />
                      <h3 className="mt-2 font-semibold">Sesi Live Class / Mentoring</h3>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {currentLesson.content_markdown}
                      </p>
                      {currentLesson.live_meeting_url && (
                        <Button variant="cta" size="sm" className="mt-4" asChild>
                          <a href={currentLesson.live_meeting_url} target="_blank" rel="noreferrer">
                            Gabung Ruang Meeting <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-6 text-sm leading-7 whitespace-pre-line text-[var(--text-secondary)] dark:bg-slate-900/40">
                      {currentLesson.content_markdown || "Konten materi belum tersedia."}
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-12 text-center text-sm text-[var(--text-muted)]">
                  Course ini belum memiliki materi. Tambahkan modul & lesson di panel kanan.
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
                    className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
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
                <div className="space-y-3 text-sm text-[var(--text-secondary)]">
                  <p>{currentLesson?.content_markdown || course.description}</p>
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
                          className="underline cursor-pointer"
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
                        Belum ada pertanyaan di forum Q&A course ini.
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
                                className="font-medium text-[#1688D4] hover:underline cursor-pointer"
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
                  {course.assignments.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      Belum ada tugas proyek untuk course ini.
                    </p>
                  ) : (
                    course.assignments.map((assign) => (
                      <div key={assign.id} className="space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold">{assign.title}</h3>
                            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {assign.description}
                            </p>
                          </div>
                          {assign.my_submission && (
                            <Badge
                              variant={
                                assign.my_submission.status === "graded" ? "success" : "warning"
                              }
                            >
                              {assign.my_submission.status === "graded"
                                ? `Dinilai: ${assign.my_submission.score}`
                                : "Sudah Dikumpulkan"}
                            </Badge>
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
                                    <span className="ml-2 text-[var(--text-muted)]">
                                      — {c.description}
                                    </span>
                                  </div>
                                  <Badge variant="info">Bobot {c.weight}%</Badge>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {assign.my_submission?.feedback && (
                          <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs text-[#159B79] dark:bg-slate-900/50">
                            <strong>Umpan Balik Mentor:</strong> {assign.my_submission.feedback}
                          </div>
                        )}

                        {/* Student Submission Form */}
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
                          <Button type="submit" variant="cta" size="sm" disabled={isSubmittingAssign}>
                            {isSubmittingAssign && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Kirim Tugas Proyek
                          </Button>
                        </form>

                        {canGrade && <MentorGradingSection assignment={assign} />}
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === "quiz" && (
                <div className="space-y-6">
                  {course.quizzes.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      Belum ada kuis dasar pada course ini.
                    </p>
                  ) : (
                    course.quizzes.map((quiz) => (
                      <div key={quiz.id} className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold">{quiz.title}</h3>
                            <p className="text-xs text-[var(--text-muted)]">
                              {quiz.description} • KKM: {quiz.passing_score}
                            </p>
                          </div>
                          {quiz.best_score != null && (
                            <Badge variant={quiz.passed ? "success" : "warning"}>
                              Skor Terbaik: {quiz.best_score}
                            </Badge>
                          )}
                        </div>

                        {quizResult && (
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
                            const review = quizResult?.reviews.find((r) => r.question_id === q.id);
                            return (
                              <div
                                key={q.id}
                                className="rounded border border-[var(--border-subtle)] p-4"
                              >
                                <div className="text-sm font-semibold">
                                  {qIdx + 1}. {q.question_text}
                                </div>
                                <div className="mt-3 space-y-2">
                                  {q.options.map((opt, optIdx) => (
                                    <label
                                      key={optIdx}
                                      className={`flex items-center gap-2.5 rounded border px-3 py-2 text-xs cursor-pointer transition-colors ${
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
                                          setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                        }
                                        className="accent-[#0B2857]"
                                      />
                                      <span>{opt}</span>
                                    </label>
                                  ))}
                                </div>
                                {review && (
                                  <div
                                    className={`mt-2.5 rounded-sm border border-[var(--border-subtle)] bg-slate-50 px-3 py-1.5 text-xs dark:bg-slate-900/50 ${
                                      review.is_correct
                                        ? "text-[#159B79]"
                                        : "text-[#DC2626]"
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
                      </div>
                    ))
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
                  <Dialog open={modModalOpen} onOpenChange={setModModalOpen}>
                    <DialogTrigger asChild>
                      <Button size="sm" variant="outline">
                        <Plus className="h-3.5 w-3.5" /> Modul
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Tambah Modul Baru</DialogTitle>
                      </DialogHeader>
                      <form onSubmit={handleCreateModule} className="space-y-3">
                        <Input
                          value={modTitle}
                          onChange={(e) => setModTitle(e.target.value)}
                          placeholder="Judul Modul"
                          required
                        />
                        <Button type="submit" variant="cta" disabled={isCreatingMod}>
                          Simpan Modul
                        </Button>
                      </form>
                    </DialogContent>
                  </Dialog>

                  {course.modules.length > 0 && (
                    <Dialog open={lessonModalOpen} onOpenChange={setLessonModalOpen}>
                      <DialogTrigger asChild>
                        <Button
                          size="sm"
                          variant="electric"
                          onClick={() => setLessonModuleId(course.modules[0].id)}
                        >
                          <Plus className="h-3.5 w-3.5" /> Lesson
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Tambah Lesson (YouTube / Artikel / PDF)</DialogTitle>
                          <DialogDescription>
                            Video pembelajaran menggunakan URL YouTube yang sudah terpublikasi.
                          </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleCreateLesson} className="space-y-3">
                          <select
                            value={lessonModuleId}
                            onChange={(e) => setLessonModuleId(e.target.value)}
                            className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                          >
                            {course.modules.map((m) => (
                              <option key={m.id} value={m.id}>{m.title}</option>
                            ))}
                          </select>
                          <Input
                            value={lessonTitle}
                            onChange={(e) => setLessonTitle(e.target.value)}
                            placeholder="Judul Materi"
                            required
                          />
                          <select
                            value={lessonType}
                            onChange={(e) => setLessonType(e.target.value)}
                            className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                          >
                            <option value="youtube_video">Video YouTube Terpublikasi</option>
                            <option value="article">Artikel Interaktif</option>
                            <option value="pdf">Dokumen PDF</option>
                            <option value="live_link">Tautan Live Class</option>
                          </select>
                          {lessonType === "youtube_video" && (
                            <Input
                              value={lessonVideoUrl}
                              onChange={(e) => setLessonVideoUrl(e.target.value)}
                              placeholder="https://www.youtube.com/watch?v=..."
                              required
                            />
                          )}
                          <textarea
                            rows={3}
                            value={lessonMarkdown}
                            onChange={(e) => setLessonMarkdown(e.target.value)}
                            placeholder="Catatan / isi materi..."
                            className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
                          />
                          <Button type="submit" variant="cta" disabled={isCreatingLesson}>
                            Simpan Lesson
                          </Button>
                        </form>
                      </DialogContent>
                    </Dialog>
                  )}
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {course.modules.map((mod) => (
                <div key={mod.id} className="space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    {mod.title}
                  </div>
                  <div className="space-y-1">
                    {mod.lessons.map((lesson) => {
                      const active = currentLesson?.id === lesson.id;
                      const done = lesson.progress_status === "completed";
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => setSelectedLessonId(lesson.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? "bg-[#1688D4] text-white font-semibold"
                              : "bg-slate-50/70 text-[var(--text-primary)] hover:bg-slate-100 dark:bg-slate-900/50 dark:hover:bg-slate-800"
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
                              <PlayCircle className="h-4 w-4 shrink-0 opacity-75" />
                            )}
                            <span className="truncate">{lesson.title}</span>
                          </span>
                          <span className="shrink-0 opacity-75">{lesson.duration_minutes}m</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
