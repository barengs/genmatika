"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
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
  useCreateCourseMutation,
  useGetCourseCategoriesQuery,
  useUpdateCourseMutation,
} from "@/store/api/baseApi";
import type { CourseDetail, CourseListItem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";

type EditableCourse = Pick<
  CourseListItem | CourseDetail,
  | "id"
  | "title"
  | "slug"
  | "description"
  | "category_id"
  | "level"
  | "duration_hours"
  | "passing_score"
  | "status"
>;

interface CourseFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingCourse?: EditableCourse | null;
  onSaved?: (course: CourseDetail) => void;
}

export function CourseFormModal({
  open,
  onOpenChange,
  editingCourse = null,
  onSaved,
}: CourseFormModalProps) {
  const { data: catRes } = useGetCourseCategoriesQuery();
  const categories = catRes?.data ?? [];
  const [createCourse, { isLoading: isCreating }] = useCreateCourseMutation();
  const [updateCourse, { isLoading: isUpdating }] = useUpdateCourseMutation();
  const saving = isCreating || isUpdating;

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [level, setLevel] = useState("beginner");
  const [durationHours, setDurationHours] = useState("10");
  const [passingScore, setPassingScore] = useState("75");
  const [status, setStatus] = useState<"published" | "draft">("published");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!open) return;
    if (editingCourse) {
      setTitle(editingCourse.title);
      setSlug(editingCourse.slug);
      setCategoryId(editingCourse.category_id ?? "");
      setLevel(editingCourse.level || "beginner");
      setDurationHours(String(editingCourse.duration_hours || 8));
      setPassingScore(String(editingCourse.passing_score ?? 75));
      setStatus(editingCourse.status === "draft" ? "draft" : "published");
      setDescription(sanitizeArticleHtml(editingCourse.description || ""));
    } else {
      setTitle("");
      setSlug("");
      setCategoryId("");
      setLevel("beginner");
      setDurationHours("10");
      setPassingScore("75");
      setStatus("published");
      setDescription("");
    }
  }, [open, editingCourse]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 4) {
      notify.warning("Judul course minimal 4 karakter.");
      return;
    }
    const parsedDuration = Math.max(1, Number(durationHours) || 8);
    const parsedPassing = Number(passingScore);
    if (!Number.isFinite(parsedPassing) || parsedPassing < 0 || parsedPassing > 100) {
      notify.warning("Passing score harus antara 0 hingga 100.");
      return;
    }

    const payload = {
      title: title.trim(),
      slug: editingCourse && slug.trim() ? slug.trim() : undefined,
      category_id: categoryId || undefined,
      level,
      duration_hours: parsedDuration,
      passing_score: parsedPassing,
      status,
      description: description || "",
    };

    try {
      if (editingCourse) {
        const res = await updateCourse({ id: editingCourse.id, body: payload }).unwrap();
        notify.success("Perubahan course berhasil disimpan!");
        onSaved?.(res.data);
      } else {
        const res = await createCourse(payload).unwrap();
        notify.success("Course baru berhasil dibuat!");
        onSaved?.(res.data);
      }
      onOpenChange(false);
    } catch (err: unknown) {
      notify.error(
        getApiErrorMessage(err, "Gagal menyimpan data course. Silakan coba lagi."),
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editingCourse ? "Edit Course GENMATIKA" : "Buat Course GENMATIKA Baru"}
          </DialogTitle>
          <DialogDescription>
            {editingCourse
              ? "Perbarui metadata, slug URL, status publikasi, dan ringkasan deskripsi course."
              : "Setelah course dibuat, Anda dapat langsung mengelola modul, materi rich text, tugas, dan kuis."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Judul Course *</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Desain Produk Digital & AI Prototyping"
                required
              />
            </div>

            {editingCourse && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">
                  Slug URL (opsional, otomatis diformat)
                </label>
                <Input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="desain-produk-digital-ai"
                  className="font-mono text-xs"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold">Kategori</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
              >
                <option value="">Tanpa Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Tingkat (Level)</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
              >
                <option value="beginner">Pemula (Beginner)</option>
                <option value="intermediate">Menengah (Intermediate)</option>
                <option value="advanced">Mahir (Advanced)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Durasi (Jam)</label>
              <Input
                type="number"
                min={1}
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Passing Score (KKM)</label>
              <Input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={passingScore}
                onChange={(e) => setPassingScore(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Status Publikasi</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value === "draft" ? "draft" : "published")}
                className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
              >
                <option value="published">Terbit (Tampil untuk peserta)</option>
                <option value="draft">Draf (Hanya tampil untuk pengelola)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold">Deskripsi & Ringkasan Course</label>
            <RichTextEditor
              key={`course-desc-${editingCourse?.id ?? "new"}-${open ? "open" : "closed"}`}
              value={description}
              onChange={setDescription}
              placeholder="Jelaskan capaian belajar, silabus singkat, dan manfaat course..."
              minHeightClass="min-h-[160px]"
              footerLabel="Editor Deskripsi Course · Mendukung gambar WebP & format teks"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" variant="cta" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingCourse ? "Simpan Perubahan Course" : "Simpan & Kelola Kurikulum"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
