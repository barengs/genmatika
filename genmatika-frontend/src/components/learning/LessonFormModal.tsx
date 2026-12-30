"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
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
import { extractYouTubeVideoId } from "@/components/video/YouTubeEmbedPlayer";
import { sanitizeArticleHtml } from "@/lib/html-content";
import {
  useCreateLessonMutation,
  useUpdateLessonMutation,
} from "@/store/api/baseApi";
import type { CourseModuleItem, LessonItem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";

interface LessonFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modules: CourseModuleItem[];
  defaultModuleId?: string;
  editingLesson?: LessonItem | null;
}

export function LessonFormModal({
  open,
  onOpenChange,
  modules,
  defaultModuleId,
  editingLesson = null,
}: LessonFormModalProps) {
  const [createLesson, { isLoading: isCreating }] = useCreateLessonMutation();
  const [updateLesson, { isLoading: isUpdating }] = useUpdateLessonMutation();
  const saving = isCreating || isUpdating;

  const [moduleId, setModuleId] = useState("");
  const [title, setTitle] = useState("");
  const [lessonType, setLessonType] = useState<LessonItem["lesson_type"]>("article");
  const [videoUrl, setVideoUrl] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [liveUrl, setLiveUrl] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("10");
  const [orderIndex, setOrderIndex] = useState("1");
  const [isPreview, setIsPreview] = useState(false);
  const [contentHtml, setContentHtml] = useState("");

  useEffect(() => {
    if (!open) return;
    if (editingLesson) {
      setModuleId(editingLesson.module_id);
      setTitle(editingLesson.title);
      setLessonType(editingLesson.lesson_type);
      setVideoUrl(editingLesson.video_url || editingLesson.video_external_id || "");
      setPdfUrl(editingLesson.pdf_url || "");
      setLiveUrl(editingLesson.live_meeting_url || "");
      setDurationMinutes(String(editingLesson.duration_minutes || 10));
      setOrderIndex(String(editingLesson.order_index || 1));
      setIsPreview(Boolean(editingLesson.is_preview));
      setContentHtml(sanitizeArticleHtml(editingLesson.content_markdown || ""));
    } else {
      const targetModId = defaultModuleId || modules[0]?.id || "";
      const targetMod = modules.find((m) => m.id === targetModId);
      setModuleId(targetModId);
      setTitle("");
      setLessonType("article");
      setVideoUrl("");
      setPdfUrl("");
      setLiveUrl("");
      setDurationMinutes("10");
      setOrderIndex(String((targetMod?.lessons.length ?? 0) + 1));
      setIsPreview(false);
      setContentHtml("");
    }
  }, [open, editingLesson, defaultModuleId, modules]);

  const ytPreviewId = lessonType === "youtube_video" ? extractYouTubeVideoId(videoUrl) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleId) {
      notify.warning("Silakan pilih modul terlebih dahulu.");
      return;
    }
    if (title.trim().length < 3) {
      notify.warning("Judul materi minimal 3 karakter.");
      return;
    }
    if (lessonType === "youtube_video" && !extractYouTubeVideoId(videoUrl)) {
      notify.warning("Masukkan URL atau ID YouTube yang valid.");
      return;
    }

    const payload = {
      module_id: moduleId,
      title: title.trim(),
      lesson_type: lessonType,
      content_markdown: contentHtml || undefined,
      video_url: lessonType === "youtube_video" ? videoUrl.trim() : undefined,
      pdf_url: lessonType === "pdf" ? pdfUrl.trim() || undefined : undefined,
      live_meeting_url: lessonType === "live_link" ? liveUrl.trim() || undefined : undefined,
      duration_minutes: Math.max(1, Number(durationMinutes) || 10),
      order_index: Math.max(1, Number(orderIndex) || 1),
      is_preview: isPreview,
    };

    try {
      if (editingLesson) {
        await updateLesson({ id: editingLesson.id, body: payload }).unwrap();
        notify.success("Materi berhasil diperbarui!");
      } else {
        await createLesson({ moduleId, ...payload }).unwrap();
        notify.success("Materi baru berhasil ditambahkan!");
      }
      onOpenChange(false);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal menyimpan materi. Silakan coba lagi."));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editingLesson ? "Edit Materi Pembelajaran" : "Tambah Materi Baru"}
          </DialogTitle>
          <DialogDescription>
            Tulis konten materi dengan editor visual yang mendukung heading, daftar, blok kode, dan
            penyisipan gambar otomatis WebP (unggah, URL, tempel Ctrl+V, atau seret-lepas).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Modul *</label>
              <select
                value={moduleId}
                onChange={(e) => setModuleId(e.target.value)}
                className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
              >
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Jenis Materi *</label>
              <select
                value={lessonType}
                onChange={(e) => setLessonType(e.target.value as LessonItem["lesson_type"])}
                className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
              >
                <option value="article">Artikel Interaktif (Rich Text + Gambar)</option>
                <option value="youtube_video">Video YouTube Terpublikasi</option>
                <option value="pdf">Dokumen PDF</option>
                <option value="live_link">Tautan Live Class / Mentoring</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Judul Materi *</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Pendahuluan & Alur Desain AI"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Estimasi Durasi (Menit)</label>
              <Input
                type="number"
                min={1}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Urutan Materi</label>
              <Input
                type="number"
                min={1}
                value={orderIndex}
                onChange={(e) => setOrderIndex(e.target.value)}
              />
            </div>
          </div>

          {lessonType === "youtube_video" && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold">URL / ID Video YouTube *</label>
              <Input
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                required
              />
              {videoUrl.trim() && (
                <p
                  className={`flex items-center gap-1.5 text-xs ${
                    ytPreviewId ? "text-[#159B79]" : "text-[#DC2626]"
                  }`}
                >
                  {ytPreviewId ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      ID YouTube valid: <span className="font-mono">{ytPreviewId}</span>
                    </>
                  ) : (
                    "Format URL YouTube belum valid."
                  )}
                </p>
              )}
            </div>
          )}

          {lessonType === "pdf" && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Tautan Dokumen PDF</label>
              <Input
                value={pdfUrl}
                onChange={(e) => setPdfUrl(e.target.value)}
                placeholder="https://.../modul-pembelajaran.pdf"
              />
            </div>
          )}

          {lessonType === "live_link" && (
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Tautan Ruang Live Meeting (Zoom / Google Meet)
              </label>
              <Input
                value={liveUrl}
                onChange={(e) => setLiveUrl(e.target.value)}
                placeholder="https://meet.google.com/..."
              />
            </div>
          )}

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={isPreview}
              onChange={(e) => setIsPreview(e.target.checked)}
              className="accent-[#0B2857]"
            />
            <span>Tandai sebagai materi pratinjau (preview)</span>
          </label>

          <div>
            <label className="mb-1.5 block text-xs font-semibold">
              {lessonType === "article" ? "Isi Konten Materi" : "Catatan & Ringkasan Pendamping"}
            </label>
            <RichTextEditor
              key={`lesson-editor-${editingLesson?.id ?? "new"}-${open ? "open" : "closed"}`}
              value={contentHtml}
              onChange={setContentHtml}
              placeholder="Tulis materi pembelajaran lengkap di sini. Gunakan tombol Gambar atau tempel (Ctrl+V) untuk menyisipkan diagram & ilustrasi..."
              minHeightClass="min-h-[260px]"
              footerLabel="Editor Materi GM-LEARN · Mendukung unggah, URL, tempel (Ctrl+V), & seret-lepas gambar WebP"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" variant="cta" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingLesson ? "Simpan Perubahan Materi" : "Simpan Materi"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
