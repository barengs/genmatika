"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/news/RichTextEditor";
import { sanitizeArticleHtml, stripHtmlText } from "@/lib/html-content";
import {
  useCreateQuestionMutation,
  useUpdateQuestionMutation,
} from "@/store/api/baseApi";
import type {
  CreateQuestionRequest,
  QuestionItem,
  QuestionOptionInput,
  QuestionType,
} from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import {
  DIFFICULTY_LABELS,
  formatDateTimeId,
  formatScore,
  QUESTION_TYPE_LABELS,
} from "./examUtils";

interface ChoiceDraft {
  text: string;
  correct: boolean;
}

interface MatchPairDraft {
  left: string;
  right: string;
}

const OPTION_LABELS = ["A", "B", "C", "D", "E", "F"];

function defaultChoices(count = 4): ChoiceDraft[] {
  return Array.from({ length: count }, (_, i) => ({
    text: "",
    correct: i === 0,
  }));
}

function reconstructMatchPairs(question: QuestionItem): MatchPairDraft[] {
  const map = new Map<
    string,
    { left?: string; right?: string; leftIdx: number; rightIdx: number }
  >();
  question.options.forEach((o) => {
    const key = o.match_pair_key || "default";
    const entry = map.get(key) ?? { leftIdx: 999, rightIdx: 999 };
    const lower = o.option_label.toLowerCase();
    const idxMatch = Number(o.option_label.replace(/[^0-9]/g, "")) || 0;
    if (lower.startsWith("l")) {
      entry.left = o.option_text;
      entry.leftIdx = idxMatch;
    } else if (lower.startsWith("r")) {
      entry.right = o.option_text;
      entry.rightIdx = idxMatch;
    }
    map.set(key, entry);
  });
  return Array.from(map.values())
    .sort((a, b) => a.leftIdx - b.leftIdx || a.rightIdx - b.rightIdx)
    .map((p) => ({ left: p.left ?? "", right: p.right ?? "" }));
}

export interface QuestionFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingQuestion?: QuestionItem | null;
  showPackagePoints?: boolean;
  defaultPoints?: string;
  onSaved?: (question: QuestionItem, packagePoints?: number) => void;
}

export function QuestionFormModal({
  open,
  onOpenChange,
  editingQuestion = null,
  showPackagePoints = false,
  defaultPoints = "10",
  onSaved,
}: QuestionFormModalProps) {
  const [createQuestion] = useCreateQuestionMutation();
  const [updateQuestion] = useUpdateQuestionMutation();

  const [questionType, setQuestionType] = useState<QuestionType>("multiple_choice");
  const [categoryCode, setCategoryCode] = useState("ai-literacy");
  const [competencyTag, setCompetencyTag] = useState("Literasi AI");
  const [difficulty, setDifficulty] = useState("easy");
  const [questionText, setQuestionText] = useState("");
  const [explanation, setExplanation] = useState("");
  const [choices, setChoices] = useState<ChoiceDraft[]>(defaultChoices(4));
  const [tfCorrect, setTfCorrect] = useState<"Benar" | "Salah">("Salah");
  const [acceptedText, setAcceptedText] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matchPairs, setMatchPairs] = useState<MatchPairDraft[]>([
    { left: "", right: "" },
    { left: "", right: "" },
  ]);
  const [essayGuidelines, setEssayGuidelines] = useState("");
  const [packagePoints, setPackagePoints] = useState(defaultPoints);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setPackagePoints(defaultPoints);

    if (editingQuestion) {
      const q = editingQuestion;
      setQuestionType(q.question_type);
      setCategoryCode(q.category_code || "general");
      setCompetencyTag(q.competency_tag || "general");
      setDifficulty(q.difficulty || "medium");
      setQuestionText(sanitizeArticleHtml(q.question_text));
      setExplanation(q.explanation || "");
      setAcceptedText("");
      setCaseSensitive(false);
      setEssayGuidelines("");

      if (q.question_type === "multiple_choice" || q.question_type === "complex_multiple_choice") {
        const opts = [...q.options].sort((a, b) => a.order_index - b.order_index);
        setChoices(
          opts.length >= 2
            ? opts.map((o) => ({ text: o.option_text, correct: o.is_correct }))
            : defaultChoices(4),
        );
      } else if (q.question_type === "true_false") {
        const correctOpt = q.options.find((o) => o.is_correct);
        const isBenar = correctOpt
          ? (correctOpt.option_label || correctOpt.option_text).toLowerCase().startsWith("benar")
          : false;
        setTfCorrect(isBenar ? "Benar" : "Salah");
      } else if (q.question_type === "short_answer") {
        const ak = q.answer_key_json ?? {};
        const accepted = Array.isArray(ak.accepted_answers)
          ? (ak.accepted_answers as unknown[]).filter((v): v is string => typeof v === "string")
          : [];
        setAcceptedText(accepted.join("\n"));
        setCaseSensitive(Boolean(ak.case_sensitive));
      } else if (q.question_type === "matching") {
        const pairs = reconstructMatchPairs(q);
        setMatchPairs(
          pairs.length >= 2
            ? pairs
            : [
                { left: "", right: "" },
                { left: "", right: "" },
              ],
        );
      } else if (q.question_type === "essay") {
        const ak = q.answer_key_json ?? {};
        setEssayGuidelines(typeof ak.guidelines === "string" ? ak.guidelines : "");
      }
    } else {
      setQuestionType("multiple_choice");
      setCategoryCode("ai-literacy");
      setCompetencyTag("Literasi AI");
      setDifficulty("easy");
      setQuestionText("");
      setExplanation("");
      setChoices(defaultChoices(4));
      setTfCorrect("Salah");
      setAcceptedText("");
      setCaseSensitive(false);
      setMatchPairs([
        { left: "", right: "" },
        { left: "", right: "" },
      ]);
      setEssayGuidelines("");
    }
  }, [open, editingQuestion, defaultPoints]);

  const handleTypeChange = (t: QuestionType) => {
    setQuestionType(t);
    if (t === "true_false") {
      setTfCorrect("Salah");
    } else if (t === "complex_multiple_choice" || t === "multiple_choice") {
      setChoices(defaultChoices(4));
    } else if (t === "matching") {
      setMatchPairs([
        { left: "", right: "" },
        { left: "", right: "" },
      ]);
    }
  };

  const buildRequest = (): CreateQuestionRequest => {
    const base = {
      category_code: categoryCode.trim() || "general",
      competency_tag: competencyTag.trim() || "general",
      difficulty,
      question_type: questionType,
      question_text: questionText.trim(),
      explanation: explanation.trim() || undefined,
    };

    if (questionType === "multiple_choice" || questionType === "complex_multiple_choice") {
      const options: QuestionOptionInput[] = choices.map((c, idx) => ({
        option_label: OPTION_LABELS[idx] ?? `O${idx + 1}`,
        option_text: c.text.trim(),
        is_correct: c.correct,
      }));
      return { ...base, answer_key_json: {}, options };
    }
    if (questionType === "true_false") {
      return {
        ...base,
        answer_key_json: { correct: tfCorrect === "Benar" },
        options: [
          { option_label: "Benar", option_text: "Benar", is_correct: tfCorrect === "Benar" },
          { option_label: "Salah", option_text: "Salah", is_correct: tfCorrect === "Salah" },
        ],
      };
    }
    if (questionType === "short_answer") {
      const accepted = acceptedText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      return {
        ...base,
        answer_key_json: { accepted_answers: accepted, case_sensitive: caseSensitive },
      };
    }
    if (questionType === "matching") {
      const options: QuestionOptionInput[] = [];
      matchPairs.forEach((pair, idx) => {
        const key = `pair_${idx + 1}`;
        options.push({
          option_label: `L${idx + 1}`,
          option_text: pair.left.trim(),
          is_correct: false,
          match_pair_key: key,
        });
        options.push({
          option_label: `R${idx + 1}`,
          option_text: pair.right.trim(),
          is_correct: false,
          match_pair_key: key,
        });
      });
      return { ...base, answer_key_json: {}, options };
    }
    return {
      ...base,
      answer_key_json: essayGuidelines.trim() ? { guidelines: essayGuidelines.trim() } : {},
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const failValidation = (msg: string) => {
      setFormError(msg);
      notify.warning(msg);
    };

    if (stripHtmlText(questionText).length < 5) {
      failValidation("Teks soal minimal 5 karakter.");
      return;
    }
    if (questionType === "multiple_choice") {
      if (choices.some((c) => !c.text.trim())) {
        failValidation("Semua opsi pilihan ganda wajib diisi.");
        return;
      }
      if (choices.filter((c) => c.correct).length !== 1) {
        failValidation("Pilihan ganda wajib memiliki tepat 1 jawaban benar.");
        return;
      }
    }
    if (questionType === "complex_multiple_choice") {
      if (choices.some((c) => !c.text.trim())) {
        failValidation("Semua opsi PG kompleks wajib diisi.");
        return;
      }
      if (choices.filter((c) => c.correct).length < 1) {
        failValidation("PG kompleks minimal memiliki 1 jawaban benar.");
        return;
      }
    }
    if (questionType === "short_answer" && !acceptedText.trim()) {
      failValidation("Isian singkat wajib memiliki minimal 1 jawaban diterima.");
      return;
    }
    if (questionType === "matching") {
      if (matchPairs.length < 2 || matchPairs.some((p) => !p.left.trim() || !p.right.trim())) {
        failValidation("Menjodohkan minimal 2 pasang dan seluruh teks kiri/kanan wajib diisi.");
        return;
      }
    }

    let parsedPackagePoints: number | undefined;
    if (showPackagePoints && !editingQuestion) {
      const pts = Number(packagePoints);
      if (!Number.isFinite(pts) || pts < 0.25 || pts > 100) {
        failValidation("Bobot poin soal dalam paket harus antara 0.25 dan 100.");
        return;
      }
      parsedPackagePoints = pts;
    }

    setSaving(true);
    try {
      const body = buildRequest();
      if (editingQuestion) {
        const res = await updateQuestion({ id: editingQuestion.id, body }).unwrap();
        notify.success("Perubahan soal berhasil disimpan.");
        onSaved?.(res.data);
      } else {
        const res = await createQuestion(body).unwrap();
        notify.success(
          showPackagePoints
            ? "Soal baru berhasil dibuat dan ditambahkan ke paket."
            : "Soal baru berhasil ditambahkan ke Bank Soal.",
        );
        onSaved?.(res.data, parsedPackagePoints);
      }
      onOpenChange(false);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan soal ke Bank Soal. Silakan coba lagi.");
      setFormError(msg);
      notify.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editingQuestion
              ? "Edit Soal Bank Soal"
              : showPackagePoints
                ? "Tambah Soal Baru ke Paket"
                : "Tambah Soal Baru"}
          </DialogTitle>
          <DialogDescription>
            Mendukung 6 tipe soal GM-EXAM: pilihan ganda, PG kompleks, benar/salah, isian singkat,
            menjodohkan, dan esai.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Tipe Soal</label>
              <select
                value={questionType}
                onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
                className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
              >
                {Object.entries(QUESTION_TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tingkat Kesulitan</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
              >
                <option value="easy">Mudah</option>
                <option value="medium">Sedang</option>
                <option value="hard">Sulit</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Kode Kategori</label>
              <Input
                value={categoryCode}
                onChange={(e) => setCategoryCode(e.target.value)}
                placeholder="ai-literacy / coding / data"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tag Kompetensi</label>
              <Input
                value={competencyTag}
                onChange={(e) => setCompetencyTag(e.target.value)}
                placeholder="Contoh: Literasi AI"
              />
            </div>
            {showPackagePoints && !editingQuestion && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">
                  Bobot Poin dalam Paket <span className="font-normal text-[var(--text-muted)]">(0.25–100)</span>
                </label>
                <Input
                  type="number"
                  min={0.25}
                  max={100}
                  step="0.25"
                  value={packagePoints}
                  onChange={(e) => setPackagePoints(e.target.value)}
                  className="max-w-[180px]"
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold">Teks Soal *</label>
            <RichTextEditor
              key={`${editingQuestion?.id ?? "new"}-${open ? "open" : "closed"}`}
              value={questionText}
              onChange={setQuestionText}
              placeholder="Tulis pertanyaan yang jelas dan kontekstual..."
              minHeightClass="min-h-[160px]"
              footerLabel="Editor Soal CBT · Mendukung format teks, blok kode, dan gambar WebP"
            />
          </div>

          {questionType === "true_false" && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Kunci Jawaban</label>
              <div className="flex gap-3">
                {(["Benar", "Salah"] as const).map((val) => (
                  <label
                    key={val}
                    className={`flex flex-1 cursor-pointer items-center gap-2 rounded border px-3 py-2.5 text-sm ${
                      tfCorrect === val
                        ? "border-transparent bg-[#0B2857] font-semibold text-white"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="tf-correct-modal"
                      checked={tfCorrect === val}
                      onChange={() => setTfCorrect(val)}
                    />
                    {val}
                  </label>
                ))}
              </div>
            </div>
          )}

          {(questionType === "multiple_choice" || questionType === "complex_multiple_choice") && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold">
                  Opsi Jawaban{" "}
                  <span className="font-normal text-[var(--text-muted)]">
                    (
                    {questionType === "multiple_choice"
                      ? "pilih 1 benar"
                      : "boleh lebih dari 1 benar"}
                    )
                  </span>
                </label>
                {choices.length < 6 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setChoices((prev) => [...prev, { text: "", correct: false }])}
                  >
                    <Plus className="h-3.5 w-3.5" /> Opsi
                  </Button>
                )}
              </div>
              <div className="space-y-2">
                {choices.map((choice, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-6 shrink-0 text-center text-xs font-bold text-[var(--text-muted)]">
                      {OPTION_LABELS[idx] ?? idx + 1}
                    </span>
                    <Input
                      value={choice.text}
                      onChange={(e) =>
                        setChoices((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, text: e.target.value } : c)),
                        )
                      }
                      placeholder={`Teks opsi ${OPTION_LABELS[idx] ?? idx + 1}`}
                    />
                    <label className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                      <input
                        type={questionType === "multiple_choice" ? "radio" : "checkbox"}
                        name="correct-choice-modal"
                        checked={choice.correct}
                        onChange={(e) => {
                          if (questionType === "multiple_choice") {
                            setChoices((prev) =>
                              prev.map((c, i) => ({ ...c, correct: i === idx })),
                            );
                          } else {
                            setChoices((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, correct: e.target.checked } : c,
                              ),
                            );
                          }
                        }}
                      />
                      Benar
                    </label>
                    {choices.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setChoices((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Hapus opsi"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {questionType === "short_answer" && (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Jawaban Diterima{" "}
                  <span className="font-normal text-[var(--text-muted)]">(satu varian per baris)</span>
                </label>
                <textarea
                  rows={3}
                  value={acceptedText}
                  onChange={(e) => setAcceptedText(e.target.value)}
                  placeholder={"LLM\nLarge Language Model"}
                  className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 font-mono text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={caseSensitive}
                  onChange={(e) => setCaseSensitive(e.target.checked)}
                />
                Peka huruf besar/kecil (case-sensitive)
              </label>
            </div>
          )}

          {questionType === "matching" && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold">
                  Pasangan Menjodohkan{" "}
                  <span className="font-normal text-[var(--text-muted)]">(kiri ↔ kanan)</span>
                </label>
                {matchPairs.length < 6 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setMatchPairs((prev) => [...prev, { left: "", right: "" }])}
                  >
                    <Plus className="h-3.5 w-3.5" /> Pasangan
                  </Button>
                )}
              </div>
              <div className="space-y-2">
                {matchPairs.map((pair, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="mt-2.5 w-5 shrink-0 text-center text-xs font-bold text-[var(--text-muted)]">
                      {idx + 1}.
                    </span>
                    <Input
                      value={pair.left}
                      onChange={(e) =>
                        setMatchPairs((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, left: e.target.value } : p)),
                        )
                      }
                      placeholder="Item kiri (mis. Prompt Engineer)"
                    />
                    <span className="mt-2.5 text-xs text-[var(--text-muted)]">↔</span>
                    <Input
                      value={pair.right}
                      onChange={(e) =>
                        setMatchPairs((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, right: e.target.value } : p)),
                        )
                      }
                      placeholder="Pasangan kanan (mis. Merancang instruksi)"
                    />
                    {matchPairs.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setMatchPairs((prev) => prev.filter((_, i) => i !== idx))}
                        className="mt-2 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Hapus pasangan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {questionType === "essay" && (
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Panduan Penilaian Esai untuk Mentor{" "}
                <span className="font-normal text-[var(--text-muted)]">(opsional)</span>
              </label>
              <textarea
                rows={2}
                value={essayGuidelines}
                onChange={(e) => setEssayGuidelines(e.target.value)}
                placeholder="Contoh: Minimal 3 langkah verifikasi konkret dan argumentasi jelas."
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold">
              Penjelasan / Pembahasan{" "}
              <span className="font-normal text-[var(--text-muted)]">(tampil setelah ujian)</span>
            </label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Jelaskan alasan jawaban benar..."
              className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
            />
          </div>

          {formError && (
            <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-red-700 dark:bg-slate-900/50 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" variant="cta" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingQuestion
                ? "Simpan Perubahan"
                : showPackagePoints
                  ? "Simpan & Tambahkan ke Paket"
                  : "Simpan Soal"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface QuestionDetailModalProps {
  question: QuestionItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  points?: number;
  onEdit?: (question: QuestionItem) => void;
  onDelete?: (question: QuestionItem) => void;
}

export function QuestionDetailModal({
  question,
  open,
  onOpenChange,
  points,
  onEdit,
  onDelete,
}: QuestionDetailModalProps) {
  const difficultyVariant = (diff: string) =>
    diff === "easy" ? "success" : diff === "medium" ? "warning" : "danger";

  return (
    <Dialog open={open && Boolean(question)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        {question && (
          <>
            <DialogHeader>
              <DialogTitle>Detail Soal</DialogTitle>
              <DialogDescription>
                Pratinjau lengkap pertanyaan, kunci jawaban, pembahasan, dan metadata soal.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">
                  {QUESTION_TYPE_LABELS[question.question_type] ?? question.question_type}
                </Badge>
                <Badge variant={difficultyVariant(question.difficulty)}>
                  {DIFFICULTY_LABELS[question.difficulty] ?? question.difficulty}
                </Badge>
                <Badge variant="purple">{question.competency_tag}</Badge>
                <Badge variant="outline">{question.category_code}</Badge>
                {points !== undefined && <Badge variant="orange">{formatScore(points)} poin</Badge>}
              </div>

              <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Pertanyaan
                </div>
                <div
                  className="genmatika-prose text-sm"
                  dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(question.question_text) }}
                />
              </div>

              {/* Type-specific Answer Key */}
              {(question.question_type === "multiple_choice" ||
                question.question_type === "complex_multiple_choice" ||
                question.question_type === "true_false") && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Opsi & Kunci Jawaban
                  </div>
                  <ul className="space-y-1.5">
                    {[...question.options]
                      .sort((a, b) => a.order_index - b.order_index)
                      .map((opt) => (
                        <li
                          key={opt.id}
                          className={`flex items-start gap-2 rounded border px-3 py-2 text-xs ${
                            opt.is_correct
                              ? "border-[#159B79]/40 bg-[#159B79]/10 font-medium text-[#159B79] dark:text-emerald-300"
                              : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {opt.is_correct ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#159B79]" />
                          ) : (
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-sm bg-slate-400" />
                          )}
                          <span className="shrink-0 font-bold">{opt.option_label}.</span>
                          <span className="flex-1 whitespace-pre-wrap">{opt.option_text}</span>
                          {opt.is_correct && (
                            <Badge variant="success" className="shrink-0 text-[10px]">
                              Benar
                            </Badge>
                          )}
                        </li>
                      ))}
                  </ul>
                </div>
              )}

              {question.question_type === "short_answer" && (
                <div className="space-y-2 rounded border border-[var(--border-subtle)] p-4">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Jawaban yang Diterima
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.isArray(question.answer_key_json?.accepted_answers) &&
                    (question.answer_key_json.accepted_answers as unknown[]).length > 0 ? (
                      (question.answer_key_json.accepted_answers as unknown[]).map((ans, idx) => (
                        <span
                          key={idx}
                          className="rounded-sm border border-[#159B79]/40 bg-[#159B79]/10 px-2.5 py-1 font-mono text-xs font-semibold text-[#159B79] dark:text-emerald-300"
                        >
                          {String(ans)}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">-</span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Peka huruf besar/kecil:{" "}
                    <strong className="text-[var(--text-secondary)]">
                      {question.answer_key_json?.case_sensitive ? "Ya" : "Tidak"}
                    </strong>
                  </p>
                </div>
              )}

              {question.question_type === "matching" && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Pasangan Kunci (Kiri ↔ Kanan)
                  </div>
                  <div className="space-y-1.5">
                    {reconstructMatchPairs(question).map((pair, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-xs sm:grid-cols-2"
                      >
                        <div className="font-medium text-[var(--text-primary)]">
                          <span className="mr-1.5 text-[var(--text-muted)]">{idx + 1}.</span>
                          {pair.left}
                        </div>
                        <div className="flex items-center gap-2 text-[#159B79] dark:text-emerald-300">
                          <span className="text-[var(--text-muted)]">↔</span>
                          <span className="font-medium">{pair.right}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {question.question_type === "essay" && (
                <div className="space-y-1.5 rounded border border-[var(--border-subtle)] p-4">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Panduan Penilaian Esai
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                    {typeof question.answer_key_json?.guidelines === "string" &&
                    question.answer_key_json.guidelines.trim()
                      ? question.answer_key_json.guidelines
                      : "Penilaian manual oleh mentor / draf AI."}
                  </p>
                </div>
              )}

              {question.explanation && (
                <div className="space-y-1.5 rounded border border-[var(--border-subtle)] bg-slate-50 p-4 dark:bg-slate-900/40">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Penjelasan / Pembahasan
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                    {question.explanation}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                <span className="text-[11px] text-[var(--text-muted)]">
                  Dibuat {formatDateTimeId(question.created_at)}
                </span>
                <div className="flex items-center gap-2">
                  {onDelete && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626]"
                      onClick={() => {
                        onOpenChange(false);
                        onDelete(question);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Hapus
                    </Button>
                  )}
                  {onEdit && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        onOpenChange(false);
                        onEdit(question);
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit Soal
                    </Button>
                  )}
                  <Button variant="default" size="sm" onClick={() => onOpenChange(false)}>
                    Tutup
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
