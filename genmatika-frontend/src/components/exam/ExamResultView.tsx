"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BadgeCheck,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Target,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getApiErrorMessage } from "@/lib/api-error";
import { sanitizeArticleHtml } from "@/lib/html-content";
import { notify } from "@/lib/notify";
import type { ExamResult, ExamResultQuestion } from "@/lib/types";
import { formatDateTimeId, formatScore, QUESTION_TYPE_LABELS, SESSION_STATUS_LABELS } from "./examUtils";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function shortId(value: unknown): string {
  return typeof value === "string" ? `${value.slice(0, 8)}…` : "Opsi";
}

export function describeUserAnswer(q: ExamResultQuestion): string {
  const payload = asRecord(q.answer_payload) ?? {};
  switch (q.question_type) {
    case "multiple_choice":
    case "true_false": {
      if (typeof payload.selected_option_text === "string" && payload.selected_option_text.trim()) {
        const label =
          typeof payload.selected_option_label === "string" && payload.selected_option_label.trim()
            ? `${payload.selected_option_label}. `
            : "";
        return `${label}${payload.selected_option_text}`;
      }
      if (typeof payload.selected_option_label === "string") {
        return payload.selected_option_label;
      }
      if (typeof payload.selected_option_id === "string") {
        return `Opsi terpilih (${shortId(payload.selected_option_id)})`;
      }
      return "Tidak dijawab";
    }
    case "complex_multiple_choice": {
      const texts = asArray(payload.selected_option_texts).filter(
        (v): v is string => typeof v === "string",
      );
      if (texts.length > 0) {
        const labels = asArray(payload.selected_option_labels);
        return texts
          .map((t, i) => `${typeof labels[i] === "string" ? `${labels[i]}. ` : ""}${t}`)
          .join("; ");
      }
      const labels = asArray(payload.selected_option_labels).filter(
        (v): v is string => typeof v === "string",
      );
      if (labels.length > 0) return labels.join(", ");
      const ids = asArray(payload.selected_option_ids);
      return ids.length > 0 ? `${ids.length} opsi dipilih` : "Tidak dijawab";
    }
    case "short_answer":
    case "essay": {
      const text =
        typeof payload.text === "string"
          ? payload.text
          : typeof payload.answer === "string"
            ? payload.answer
            : "";
      return text.trim() ? text.trim() : "Tidak dijawab";
    }
    case "matching": {
      const matches = asArray(payload.matches);
      if (matches.length === 0) return "Tidak dijawab";
      return matches
        .map((item, idx) => {
          const rec = asRecord(item) ?? {};
          const left =
            typeof rec.left_text === "string"
              ? rec.left_text
              : typeof rec.left_label === "string"
                ? rec.left_label
                : shortId(rec.left_option_id);
          const right =
            typeof rec.right_text === "string"
              ? rec.right_text
              : typeof rec.right_label === "string"
                ? rec.right_label
                : shortId(rec.right_option_id);
          return `${idx + 1}. ${left} → ${right}`;
        })
        .join("\n");
    }
    default:
      return "Tidak dijawab";
  }
}

export function describeCorrectAnswer(q: ExamResultQuestion): string | null {
  const correct = asRecord(q.correct_answer);
  if (!correct) return null;
  switch (q.question_type) {
    case "multiple_choice":
    case "true_false":
    case "complex_multiple_choice": {
      const opts = asArray(correct.correct_options)
        .map((item) => asRecord(item))
        .filter((item): item is Record<string, unknown> => Boolean(item));
      if (opts.length === 0) return null;
      return opts
        .map((o) => {
          const label = typeof o.label === "string" ? `${o.label}. ` : "";
          const text = typeof o.text === "string" ? o.text : "";
          return `${label}${text}`.trim();
        })
        .join("; ");
    }
    case "short_answer": {
      const answers = asArray(correct.accepted_answers).filter(
        (v): v is string => typeof v === "string",
      );
      return answers.length > 0 ? answers.join(" / ") : null;
    }
    case "matching": {
      const pairs = asArray(correct.pairs)
        .map((item) => asRecord(item))
        .filter((item): item is Record<string, unknown> => Boolean(item));
      if (pairs.length === 0) return null;
      return pairs
        .map((p, idx) => {
          const left =
            typeof p.left_text === "string"
              ? p.left_text
              : typeof p.left_label === "string"
                ? p.left_label
                : "Kiri";
          const right =
            typeof p.right_text === "string"
              ? p.right_text
              : typeof p.right_label === "string"
                ? p.right_label
                : "Kanan";
          return `${idx + 1}. ${left} ↔ ${right}`;
        })
        .join("\n");
    }
    default:
      return null;
  }
}

function masteryColor(level: string): string {
  if (level === "Menguasai") return "bg-[#159B79]";
  if (level === "Berkembang") return "bg-[#F59E0B]";
  return "bg-[#DC2626]";
}

function masteryBadge(level: string): "success" | "warning" | "danger" {
  if (level === "Menguasai") return "success";
  if (level === "Berkembang") return "warning";
  return "danger";
}

interface ExamResultViewProps {
  result: ExamResult;
  variant?: "page" | "modal" | "cbt";
  workspacePrefix?: string;
  onClose?: () => void;
  onBack?: () => void;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ExamResultView({
  result,
  variant = "page",
  workspacePrefix,
  onClose,
  onBack,
  onRetry,
  retryLabel = "Ulangi Ujian",
}: ExamResultViewProps) {
  const pathname = usePathname();
  const prefix =
    workspacePrefix ??
    (pathname.startsWith("/admin")
      ? "/admin"
      : pathname.startsWith("/school")
        ? "/school"
        : pathname.startsWith("/portal")
          ? "/portal"
          : "");
  const certificate = result.certificate;
  const isCbt = variant === "cbt";
  const ended = result.status !== "in_progress";

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      notify.success("Kode verifikasi sertifikat berhasil disalin.");
    } catch (err) {
      notify.error(getApiErrorMessage(err, "Gagal menyalin kode verifikasi."));
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Summary */}
      <Card className="overflow-hidden">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    result.passed
                      ? "success"
                      : result.status === "disqualified"
                        ? "danger"
                        : "warning"
                  }
                >
                  {result.passed
                    ? "LULUS"
                    : result.status === "disqualified"
                      ? "DISKUALIFIKASI"
                      : result.essay_pending_count > 0
                        ? "MENUNGGU NILAI ESAI"
                        : "BELUM LULUS"}
                </Badge>
                <Badge variant="outline">
                  {SESSION_STATUS_LABELS[result.status] ?? result.status}
                </Badge>
                <Badge variant="info">{result.exam_type.toUpperCase()}</Badge>
              </div>
              <h2 className="mt-2 text-lg font-bold text-[var(--text-primary)] sm:text-xl">
                {result.exam_title}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Peserta: <span className="font-semibold text-[var(--text-secondary)]">{result.user_name}</span>{" "}
                • Sesi: <span className="font-mono text-xs">{result.session_id.slice(0, 8)}</span>
              </p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#1688D4]" />
                  Mulai: {formatDateTimeId(result.started_at)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#1688D4]" />
                  Dikumpulkan: {formatDateTimeId(result.submitted_at)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-[#FF9418]" />
                  Peringatan anti-cheat: {result.cheat_warnings_count}/{result.max_cheat_warnings}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-start gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-5 py-4 lg:items-center lg:text-center">
              <span className="text-[10px] font-bold tracking-widest text-[var(--text-muted)] uppercase">
                Skor Akhir
              </span>
              <div className="flex items-baseline gap-1">
                <span
                  className={
                    result.passed
                      ? "text-4xl font-extrabold text-[#159B79]"
                      : "text-4xl font-extrabold text-[#DC2626]"
                  }
                >
                  {formatScore(result.total_score)}
                </span>
                <span className="text-sm font-semibold text-[var(--text-muted)]">/ 100</span>
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                Nilai lulus: <strong>{formatScore(result.passing_score)}</strong>
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                Benar objektif: <strong>{result.correct_count}</strong>/{result.objective_count}
                {result.essay_count > 0 && ` • Esai: ${result.essay_count}`}
              </span>
            </div>
          </div>

          {result.essay_pending_count > 0 && (
            <div className="mt-4 flex items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-[var(--text-primary)] dark:bg-slate-900/50">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
              <div>
                <div className="font-semibold">Masih ada {result.essay_pending_count} jawaban esai menunggu penilaian mentor.</div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Skor di atas adalah skor objektif sementara. Sertifikat akan diterbitkan otomatis setelah mentor
                  menilai esai dan skor akhir memenuhi ambang kelulusan.
                </p>
              </div>
            </div>
          )}

          {result.status === "graded" && result.passed && !certificate && (
            <div className="mt-4 flex items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-[var(--text-primary)] dark:bg-slate-900/50">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1688D4]" />
              <span>
                Sertifikat untuk sesi ini sedang/telah diproses. Periksa halaman E-Sertifikat untuk status terkini.
              </span>
            </div>
          )}

          {result.status === "disqualified" && (
            <div className="mt-4 flex items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-[var(--text-primary)] dark:bg-slate-900/50">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
              <div>
                <div className="font-semibold text-[#DC2626]">Sesi didiskualifikasi oleh Anti-Cheat Engine.</div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Jumlah peringatan melebihi batas maksimum ({result.max_cheat_warnings}). Jawaban tidak dinilai dan
                  tidak ada sertifikat yang diterbitkan.
                </p>
              </div>
            </div>
          )}

          {(onClose || onBack || onRetry) && (
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4">
              {onClose && (
                <Button variant="outline" size="sm" onClick={onClose}>
                  <XCircle className="h-4 w-4" /> Tutup
                </Button>
              )}
              {onBack && (
                <Button variant="outline" size="sm" onClick={onBack}>
                  <ArrowLeft className="h-4 w-4" /> {isCbt ? "Kembali ke GM-EXAM" : "Kembali"}
                </Button>
              )}
              {onRetry && ended && (
                <Button variant="cta" size="sm" onClick={onRetry}>
                  <RotateCcw className="h-4 w-4" /> {retryLabel}
                </Button>
              )}
              {result.passed && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`${prefix}/certificates`}>
                    <Award className="h-4 w-4" /> Buka E-Sertifikat
                  </Link>
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Certificate */}
      {certificate && (
        <Card className="overflow-hidden">
          <CardContent className="p-5 sm:p-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-[#0B2857] text-[#FFD166]">
                  <Award className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-[var(--text-primary)]">E-Sertifikat Terbit</h3>
                    <Badge variant={certificate.is_valid ? "success" : "danger"}>
                      {certificate.is_valid ? "VALID" : "DICABUT"}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-sm font-medium text-[var(--text-secondary)]">{certificate.title}</p>
                  <div className="mt-2 grid gap-1 text-xs text-[var(--text-muted)] sm:grid-cols-2">
                    <span>
                      Nomor: <strong className="font-mono text-[var(--text-secondary)]">{certificate.certificate_number}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      Kode Verifikasi:{" "}
                      <strong className="font-mono text-[var(--text-secondary)]">{certificate.verification_code}</strong>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode(certificate.verification_code)}
                        title="Salin kode verifikasi"
                        className="rounded p-0.5 text-[var(--text-muted)] hover:bg-slate-200/70 hover:text-[var(--text-primary)] dark:hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </span>
                    <span>Diterbitkan: {formatDateTimeId(certificate.issued_at)}</span>
                    <span>Skor: {formatScore(certificate.score)}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {certificate.is_valid && (
                  <div className="hidden h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded border border-[var(--border-subtle)] bg-white p-1 sm:flex">
                    <img
                      src={certificate.qr_svg_url}
                      alt="QR Code Verifikasi Sertifikat"
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}
                <div className="flex flex-col gap-2">
                  <Button variant="cta" size="sm" asChild>
                    <a href={certificate.pdf_url} target="_blank" rel="noreferrer">
                      <Download className="h-4 w-4" /> Unduh PDF
                    </a>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/verify/${certificate.verification_code}`} target="_blank">
                      <ExternalLink className="h-4 w-4" /> Halaman Verifikasi
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Competency Mastery & Remedial */}
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardContent className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-[#1688D4]" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">Pemetaan Penguasaan Kompetensi</h3>
              </div>
              <Badge variant="outline">{result.competencies.length} kompetensi</Badge>
            </div>
            {result.competencies.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">Belum ada data kompetensi untuk sesi ini.</p>
            ) : (
              <div className="space-y-3.5">
                {result.competencies.map((comp) => (
                  <div key={comp.competency_tag}>
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">{comp.competency_tag}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[var(--text-muted)]">
                          {formatScore(comp.points_earned)}/{formatScore(comp.points_total)} poin
                        </span>
                        <span className="font-bold text-[var(--text-secondary)]">
                          {formatScore(comp.score_percentage)}%
                        </span>
                        <Badge variant={masteryBadge(comp.mastery_level)}>{comp.mastery_level}</Badge>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-200/80 dark:bg-slate-700/60">
                      <div
                        className={`h-full rounded-sm transition-all ${masteryColor(comp.mastery_level)}`}
                        style={{ width: `${Math.min(100, Math.max(0, comp.score_percentage))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-[#FF9418]" />
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Rekomendasi Remedial</h3>
            </div>
            {result.remedial_recommendations.length === 0 ? (
              <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3.5 text-sm text-[var(--text-primary)] dark:bg-slate-900/50">
                <div className="flex items-center gap-2 font-semibold">
                  <GraduationCap className="h-4 w-4 text-[#159B79]" />
                  {result.passed ? "Kompetensi sudah memenuhi ambang kelulusan." : "Tidak ada rekomendasi khusus."}
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {result.passed
                    ? "Pertahankan penguasaan Anda dengan mengikuti course lanjutan atau tryout berikutnya."
                    : "Hubungi mentor untuk bimbingan tambahan."}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {result.remedial_recommendations.map((course) => (
                  <Link
                    key={course.course_id}
                    href={`${prefix}/learning/${course.slug}`}
                    className="block rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">{course.title}</span>
                      <Badge variant="info" className="shrink-0 capitalize">
                        {course.level}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">{course.reason}</p>
                    <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#1688D4]">
                      <BookOpen className="h-3.5 w-3.5" /> Pelajari modul remedial
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Question Review */}
      <Card>
        <CardContent className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#1688D4]" />
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Pembahasan Jawaban</h3>
            </div>
            <Badge variant="outline">{result.questions.length} soal</Badge>
          </div>
          <div className="space-y-3">
            {result.questions.map((q, idx) => {
              const correctText = describeCorrectAnswer(q);
              const userText = describeUserAnswer(q);
              const essayPending =
                q.question_type === "essay" && (q.awarded_score === null || q.awarded_score === undefined);
              return (
                <details
                  key={q.question_id}
                  className="group rounded border border-[var(--border-subtle)] bg-[var(--bg-page)]/50"
                  open={q.is_correct === false || essayPending}
                >
                  <summary className="flex cursor-pointer list-none items-start gap-3 p-3.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[var(--bg-card)] text-xs font-bold text-[var(--text-secondary)] shadow-xs">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className="genmatika-prose text-sm"
                        dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(q.question_text) }}
                      />
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                        <Badge variant="outline">{QUESTION_TYPE_LABELS[q.question_type] ?? q.question_type}</Badge>
                        <Badge variant="purple">{q.competency_tag}</Badge>
                        <span className="text-[var(--text-muted)]">
                          Bobot {formatScore(q.points)} poin
                        </span>
                        {q.awarded_score !== null && q.awarded_score !== undefined ? (
                          <span
                            className={
                              q.is_correct
                                ? "font-bold text-[#159B79]"
                                : q.awarded_score > 0
                                  ? "font-bold text-[#B45309]"
                                  : "font-bold text-[#DC2626]"
                            }
                          >
                            Skor {formatScore(q.awarded_score)}/{formatScore(q.points)}
                          </span>
                        ) : (
                          <span className="font-semibold text-[#B45309]">Menunggu penilaian esai</span>
                        )}
                        {q.is_correct === true && <CheckCircle2 className="h-4 w-4 text-[#159B79]" />}
                        {q.is_correct === false && <XCircle className="h-4 w-4 text-[#DC2626]" />}
                      </div>
                    </div>
                  </summary>
                  <div className="space-y-3 border-t border-[var(--border-subtle)] px-4 pt-3 pb-4 text-sm">
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
                        <div className="mb-1 text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
                          Jawaban Peserta
                        </div>
                        <p className="text-sm leading-relaxed whitespace-pre-line text-[var(--text-secondary)]">
                          {userText}
                        </p>
                      </div>
                      {correctText && (
                        <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 dark:bg-slate-900/50">
                          <div className="mb-1 text-[10px] font-bold tracking-wider text-[#159B79] uppercase">
                            Kunci Jawaban
                          </div>
                          <p className="text-sm leading-relaxed whitespace-pre-line text-[var(--text-primary)]">
                            {correctText}
                          </p>
                        </div>
                      )}
                    </div>
                    {q.explanation && (
                      <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 dark:bg-slate-900/50">
                        <div className="mb-1 text-[10px] font-bold tracking-wider text-[#1688D4] uppercase">
                          Penjelasan
                        </div>
                        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{q.explanation}</p>
                      </div>
                    )}
                    {q.feedback && (
                      <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 dark:bg-slate-900/50">
                        <div className="mb-1 text-[10px] font-bold tracking-wider text-[#B45309] uppercase">
                          Umpan Balik Mentor
                        </div>
                        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{q.feedback}</p>
                      </div>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Anti-Cheat Logs */}
      {result.cheat_logs.length > 0 && (
        <Card>
          <CardContent className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Jejak Audit Anti-Cheat</h3>
              <Badge variant="danger">{result.cheat_logs.length} event</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[10px] tracking-wider text-[var(--text-muted)] uppercase">
                    <th className="py-2 pr-3">Waktu</th>
                    <th className="py-2 pr-3">Event</th>
                    <th className="py-2">Metadata</th>
                  </tr>
                </thead>
                <tbody>
                  {result.cheat_logs.map((log) => (
                    <tr key={log.id} className="border-b border-[var(--border-subtle)]/60 last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap text-[var(--text-muted)]">
                        {formatDateTimeId(log.occurred_at)}
                      </td>
                      <td className="py-2 pr-3 font-medium text-[var(--text-secondary)]">{log.event_type}</td>
                      <td className="py-2 font-mono text-[11px] text-[var(--text-muted)]">
                        {JSON.stringify(log.metadata)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
