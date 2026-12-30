"use client";

import { useState } from "react";
import { ClipboardCheck, FileText, Loader2, Save, Sparkles, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionPlaceholder } from "@/components/ui/page-placeholder";
import { Input } from "@/components/ui/input";
import {
  useCreateEssayDraftMutation,
  useGetEssayDraftsQuery,
  useReviewEssayDraftMutation,
} from "@/store/api/baseApi";
import { formatShortDate } from "@/lib/utils";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";

export function EssayGraderPanel() {
  const [status, setStatus] = useState("all");
  const [submissionId, setSubmissionId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [questionId, setQuestionId] = useState("");
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [finalScore, setFinalScore] = useState("");
  const [feedback, setFeedback] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { data: draftsRes, isLoading: draftsLoading } = useGetEssayDraftsQuery({
    status,
    limit: 30,
  });
  const [createDraft, { isLoading: creating }] = useCreateEssayDraftMutation();
  const [reviewDraft, { isLoading: reviewing }] = useReviewEssayDraftMutation();
  const drafts = draftsRes?.data ?? [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await createDraft({
        submission_id: submissionId || undefined,
        exam_session_id: sessionId || undefined,
        question_id: questionId || undefined,
      }).unwrap();
      const msg = `Draf ${res.data.status === "ready" ? "siap ditinjau" : "masih diproses"} — skor saran: ${res.data.suggested_score ?? "-"}`;
      setNotice(msg);
      notify.success(msg);
      setSubmissionId("");
      setSessionId("");
      setQuestionId("");
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal membuat draf penilaian.");
      setError(msg);
      notify.error(msg);
    }
  };

  const handleReview = async (id: string, decision: "approved" | "rejected") => {
    setError(null);
    try {
      await reviewDraft({
        id,
        body: {
          status: decision,
          reviewer_note: note || (decision === "approved" ? "Disetujui mentor" : "Ditolak mentor"),
          final_score: decision === "approved" && finalScore ? Number(finalScore) : undefined,
          feedback: feedback || undefined,
        },
      }).unwrap();
      const msg = decision === "approved" ? "Nilai final disetujui dan tersimpan." : "Draf ditolak.";
      setNotice(msg);
      notify.success(msg);
      setReviewId(null);
      setFinalScore("");
      setFeedback("");
      setNote("");
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan peninjauan.");
      setError(msg);
      notify.error(msg);
    }
  };

  return (
    <div className="space-y-5">
      {(error || notice) && (
        <div className={`rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3 text-sm ${error ? "text-[#DC2626]" : "text-[#159B79]"}`}>
          {error || notice}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#7546B8]" />
            Buat Draf Penilaian dengan AI
          </CardTitle>
          <Badge variant="warning">Mentor tetap menyetujui nilai final</Badge>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">ID Submission Tugas</label>
              <Input value={submissionId} onChange={(e) => setSubmissionId(e.target.value)} placeholder="UUID submission" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">ID Sesi Ujian</label>
              <Input value={sessionId} onChange={(e) => setSessionId(e.target.value)} placeholder="Opsional" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">ID Soal Esai</label>
              <Input value={questionId} onChange={(e) => setQuestionId(e.target.value)} placeholder="Opsional" />
            </div>
            <div className="flex items-end">
              <Button type="submit" variant="electric" className="w-full" disabled={creating}>
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Buat Draf
              </Button>
            </div>
            <p className="md:col-span-4 text-[11px] text-[var(--text-muted)]">
              Isi ID Submission atau pasangan ID Sesi Ujian + ID Soal. Penilaian diproses otomatis di latar belakang.
            </p>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#1688D4]" /> Antrean Draf Penilaian
          </CardTitle>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-9 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-xs"
          >
            <option value="all">Semua Status</option>
            <option value="pending">Pending</option>
            <option value="ready">Siap Ditinjau</option>
            <option value="approved">Disetujui</option>
            <option value="rejected">Ditolak</option>
          </select>
        </CardHeader>
        <CardContent className="space-y-3">
          {draftsLoading ? (
            <SectionPlaceholder layout="list" rows={3} label="Memuat draf penilaian esai..." />
          ) : drafts.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">Belum ada draf penilaian.</p>
          ) : null}
          {!draftsLoading && drafts.map((draft) => (
            <div key={draft.id} className="rounded border border-[var(--border-subtle)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{draft.student_name}</span>
                    <Badge variant={draft.status === "approved" ? "success" : draft.status === "ready" ? "info" : "warning"}>
                      {draft.status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {formatShortDate(draft.created_at)}
                    {draft.submission_id ? ` • Submission ${draft.submission_id.slice(0, 8)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {draft.suggested_score != null && (
                    <Badge variant="purple">
                      <Star className="mr-1 h-3 w-3" /> Saran {draft.suggested_score}
                    </Badge>
                  )}
                  {draft.status === "ready" && (
                    <Button
                      variant="electric"
                      size="sm"
                      onClick={() => {
                        setReviewId(draft.id);
                        setFinalScore(String(draft.suggested_score ?? ""));
                        setFeedback(draft.draft_feedback);
                      }}
                    >
                      <FileText className="h-3.5 w-3.5" /> Tinjau
                    </Button>
                  )}
                </div>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {draft.draft_feedback || draft.reviewer_note || "Draf sedang diproses worker."}
              </p>
              {draft.rubric_breakdown.length > 0 && (
                <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
                  {draft.rubric_breakdown.map((row, idx) => (
                    <div key={idx} className="rounded bg-slate-50 p-2 text-[11px] dark:bg-slate-800/50">
                      <div className="font-semibold text-[var(--text-primary)]">{row.criterion ?? "Kriteria"}</div>
                      <div className="text-[var(--text-muted)]">Skor {row.score ?? "-"} — {row.note ?? "-"}</div>
                    </div>
                  ))}
                </div>
              )}
              {draft.reviewer_note && draft.status !== "ready" && (
                <p className="mt-2 rounded bg-[#159B79]/8 p-2 text-[11px] text-[var(--text-secondary)]">
                  <strong className="text-[#159B79]">Catatan mentor:</strong> {draft.reviewer_note}
                </p>
              )}

              {reviewId === draft.id && (
                <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Nilai Final</label>
                      <Input type="number" min={0} max={100} value={finalScore} onChange={(e) => setFinalScore(e.target.value)} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Catatan Peninjauan</label>
                      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Alasan persetujuan/penolakan" />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Umpan Balik untuk Siswa</label>
                    <textarea rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 text-sm" />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setReviewId(null)}>Batal</Button>
                    <Button variant="destructive" size="sm" onClick={() => handleReview(draft.id, "rejected")} disabled={reviewing}>Tolak</Button>
                    <Button variant="success" size="sm" onClick={() => handleReview(draft.id, "approved")} disabled={reviewing}>
                      {reviewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      Setujui & Simpan Nilai
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
