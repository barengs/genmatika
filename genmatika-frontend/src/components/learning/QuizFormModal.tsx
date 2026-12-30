"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  useCreateQuizMutation,
  useGetQuizManageQuery,
  useUpdateQuizMutation,
} from "@/store/api/baseApi";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";

interface QuestionDraft {
  question_text: string;
  options: string[];
  correct_option_index: number;
  explanation: string;
}

interface QuizFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  quizId?: string | null;
}

function emptyQuestion(): QuestionDraft {
  return {
    question_text: "",
    options: ["", "", "", ""],
    correct_option_index: 0,
    explanation: "",
  };
}

export function QuizFormModal({
  open,
  onOpenChange,
  courseId,
  quizId = null,
}: QuizFormModalProps) {
  const isEdit = Boolean(quizId);
  const { data: manageRes, isLoading: loadingQuiz } = useGetQuizManageQuery(quizId ?? "", {
    skip: !open || !quizId,
  });
  const [createQuiz, { isLoading: isCreating }] = useCreateQuizMutation();
  const [updateQuiz, { isLoading: isUpdating }] = useUpdateQuizMutation();
  const saving = isCreating || isUpdating;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [passingScore, setPassingScore] = useState("75");
  const [timeLimitMinutes, setTimeLimitMinutes] = useState("15");
  const [questions, setQuestions] = useState<QuestionDraft[]>([emptyQuestion()]);

  useEffect(() => {
    if (!open) return;
    if (!quizId) {
      setTitle("");
      setDescription("");
      setPassingScore("75");
      setTimeLimitMinutes("15");
      setQuestions([emptyQuestion()]);
    } else if (manageRes?.data) {
      const qz = manageRes.data;
      setTitle(qz.title);
      setDescription(qz.description || "");
      setPassingScore(String(qz.passing_score ?? 75));
      setTimeLimitMinutes(String(qz.time_limit_minutes ?? 15));
      setQuestions(
        qz.questions.length > 0
          ? qz.questions.map((q) => ({
              question_text: q.question_text,
              options: q.options.length >= 2 ? [...q.options] : ["", ""],
              correct_option_index: q.correct_option_index,
              explanation: q.explanation || "",
            }))
          : [emptyQuestion()],
      );
    }
  }, [open, quizId, manageRes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      notify.warning("Judul kuis minimal 3 karakter.");
      return;
    }
    const parsedPassing = Number(passingScore);
    if (!Number.isFinite(parsedPassing) || parsedPassing < 0 || parsedPassing > 100) {
      notify.warning("KKM kuis harus antara 0 hingga 100.");
      return;
    }
    if (questions.length === 0) {
      notify.warning("Minimal tambahkan 1 pertanyaan kuis.");
      return;
    }
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question_text.trim()) {
        notify.warning(`Teks pertanyaan ke-${i + 1} wajib diisi.`);
        return;
      }
      if (q.options.length < 2 || q.options.some((o) => !o.trim())) {
        notify.warning(`Semua opsi jawaban pada pertanyaan ke-${i + 1} wajib diisi.`);
        return;
      }
      if (q.correct_option_index < 0 || q.correct_option_index >= q.options.length) {
        notify.warning(`Pilih kunci jawaban pada pertanyaan ke-${i + 1}.`);
        return;
      }
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      passing_score: parsedPassing,
      time_limit_minutes: Math.max(1, Number(timeLimitMinutes) || 15),
      questions: questions.map((q) => ({
        question_text: q.question_text.trim(),
        options: q.options.map((o) => o.trim()),
        correct_option_index: q.correct_option_index,
        explanation: q.explanation.trim(),
      })),
    };

    try {
      if (quizId) {
        await updateQuiz({ id: quizId, body: payload }).unwrap();
        notify.success("Kuis dasar berhasil diperbarui!");
      } else {
        await createQuiz({ courseId, body: payload }).unwrap();
        notify.success("Kuis dasar baru berhasil ditambahkan!");
      }
      onOpenChange(false);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal menyimpan kuis dasar. Silakan coba lagi."));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Kuis Dasar" : "Tambah Kuis Dasar Baru"}</DialogTitle>
          <DialogDescription>
            Kunci jawaban hanya terlihat oleh pengelola course dan tidak pernah dikirim ke browser
            peserta.
          </DialogDescription>
        </DialogHeader>

        {isEdit && loadingQuiz ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">Judul Kuis *</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Kuis Pemahaman Dasar"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">KKM / Passing Score</label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={passingScore}
                  onChange={(e) => setPassingScore(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Durasi (Menit)</label>
                <Input
                  type="number"
                  min={1}
                  value={timeLimitMinutes}
                  onChange={(e) => setTimeLimitMinutes(e.target.value)}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">Deskripsi Singkat</label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Kuis evaluasi cepat untuk menguji pemahaman materi..."
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Daftar Pertanyaan ({questions.length})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setQuestions((prev) => [...prev, emptyQuestion()])}
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah Pertanyaan
                </Button>
              </div>

              {questions.map((q, qIdx) => (
                <div
                  key={qIdx}
                  className="space-y-3 rounded border border-[var(--border-subtle)] bg-slate-50/70 p-4 dark:bg-slate-900/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      Pertanyaan {qIdx + 1}
                    </span>
                    {questions.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626]"
                        onClick={() =>
                          setQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Hapus
                      </Button>
                    )}
                  </div>

                  <textarea
                    rows={2}
                    value={q.question_text}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, idx) =>
                          idx === qIdx ? { ...item, question_text: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Tuliskan pertanyaan..."
                    className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm text-[var(--text-primary)]"
                    required
                  />

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Pilihan Jawaban (pilih radio untuk kunci benar)
                      </span>
                      {q.options.length < 5 && (
                        <button
                          type="button"
                          onClick={() =>
                            setQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx ? { ...item, options: [...item.options, ""] } : item,
                              ),
                            )
                          }
                          className="cursor-pointer text-[11px] font-semibold text-[#1688D4] hover:underline"
                        >
                          + Tambah Opsi
                        </button>
                      )}
                    </div>

                    {q.options.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`correct-q-${qIdx}`}
                          checked={q.correct_option_index === optIdx}
                          onChange={() =>
                            setQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx ? { ...item, correct_option_index: optIdx } : item,
                              ),
                            )
                          }
                          className="accent-[#159B79]"
                          title="Tandai sebagai jawaban benar"
                        />
                        <Input
                          value={opt}
                          onChange={(e) =>
                            setQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx
                                  ? {
                                      ...item,
                                      options: item.options.map((o, oi) =>
                                        oi === optIdx ? e.target.value : o,
                                      ),
                                    }
                                  : item,
                              ),
                            )
                          }
                          placeholder={`Opsi ${String.fromCharCode(65 + optIdx)}`}
                          className="h-8 flex-1 text-xs"
                          required
                        />
                        {q.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setQuestions((prev) =>
                                prev.map((item, idx) => {
                                  if (idx !== qIdx) return item;
                                  const nextOpts = item.options.filter((_, oi) => oi !== optIdx);
                                  const nextCorrect =
                                    item.correct_option_index >= nextOpts.length
                                      ? Math.max(0, nextOpts.length - 1)
                                      : item.correct_option_index;
                                  return {
                                    ...item,
                                    options: nextOpts,
                                    correct_option_index: nextCorrect,
                                  };
                                }),
                              )
                            }
                            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-red-50 hover:text-[#DC2626]"
                            title="Hapus opsi"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <Input
                    value={q.explanation}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, idx) =>
                          idx === qIdx ? { ...item, explanation: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Pembahasan / penjelasan jawaban benar (opsional)"
                    className="h-8 text-xs"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Batal
              </Button>
              <Button type="submit" variant="cta" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {isEdit ? "Simpan Perubahan Kuis" : "Simpan Kuis Dasar"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
