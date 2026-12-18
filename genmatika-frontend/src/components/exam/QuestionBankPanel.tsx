"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FileQuestion,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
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
  useCreateQuestionMutation,
  useDeleteQuestionMutation,
  useGetQuestionsQuery,
  useUpdateQuestionMutation,
} from "@/store/api/baseApi";
import type { CreateQuestionRequest, QuestionItem, QuestionOptionInput, QuestionType } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import {
  DIFFICULTY_LABELS,
  formatDateTimeId,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_SHORT_LABELS,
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

export function QuestionBankPanel() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState("all");

  const { data, isLoading, isFetching, isError, error: queryError, refetch } = useGetQuestionsQuery({
    page,
    per_page: 12,
    search,
    question_type: typeFilter,
    difficulty: difficultyFilter,
  });
  const [createQuestion] = useCreateQuestionMutation();
  const [updateQuestion] = useUpdateQuestionMutation();
  const [deleteQuestion, { isLoading: isDeleting }] = useDeleteQuestionMutation();

  const questions = data?.data ?? [];
  const meta = data?.meta;

  // Form state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionItem | null>(null);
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
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuestionItem | null>(null);

  const resetChoiceByType = (t: QuestionType) => {
    if (t === "true_false") {
      setTfCorrect("Salah");
    } else if (t === "complex_multiple_choice") {
      setChoices(defaultChoices(4));
    } else if (t === "multiple_choice") {
      setChoices(defaultChoices(4));
    } else if (t === "matching") {
      setMatchPairs([
        { left: "", right: "" },
        { left: "", right: "" },
      ]);
    }
  };

  const handleTypeChange = (t: QuestionType) => {
    setQuestionType(t);
    resetChoiceByType(t);
  };

  const openCreate = () => {
    setEditing(null);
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
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (q: QuestionItem) => {
    setEditing(q);
    setQuestionType(q.question_type);
    setCategoryCode(q.category_code || "general");
    setCompetencyTag(q.competency_tag || "general");
    setDifficulty(q.difficulty || "medium");
    setQuestionText(q.question_text);
    setExplanation(q.explanation || "");
    setFormError(null);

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
      const map = new Map<string, { left?: string; right?: string; leftIdx: number; rightIdx: number }>();
      q.options.forEach((o) => {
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
      const pairs = Array.from(map.values())
        .sort((a, b) => a.leftIdx - b.leftIdx || a.rightIdx - b.rightIdx)
        .map((p) => ({ left: p.left ?? "", right: p.right ?? "" }));
      setMatchPairs(pairs.length >= 2 ? pairs : [{ left: "", right: "" }, { left: "", right: "" }]);
    } else if (q.question_type === "essay") {
      const ak = q.answer_key_json ?? {};
      setEssayGuidelines(typeof ak.guidelines === "string" ? ak.guidelines : "");
    }
    setDialogOpen(true);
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

    // Client-side light validation for friendly errors before server validation
    if (questionText.trim().length < 5) {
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

    setSaving(true);
    try {
      const body = buildRequest();
      if (editing) {
        await updateQuestion({ id: editing.id, body }).unwrap();
        notify.success("Perubahan soal berhasil disimpan.");
      } else {
        await createQuestion(body).unwrap();
        notify.success("Soal baru berhasil ditambahkan ke Bank Soal.");
      }
      setDialogOpen(false);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan soal ke Bank Soal. Silakan coba lagi.");
      setFormError(msg);
      notify.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setListError(null);
    try {
      await deleteQuestion(deleteTarget.id).unwrap();
      notify.success("Soal berhasil dihapus dari Bank Soal.");
      setDeleteTarget(null);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menghapus soal. Pastikan soal tidak sedang dipakai pada paket ujian.");
      setListError(msg);
      notify.error(msg);
      setDeleteTarget(null);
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
              placeholder="Cari teks soal atau kompetensi..."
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
            <option value="all">Semua Tipe Soal</option>
            {Object.entries(QUESTION_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={difficultyFilter}
            onChange={(e) => {
              setDifficultyFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
          >
            <option value="all">Semua Tingkat Kesulitan</option>
            <option value="easy">Mudah</option>
            <option value="medium">Sedang</option>
            <option value="hard">Sulit</option>
          </select>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
          <Button variant="cta" size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Tambah Soal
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
                "Gagal memuat Bank Soal. Coba muat ulang beberapa saat lagi.",
              )}
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="space-y-3 p-5">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-4 w-1/2" />
            </Card>
          ))}
        </div>
      ) : questions.length === 0 ? (
        <Card className="p-10 text-center">
          <FileQuestion className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">Bank Soal masih kosong</h3>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Mulai dengan menambahkan soal pilihan ganda, PG kompleks, benar/salah, isian singkat, menjodohkan, atau esai.
          </p>
          <Button variant="cta" size="sm" className="mt-4" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Tambah Soal Pertama
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {questions.map((q) => (
            <Card key={q.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">{QUESTION_TYPE_LABELS[q.question_type] ?? q.question_type}</Badge>
                  <Badge
                    variant={
                      q.difficulty === "easy"
                        ? "success"
                        : q.difficulty === "medium"
                          ? "warning"
                          : "danger"
                    }
                  >
                    {DIFFICULTY_LABELS[q.difficulty] ?? q.difficulty}
                  </Badge>
                  <Badge variant="purple">{q.competency_tag}</Badge>
                  <Badge variant="outline">{q.category_code}</Badge>
                </div>
                <p className="mt-3 line-clamp-3 text-sm leading-relaxed font-medium text-[var(--text-primary)]">
                  {q.question_text}
                </p>
                {q.options.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
                    {[...q.options]
                      .sort((a, b) => a.order_index - b.order_index)
                      .slice(0, 4)
                      .map((opt) => (
                        <li
                          key={opt.id}
                          className={`flex items-start gap-1.5 rounded px-2 py-1 ${
                            opt.is_correct
                              ? "bg-slate-50 font-medium text-[#159B79] dark:bg-slate-900/50 dark:text-emerald-300"
                              : "bg-[var(--bg-page)]"
                          }`}
                        >
                          {opt.is_correct ? (
                            <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                          ) : (
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                          )}
                          <span className="shrink-0 font-semibold">{opt.option_label}.</span>
                          <span>{opt.option_text}</span>
                        </li>
                      ))}
                  </ul>
                )}
                {q.question_type === "short_answer" && (
                  <p className="mt-3 text-xs text-[var(--text-muted)]">
                    Jawaban diterima:{" "}
                    <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                      {Array.isArray(q.answer_key_json?.accepted_answers)
                        ? (q.answer_key_json.accepted_answers as unknown[]).join(" | ")
                        : "-"}
                    </span>
                  </p>
                )}
                <div className="mt-3 flex-1" />
                <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
                  <span>Dibuat {formatDateTimeId(q.created_at)}</span>
                  <div className="flex items-center gap-1.5">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(q)}>
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      onClick={() => setDeleteTarget(q)}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Hapus
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {meta && meta.total_pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-xs text-[var(--text-muted)]">
            Halaman {meta.page} dari {meta.total_pages} • Total {meta.total} soal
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

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Soal Bank Soal" : "Tambah Soal Baru"}</DialogTitle>
            <DialogDescription>
              Mendukung 6 tipe soal GM-EXAM: pilihan ganda, PG kompleks, benar/salah, isian singkat, menjodohkan, dan esai.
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
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Teks Soal</label>
              <textarea
                rows={3}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Tulis pertanyaan yang jelas dan kontekstual..."
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
                required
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
                        name="tf-correct"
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
                      ({questionType === "multiple_choice" ? "pilih 1 benar" : "boleh lebih dari 1 benar"})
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
                          name="correct-choice"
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
                    Jawaban Diterima <span className="font-normal text-[var(--text-muted)]">(satu varian per baris)</span>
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
                    Pasangan Menjodohkan <span className="font-normal text-[var(--text-muted)]">(kiri ↔ kanan)</span>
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
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="cta" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? "Simpan Perubahan" : "Simpan Soal"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Soal dari Bank Soal?</DialogTitle>
            <DialogDescription>
              Soal yang masih dipakai pada paket ujian tidak dapat dihapus. Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          {deleteTarget && (
            <div className="mb-3 rounded bg-[var(--bg-page)] p-3 text-sm text-[var(--text-secondary)]">
              <Badge variant="info" className="mb-1.5">
                {QUESTION_TYPE_SHORT_LABELS[deleteTarget.question_type] ?? deleteTarget.question_type}
              </Badge>
              <p className="line-clamp-3">{deleteTarget.question_text}</p>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Hapus Soal
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
