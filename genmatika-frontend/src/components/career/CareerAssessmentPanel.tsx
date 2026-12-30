"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Info,
  Loader2,
  Radar,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionPlaceholder } from "@/components/ui/page-placeholder";
import { CareerRadarChart } from "@/components/career/CareerRadarChart";
import {
  useGetAssessmentTypesQuery,
  useInterpretCareerWithAiMutation,
  useGetCareerResultQuery,
  useGetCareerResultsQuery,
  useStartAssessmentMutation,
  useSubmitAssessmentMutation,
} from "@/store/api/baseApi";
import type { AssessmentStart, CareerResult } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import { formatShortDate } from "@/lib/utils";

interface Props {
  canTakeAssessment: boolean;
}

type View =
  | { kind: "catalog" }
  | { kind: "taking"; session: AssessmentStart }
  | { kind: "result"; result: CareerResult };

const REVIEW_LABEL: Record<string, { label: string; variant: "warning" | "success" | "default" }> = {
  pending: { label: "Menunggu Tinjauan Advisor", variant: "warning" },
  reviewed: { label: "Sudah Ditinjau Advisor", variant: "success" },
};

export function CareerAssessmentPanel({ canTakeAssessment }: Props) {
  const pathname = usePathname();
  const wsPrefix = pathname.startsWith("/admin")
    ? "/admin"
    : pathname.startsWith("/school")
      ? "/school"
      : pathname.startsWith("/portal")
        ? "/portal"
        : "";
  const [view, setView] = useState<View>({ kind: "catalog" });
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [aiNarrative, setAiNarrative] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [interpret, { isLoading: interpreting }] = useInterpretCareerWithAiMutation();

  const { data: typesRes, isLoading: typesLoading } = useGetAssessmentTypesQuery();
  const { data: historyRes } = useGetCareerResultsQuery({ per_page: 20 });
  const [startAssessment, { isLoading: starting }] = useStartAssessmentMutation();
  const [submitAssessment, { isLoading: submitting }] = useSubmitAssessmentMutation();
  const { data: selectedResultRes } = useGetCareerResultQuery(
    view.kind === "result" ? view.result.id : "",
    { skip: view.kind !== "result" },
  );

  const displayedResult = view.kind === "result" ? (selectedResultRes?.data ?? view.result) : null;

  const handleStart = async (code: string) => {
    setError(null);
    try {
      const res = await startAssessment(code).unwrap();
      setAnswers({});
      setAiNarrative(null);
      setView({ kind: "taking", session: res.data });
      notify.success("Sesi asesmen berhasil dimulai.");
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal memulai sesi asesmen. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  const handleSubmit = async () => {
    if (view.kind !== "taking") return;
    const missing = view.session.items.filter((item) => !answers[item.id]);
    if (missing.length > 0) {
      const warnMsg = `Masih ada ${missing.length} butir yang belum dijawab.`;
      setError(warnMsg);
      notify.warning(warnMsg);
      return;
    }
    setError(null);
    try {
      const res = await submitAssessment({
        sessionId: view.session.session_id,
        body: {
          responses: view.session.items.map((item) => ({
            item_id: item.id,
            value: answers[item.id],
          })),
        },
      }).unwrap();
      setAiNarrative(null);
      setView({ kind: "result", result: res.data });
      notify.success("Asesmen berhasil dikirim. Hasil Anda siap dilihat.");
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal memproses hasil asesmen. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-[#DC2626] dark:bg-slate-900/50">
          {error}
        </div>
      )}

      {view.kind !== "catalog" && (
        <Button variant="ghost" size="sm" onClick={() => setView({ kind: "catalog" })}>
          <ArrowLeft className="h-4 w-4" /> Kembali ke Daftar Instrumen
        </Button>
      )}

      {view.kind === "catalog" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-[#1688D4]" />
                  Instrumen Asesmen Tervalidasi
                </CardTitle>
                <Badge variant="info">{typesRes?.data?.length ?? 0} instrumen aktif</Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                {typesLoading && (
                  <SectionPlaceholder layout="cards" rows={3} label="Memuat instrumen asesmen..." />
                )}
                {typesRes?.data?.map((type) => (
                  <div
                    key={type.id}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-[var(--text-primary)]">{type.name}</h3>
                          <Badge variant="outline">{type.code}</Badge>
                          <Badge variant="purple">{type.instrument_version}</Badge>
                        </div>
                        <p className="mt-1 text-sm text-[var(--text-secondary)]">{type.description}</p>
                      </div>
                      {canTakeAssessment && (
                        <Button
                          size="sm"
                          variant="electric"
                          onClick={() => handleStart(type.code)}
                          disabled={starting}
                        >
                          {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                          Mulai Asesmen
                        </Button>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {type.dimensions.map((dim) => (
                        <span
                          key={dim.id}
                          title={dim.description}
                          className="rounded-sm bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#1688D4] dark:bg-slate-800"
                        >
                          {dim.code} · {dim.name}
                        </span>
                      ))}
                      <span className="ml-auto text-xs text-[var(--text-muted)]">
                        {type.items_count} butir
                      </span>
                    </div>
                  </div>
                ))}
                {!canTakeAssessment && (
                  <p className="text-xs text-[var(--text-muted)]">
                    Asesmen hanya dapat diisi oleh siswa/alumni. Career Advisor dapat meninjau hasil melalui panel tinjauan.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Radar className="h-4 w-4 text-[#159B79]" />
                  Riwayat Hasil Saya
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {(historyRes?.data ?? []).length === 0 && (
                  <p className="text-sm text-[var(--text-muted)]">Belum ada hasil asesmen.</p>
                )}
                {historyRes?.data?.map((item) => {
                  const review = REVIEW_LABEL[item.review_status] ?? {
                    label: item.review_status,
                    variant: "default" as const,
                  };
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setView({ kind: "result", result: item })}
                      className="w-full cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.assessment_type_name}
                        </span>
                        <Badge variant={review.variant}>{review.label}</Badge>
                      </div>
                      <div className="mt-1 text-xs text-[var(--text-muted)]">
                        {item.instrument_version} · {formatShortDate(item.generated_at)}
                      </div>
                    </button>
                  );
                })}
                <div className="mt-3 flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs text-[var(--text-secondary)] dark:bg-slate-900/50">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  Hasil asesmen bersifat privat dan hanya dapat diakses oleh pemiliknya serta Career Advisor yang berwenang.
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {view.kind === "taking" && (
        <Card>
          <CardHeader>
            <CardTitle>{view.session.assessment_type.name}</CardTitle>
            <Badge variant="warning">{view.session.assessment_type.instrument_version}</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs text-[var(--text-secondary)] dark:bg-slate-900/50">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1688D4]" />
              Pilih tingkat kesesuaian 1 (tidak sesuai) sampai 5 (sangat sesuai) untuk setiap pernyataan. Jawaban Anda disimpan sebagai data privat.
            </div>
            {view.session.items.map((item, idx) => (
              <div key={item.id} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    <span className="mr-2 text-[var(--text-muted)]">{idx + 1}.</span>
                    {item.question_text}
                  </p>
                  <Badge variant="outline">{item.dimension_code}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [item.id]: value }))}
                      className={`h-9 w-9 cursor-pointer rounded border text-sm font-semibold transition-colors ${
                        answers[item.id] === value
                          ? "border-transparent bg-[#1688D4] text-white"
                          : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                      aria-label={`Nilai ${value}`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
              <span className="text-xs text-[var(--text-muted)]">
                {Object.keys(answers).length}/{view.session.items.length} butir terjawab
              </span>
              <Button variant="cta" onClick={handleSubmit} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Kirim & Lihat Hasil
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {view.kind === "result" && displayedResult && (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Radar className="h-5 w-5 text-[#1688D4]" />
                Hasil Asesmen — {displayedResult.assessment_type_name}
              </CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="purple">{displayedResult.instrument_version}</Badge>
                <Badge variant={REVIEW_LABEL[displayedResult.review_status]?.variant ?? "default"}>
                  {REVIEW_LABEL[displayedResult.review_status]?.label ?? displayedResult.review_status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="flex-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {displayedResult.summary_text}
                </p>
                <Button
                  variant="subtle"
                  size="sm"
                  disabled={interpreting || aiLoading}
                  onClick={async () => {
                    setAiLoading(true);
                    setError(null);
                    try {
                      const res = await interpret({ result_id: displayedResult.id }).unwrap();
                      setAiNarrative(res.data.narrative);
                      notify.success("Interpretasi AI berhasil dibuat.");
                    } catch (err) {
                      const msg = getApiErrorMessage(err, "Gagal membuat interpretasi AI. Silakan coba lagi.");
                      setError(msg);
                      notify.error(msg);
                    } finally {
                      setAiLoading(false);
                    }
                  }}
                >
                  {(interpreting || aiLoading) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  Interpretasi AI
                </Button>
              </div>
              {aiNarrative && (
                <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-sm text-[var(--text-secondary)] dark:bg-slate-900/50">
                  <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-[#7546B8]">
                    <Sparkles className="h-4 w-4" /> Saran AI Career Helper
                    <Badge variant="purple">Bukan Keputusan Final</Badge>
                  </div>
                  {aiNarrative}
                </div>
              )}
              {displayedResult.advisor_notes && (
                <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-sm dark:bg-slate-900/50">
                  <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-[#159B79]">
                    <ShieldCheck className="h-4 w-4" /> Catatan Career Advisor
                    {displayedResult.reviewer_name && <span>— {displayedResult.reviewer_name}</span>}
                  </div>
                  <p className="text-[var(--text-secondary)]">{displayedResult.advisor_notes}</p>
                </div>
              )}
              <div className="grid gap-5 lg:grid-cols-2">
                <CareerRadarChart scores={displayedResult.dimension_scores} />
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    Rekomendasi Bidang, Jurusan & Profesi
                  </h4>
                  {displayedResult.recommendations.length === 0 && (
                    <p className="text-sm text-[var(--text-muted)]">Belum ada rekomendasi.</p>
                  )}
                  {displayedResult.recommendations.map((rec) => (
                    <div key={rec.id} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">{rec.title}</span>
                        <Badge variant="info">{rec.ref_type.replace("_", " ")}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{rec.explanation}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {rec.required_skills.slice(0, 4).map((skill) => (
                          <span key={skill} className="rounded-sm bg-slate-100 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">
                            {skill}
                          </span>
                        ))}
                        {rec.recommended_course_id && (
                          <Link
                            href={`${wsPrefix}/learning?course=${rec.recommended_course_id}`}
                            className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-[#1688D4] hover:underline"
                          >
                            <BookOpen className="h-3 w-3" />
                            {rec.recommended_course_title || "Kursus GENMATIKA"}
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#FF9418]" />
                Peta Jalan Pengembangan Karier
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {displayedResult.career_roadmap?.steps?.map((step) => (
                <div key={step.phase} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">{step.phase}</h4>
                    <span className="text-xs font-medium text-[#1688D4]">{step.title}</span>
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {step.actions.map((action) => (
                      <li key={action} className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#159B79]" />
                        {action}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {displayedResult.career_roadmap?.education_pathways?.length > 0 && (
                <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs dark:bg-slate-900/50">
                  <span className="font-semibold text-[var(--text-primary)]">Jalur pendidikan:</span>{" "}
                  {displayedResult.career_roadmap.education_pathways.join(" · ")}
                </div>
              )}
              <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs font-medium text-[var(--text-secondary)] dark:bg-slate-900/50">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                {displayedResult.career_roadmap?.disclaimer ||
                  "Hasil asesmen bersifat indikatif, bukan keputusan mutlak."}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
