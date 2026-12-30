"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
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
import { sanitizeArticleHtml } from "@/lib/html-content";
import {
  useCreateAssignmentMutation,
  useUpdateAssignmentMutation,
} from "@/store/api/baseApi";
import type { AssignmentItem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";

interface CriterionDraft {
  criterion_name: string;
  weight: string;
  max_points: string;
  description: string;
}

interface AssignmentFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  editingAssignment?: AssignmentItem | null;
}

function toLocalDatetimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AssignmentFormModal({
  open,
  onOpenChange,
  courseId,
  editingAssignment = null,
}: AssignmentFormModalProps) {
  const [createAssignment, { isLoading: isCreating }] = useCreateAssignmentMutation();
  const [updateAssignment, { isLoading: isUpdating }] = useUpdateAssignmentMutation();
  const saving = isCreating || isUpdating;

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [maxScore, setMaxScore] = useState("100");
  const [deadline, setDeadline] = useState("");
  const [rubricName, setRubricName] = useState("");
  const [criteria, setCriteria] = useState<CriterionDraft[]>([]);

  useEffect(() => {
    if (!open) return;
    if (editingAssignment) {
      setTitle(editingAssignment.title);
      setDescription(sanitizeArticleHtml(editingAssignment.description || ""));
      setMaxScore(String(editingAssignment.max_score || 100));
      setDeadline(toLocalDatetimeInput(editingAssignment.deadline_at));
      setRubricName(editingAssignment.rubric_name || "");
      setCriteria(
        editingAssignment.rubric_criteria.map((c) => ({
          criterion_name: c.criterion_name,
          weight: String(c.weight),
          max_points: String(c.max_points),
          description: c.description || "",
        })),
      );
    } else {
      setTitle("");
      setDescription("");
      setMaxScore("100");
      setDeadline("");
      setRubricName("Rubrik Penilaian Berbobot");
      setCriteria([
        { criterion_name: "Pemahaman Konsep", weight: "50", max_points: "100", description: "" },
        { criterion_name: "Kualitas Implementasi", weight: "50", max_points: "100", description: "" },
      ]);
    }
  }, [open, editingAssignment]);

  const totalWeight = criteria.reduce((acc, c) => acc + (Number(c.weight) || 0), 0);

  const handleAddCriterion = () => {
    setCriteria((prev) => [
      ...prev,
      { criterion_name: "", weight: "25", max_points: "100", description: "" },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      notify.warning("Judul tugas minimal 3 karakter.");
      return;
    }
    const parsedMax = Number(maxScore);
    if (!Number.isFinite(parsedMax) || parsedMax <= 0) {
      notify.warning("Skor maksimal harus lebih dari 0.");
      return;
    }

    const cleanedCriteria = criteria.map((c) => ({
      criterion_name: c.criterion_name.trim(),
      weight: Number(c.weight),
      max_points: Number(c.max_points) || 100,
      description: c.description.trim(),
    }));
    for (const c of cleanedCriteria) {
      if (!c.criterion_name || !Number.isFinite(c.weight) || c.weight <= 0) {
        notify.warning("Setiap kriteria rubrik wajib memiliki nama dan bobot > 0.");
        return;
      }
    }

    const payload = {
      title: title.trim(),
      description: description || "",
      max_score: parsedMax,
      deadline_at: deadline ? new Date(deadline).toISOString() : null,
      rubric_name: rubricName.trim() || undefined,
      rubric_criteria: cleanedCriteria,
    };

    try {
      if (editingAssignment) {
        await updateAssignment({ id: editingAssignment.id, body: payload }).unwrap();
        notify.success("Tugas proyek berhasil diperbarui!");
      } else {
        await createAssignment({ courseId, body: payload }).unwrap();
        notify.success("Tugas proyek baru berhasil ditambahkan!");
      }
      onOpenChange(false);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal menyimpan tugas proyek. Silakan coba lagi."));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editingAssignment ? "Edit Tugas Proyek & Rubrik" : "Tambah Tugas Proyek Baru"}
          </DialogTitle>
          <DialogDescription>
            Susun instruksi tugas lengkap beserta kriteria rubrik penilaian berbobot bagi mentor.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Judul Tugas *</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Studi Kasus Prototipe AI Literacy"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Skor Maksimal</label>
              <Input
                type="number"
                min={1}
                step="0.5"
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Tenggat Waktu (opsional)</label>
              <Input
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold">Instruksi & Brief Tugas</label>
            <RichTextEditor
              key={`assign-editor-${editingAssignment?.id ?? "new"}-${open ? "open" : "closed"}`}
              value={description}
              onChange={setDescription}
              placeholder="Tuliskan panduan pengerjaan, format luaran, dan contoh referensi..."
              minHeightClass="min-h-[180px]"
              footerLabel="Editor Instruksi Tugas · Mendukung format teks & gambar WebP"
            />
          </div>

          <div className="space-y-3 rounded border border-[var(--border-subtle)] bg-slate-50/70 p-4 dark:bg-slate-900/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Rubrik Penilaian Berbobot
                </span>
                <Badge variant={Math.abs(totalWeight - 100) < 0.01 || criteria.length === 0 ? "success" : "warning"}>
                  Total Bobot: {totalWeight}%
                </Badge>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={handleAddCriterion}>
                <Plus className="h-3.5 w-3.5" /> Tambah Kriteria
              </Button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Nama Rubrik</label>
              <Input
                value={rubricName}
                onChange={(e) => setRubricName(e.target.value)}
                placeholder="Contoh: Rubrik Proyek Akhir"
                className="h-9 text-xs"
              />
            </div>

            {criteria.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Belum ada kriteria rubrik. Tambahkan kriteria bila tugas dinilai dengan rubrik berbobot.
              </p>
            ) : (
              <div className="space-y-2.5">
                {criteria.map((c, idx) => (
                  <div
                    key={idx}
                    className="grid gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-5">
                      <Input
                        value={c.criterion_name}
                        onChange={(e) =>
                          setCriteria((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, criterion_name: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Nama kriteria"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        type="number"
                        min={1}
                        step="0.5"
                        value={c.weight}
                        onChange={(e) =>
                          setCriteria((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, weight: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Bobot %"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        type="number"
                        min={1}
                        value={c.max_points}
                        onChange={(e) =>
                          setCriteria((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, max_points: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Poin Maks"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="flex items-center justify-end sm:col-span-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626]"
                        onClick={() => setCriteria((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Hapus
                      </Button>
                    </div>
                    <div className="sm:col-span-12">
                      <Input
                        value={c.description}
                        onChange={(e) =>
                          setCriteria((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, description: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Deskripsi indikator penilaian (opsional)"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" variant="cta" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingAssignment ? "Simpan Perubahan Tugas" : "Simpan Tugas Proyek"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
