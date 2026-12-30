"use client";

import {
  AlertTriangle,
  CheckCircle2,
  FileQuestion,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetExamAnalyticsQuery } from "@/store/api/baseApi";
import type { ExamAnalytics } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { stripHtmlText } from "@/lib/html-content";
import { formatScore, QUESTION_TYPE_SHORT_LABELS } from "./examUtils";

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

export function ExamAnalyticsView({ examId }: { examId: string }) {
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
      <div className="space-y-3 py-6 text-center">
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
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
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
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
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
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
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
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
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
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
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

        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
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
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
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

      <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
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
                      <span className="line-clamp-2">{stripHtmlText(stat.question_text)}</span>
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
