"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  Heart,
  ImagePlus,
  Loader2,
  MessageSquare,
  RefreshCw,
  Save,
  Send,
  Tag as TagIcon,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { PagePlaceholder } from "@/components/ui/page-placeholder";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/news/RichTextEditor";
import {
  useCreateArticleMutation,
  useDeleteArticleMutation,
  useGetArticleByIdQuery,
  useGetNewsCategoriesQuery,
  useGetNewsTagsQuery,
  useUpdateArticleMutation,
  useUploadNewsThumbnailMutation,
} from "@/store/api/baseApi";
import { sanitizeArticleHtml, stripHtmlText } from "@/lib/html-content";
import { convertImageToWebpFile } from "@/lib/image-webp";
import { formatShortDate } from "@/lib/utils";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";

interface NewsArticleEditorPageProps {
  articleId?: string;
}

function slugifyClient(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

const STATUS_META: Record<string, { label: string; variant: "success" | "warning" | "info" | "outline" }> = {
  published: { label: "Published", variant: "success" },
  draft: { label: "Draft", variant: "outline" },
  review: { label: "Review", variant: "warning" },
  scheduled: { label: "Scheduled", variant: "info" },
};

export function NewsArticleEditorPage({ articleId }: NewsArticleEditorPageProps) {
  const router = useRouter();
  const isEditMode = Boolean(articleId);

  const [initialized, setInitialized] = useState(!isEditMode);
  const [slugTouched, setSlugTouched] = useState(isEditMode);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [thumbnailMeta, setThumbnailMeta] = useState<{
    width?: number;
    height?: number;
    size_bytes?: number;
  } | null>(null);
  const [videoEmbedUrl, setVideoEmbedUrl] = useState("");
  const [status, setStatus] = useState("draft");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [isDraggingThumb, setIsDraggingThumb] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const thumbInputRef = useRef<HTMLInputElement | null>(null);

  const { data: categoriesRes } = useGetNewsCategoriesQuery();
  const { data: existingTagsRes } = useGetNewsTagsQuery();
  const {
    data: articleRes,
    isLoading: loadingArticle,
    isError: articleError,
    error: articleErr,
  } = useGetArticleByIdQuery(articleId ?? "", { skip: !articleId });

  const [createArticle, { isLoading: creating }] = useCreateArticleMutation();
  const [updateArticle, { isLoading: updating }] = useUpdateArticleMutation();
  const [deleteArticle, { isLoading: deleting }] = useDeleteArticleMutation();
  const [uploadThumbnail, { isLoading: uploadingThumb }] = useUploadNewsThumbnailMutation();

  const categories = categoriesRes?.data ?? [];
  const existingTags = existingTagsRes?.data ?? [];
  const loadedArticle = articleRes?.data;

  // Set default category on create mode once categories are loaded
  useEffect(() => {
    if (!isEditMode && !categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [isEditMode, categoryId, categories]);

  // Populate form on edit mode once article is loaded
  useEffect(() => {
    if (isEditMode && loadedArticle && !initialized) {
      setTitle(loadedArticle.title);
      setSlug(loadedArticle.slug);
      setCategoryId(loadedArticle.category_id ?? "");
      setExcerpt(loadedArticle.excerpt ?? "");
      setContent(sanitizeArticleHtml(loadedArticle.content ?? ""));
      setThumbnailUrl(loadedArticle.thumbnail_url ?? "");
      setVideoEmbedUrl(loadedArticle.video_embed_url ?? "");
      setStatus(loadedArticle.status || "draft");
      setTags(loadedArticle.tags ?? []);
      setSlugTouched(true);
      setInitialized(true);
    }
  }, [isEditMode, loadedArticle, initialized]);

  useEffect(() => {
    if (articleError) {
      notify.error(getApiErrorMessage(articleErr, "Gagal memuat detail artikel berita."));
    }
  }, [articleError, articleErr]);

  const suggestedTags = useMemo(() => {
    const selectedLower = new Set(tags.map((t) => t.toLowerCase()));
    const q = tagInput.trim().toLowerCase();
    return existingTags
      .filter((t) => !selectedLower.has(t.name.toLowerCase()))
      .filter((t) => (!q ? true : t.name.toLowerCase().includes(q)))
      .slice(0, 12);
  }, [existingTags, tags, tagInput]);

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#+/, "");
    if (!cleaned) return;
    if (tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTagInput("");
      return;
    }
    if (tags.length >= 10) {
      notify.warning("Maksimal 10 tag per artikel.");
      return;
    }
    setTags((prev) => [...prev, cleaned]);
    setTagInput("");
  };

  const removeTag = (target: string) => {
    setTags((prev) => prev.filter((t) => t !== target));
  };

  const handleThumbFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      notify.warning("Pilih berkas gambar yang valid (JPG, PNG, GIF, atau WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify.warning("Ukuran gambar maksimal 5 MB.");
      return;
    }
    try {
      const webpFile = await convertImageToWebpFile(file);
      const fd = new FormData();
      fd.append("file", webpFile);
      const res = await uploadThumbnail(fd).unwrap();
      if (res.data?.url) {
        setThumbnailUrl(res.data.url);
        setThumbnailMeta({
          width: res.data.width,
          height: res.data.height,
          size_bytes: res.data.size_bytes,
        });
        notify.success("Thumbnail berhasil diunggah dan dikonversi ke WebP.");
      }
    } catch (err) {
      notify.error(err, "Gagal mengunggah thumbnail gambar.");
    }
  };

  const submitArticle = async (overrideStatus?: string) => {
    const trimmedTitle = title.trim();
    const plainContent = stripHtmlText(content);

    if (trimmedTitle.length < 5) {
      notify.warning("Judul artikel minimal 5 karakter.");
      return;
    }
    if (plainContent.length < 20) {
      notify.warning("Isi artikel minimal 20 karakter teks.");
      return;
    }

    const finalStatus = overrideStatus ?? status;
    const payload = {
      title: trimmedTitle,
      slug: slug.trim() || undefined,
      category_id: categoryId || undefined,
      excerpt: excerpt.trim() || undefined,
      content: content.trim(),
      thumbnail_url: thumbnailUrl.trim() || undefined,
      video_embed_url: videoEmbedUrl.trim() || undefined,
      status: finalStatus,
      tags,
    };

    try {
      if (isEditMode && articleId) {
        const res = await updateArticle({ id: articleId, body: payload }).unwrap();
        setStatus(res.data.status);
        setSlug(res.data.slug);
        notify.success(
          finalStatus === "published"
            ? "Artikel berhasil diperbarui dan dipublikasikan."
            : "Perubahan artikel berhasil disimpan.",
        );
      } else {
        const res = await createArticle(payload).unwrap();
        notify.success(
          finalStatus === "published"
            ? "Artikel berhasil dipublikasikan!"
            : "Draf artikel berhasil disimpan.",
        );
        router.replace(`/admin/news/${res.data.id}`);
      }
    } catch (err) {
      notify.error(err, "Gagal menyimpan artikel berita.");
    }
  };

  const handleDelete = async () => {
    if (!articleId) return;
    try {
      await deleteArticle(articleId).unwrap();
      notify.success("Artikel berita berhasil dihapus.");
      setDeleteConfirmOpen(false);
      router.push("/admin/news");
    } catch (err) {
      notify.error(err, "Gagal menghapus artikel.");
    }
  };

  const isSaving = creating || updating;
  const statusInfo = STATUS_META[status] ?? { label: status, variant: "outline" as const };

  if (isEditMode && loadingArticle) {
    return <PagePlaceholder variant="editor" title="Memuat artikel berita..." />;
  }

  if (isEditMode && (articleError || (!loadingArticle && !loadedArticle))) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">Artikel Tidak Ditemukan</h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Artikel yang Anda buka mungkin telah dihapus atau ID tidak valid.
          </p>
          <Button className="mt-4" asChild>
            <Link href="/admin/news">
              <ArrowLeft className="h-4 w-4" /> Kembali ke CMS Berita
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEditMode ? "Edit Artikel Berita" : "Tulis Artikel Berita Baru"}
        subtitle={
          isEditMode
            ? "Sunting konten, thumbnail WebP, kategori, tag, dan status publikasi artikel."
            : "Susun artikel berita dengan editor kaya fitur, unggah thumbnail otomatis WebP, dan kelola tag."
        }
        breadcrumbs={[
          { label: "Backoffice", href: "/admin" },
          { label: "CMS Berita", href: "/admin/news" },
          { label: isEditMode ? "Edit Artikel" : "Tulis Artikel" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/news">
                <ArrowLeft className="h-3.5 w-3.5" />
                Kembali
              </Link>
            </Button>
            {isEditMode && slug && (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/news/${slug}`} target="_blank">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Pratinjau
                </Link>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving}
              onClick={() => submitArticle(isEditMode ? status : "draft")}
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {isEditMode ? "Simpan Perubahan" : "Simpan Draft"}
            </Button>
            {status !== "published" && (
              <Button
                type="button"
                variant="cta"
                size="sm"
                disabled={isSaving}
                onClick={() => submitArticle("published")}
              >
                {isSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Publikasikan
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* KOLOM UTAMA: EDITOR DOKUMEN */}
        <div className="space-y-5 lg:col-span-8">
          <Card>
            <CardContent className="space-y-4 p-5">
              {/* Judul Artikel */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  Judul Artikel *
                </label>
                <Input
                  value={title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setTitle(nextTitle);
                    if (!slugTouched) {
                      setSlug(slugifyClient(nextTitle));
                    }
                  }}
                  placeholder="Contoh: Kurikulum AI Generatif untuk Siswa SMA/SMK di Era Digital"
                  className="h-11 text-base font-semibold"
                />
              </div>

              {/* Slug URL */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Slug URL
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setSlugTouched(false);
                      setSlug(slugifyClient(title));
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#1688D4] hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Buat ulang dari judul
                  </button>
                </div>
                <div className="flex items-center overflow-hidden rounded border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900/60">
                  <span className="border-r border-[var(--border-subtle)] px-3 py-2 font-mono text-xs text-[var(--text-muted)]">
                    /news/
                  </span>
                  <input
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(slugifyClient(e.target.value));
                    }}
                    placeholder="slug-artikel-otomatis"
                    className="h-9 flex-1 bg-transparent px-3 font-mono text-xs text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>

              {/* Ringkasan / Excerpt */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  Ringkasan Singkat (Excerpt)
                </label>
                <textarea
                  rows={2}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="Ringkasan 1–2 kalimat yang tampil pada kartu berita dan pratinjau pencarian..."
                  className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#1688D4]"
                />
              </div>

              {/* Editor Isi Artikel */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  Isi Artikel *
                </label>
                <RichTextEditor value={content} onChange={setContent} />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* KOLOM SIDEBAR: PENGATURAN PUBLIKASI, THUMBNAIL, TAG & VIDEO */}
        <div className="space-y-5 lg:col-span-4">
          {/* Status Publikasi & Metadata */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">Publikasi</CardTitle>
                <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  Status Artikel
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="h-9 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  <option value="draft">Draft (Belum Tayang)</option>
                  <option value="review">Review (Tinjau Redaksi)</option>
                  <option value="scheduled">Scheduled (Terjadwal)</option>
                  <option value="published">Published (Tayang di Portal)</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  Kategori Berita
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="h-9 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  <option value="">Tanpa Kategori</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {isEditMode && loadedArticle && (
                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
                  <div className="flex items-center justify-between">
                    <span>Penulis</span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {loadedArticle.author_name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Dibuat</span>
                    <span>{formatShortDate(loadedArticle.created_at)}</span>
                  </div>
                  {loadedArticle.published_at && (
                    <div className="flex items-center justify-between">
                      <span>Dipublikasikan</span>
                      <span>{formatShortDate(loadedArticle.published_at)}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-4 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" /> {loadedArticle.views_count}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-3.5 w-3.5" /> {loadedArticle.likes_count}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5" /> {loadedArticle.comments.length}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-3">
                <Button
                  type="button"
                  variant="cta"
                  size="sm"
                  disabled={isSaving}
                  onClick={() => submitArticle()}
                  className="w-full"
                >
                  {isSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {isEditMode ? "Simpan Artikel" : "Simpan & Lanjutkan"}
                </Button>
                {isEditMode && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteConfirmOpen(true)}
                    className="w-full text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus Artikel Ini
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Thumbnail Artikel (Auto WebP) */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">Thumbnail Berita</CardTitle>
                <Badge variant="info">Auto WebP</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {thumbnailUrl ? (
                <div className="space-y-2.5">
                  <div className="relative aspect-video overflow-hidden rounded border border-[var(--border-subtle)] bg-slate-100 dark:bg-slate-900">
                    <img
                      src={thumbnailUrl}
                      alt="Pratinjau Thumbnail"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  {thumbnailMeta && (
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>
                        {thumbnailMeta.width} × {thumbnailMeta.height}px · WebP
                      </span>
                      {thumbnailMeta.size_bytes && (
                        <span>{formatBytes(thumbnailMeta.size_bytes)}</span>
                      )}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingThumb}
                      onClick={() => thumbInputRef.current?.click()}
                      className="flex-1"
                    >
                      {uploadingThumb ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Ganti Gambar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setThumbnailUrl("");
                        setThumbnailMeta(null);
                      }}
                      className="text-[#DC2626] hover:text-[#DC2626]"
                      title="Hapus thumbnail"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingThumb(true);
                  }}
                  onDragLeave={() => setIsDraggingThumb(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingThumb(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleThumbFile(file);
                  }}
                  onClick={() => thumbInputRef.current?.click()}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded border border-dashed p-6 text-center transition-colors ${
                    isDraggingThumb
                      ? "border-[#1688D4] bg-[#1688D4]/5"
                      : "border-[var(--border-subtle)] bg-slate-50/70 hover:border-[#1688D4] dark:bg-slate-900/40"
                  }`}
                >
                  {uploadingThumb ? (
                    <Loader2 className="h-7 w-7 animate-spin text-[#1688D4]" />
                  ) : (
                    <ImagePlus className="h-7 w-7 text-[var(--text-muted)]" />
                  )}
                  <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                    {uploadingThumb ? "Mengonversi ke WebP..." : "Unggah atau tarik gambar ke sini"}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    JPG, PNG, GIF, atau WebP (maks. 5 MB) · otomatis dikonversi ke WebP
                  </p>
                </div>
              )}

              <input
                ref={thumbInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleThumbFile(file);
                  e.target.value = "";
                }}
              />

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Atau tautan URL thumbnail langsung
                </label>
                <Input
                  value={thumbnailUrl}
                  onChange={(e) => {
                    setThumbnailUrl(e.target.value);
                    setThumbnailMeta(null);
                  }}
                  placeholder="/api/v1/uploads/news/... atau https://..."
                  className="h-8 font-mono text-[11px]"
                />
              </div>
            </CardContent>
          </Card>

          {/* Tag Artikel */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <TagIcon className="h-3.5 w-3.5 text-[#1688D4]" />
                Tag Artikel
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Selected Tags */}
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 rounded-sm border border-[#1688D4]/30 bg-[#1688D4]/10 px-2 py-0.5 text-xs font-medium text-[#0B2857] dark:text-sky-200"
                    >
                      #{t}
                      <button
                        type="button"
                        onClick={() => removeTag(t)}
                        className="cursor-pointer rounded-sm p-0.5 hover:bg-[#1688D4]/20"
                        aria-label={`Hapus tag ${t}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Tag Input */}
              <div className="flex gap-1.5">
                <Input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addTag(tagInput);
                    }
                  }}
                  placeholder="Ketik tag lalu tekan Enter..."
                  className="h-8 flex-1 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => addTag(tagInput)}
                >
                  Tambah
                </Button>
              </div>

              {/* Suggested Existing Tags */}
              {suggestedTags.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                    Tag tersedia (klik untuk menambahkan):
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {suggestedTags.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => addTag(t.name)}
                        className="cursor-pointer rounded-sm border border-[var(--border-subtle)] bg-slate-50 px-2 py-0.5 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[#1688D4] hover:text-[#1688D4] dark:bg-slate-900/50"
                      >
                        + {t.name}
                        {t.article_count > 0 && (
                          <span className="ml-1 text-[10px] text-[var(--text-muted)]">
                            ({t.article_count})
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Video Embed (Opsional) */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <Video className="h-3.5 w-3.5 text-[#FF9418]" />
                Video YouTube (Opsional)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Input
                value={videoEmbedUrl}
                onChange={(e) => setVideoEmbedUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="h-9 text-xs"
              />
              <p className="text-[11px] text-[var(--text-muted)]">
                Bila diisi, pemutar video YouTube akan tampil di bagian atas artikel.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Dialog Konfirmasi Hapus Artikel */}
      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Artikel Berita?</DialogTitle>
            <DialogDescription>
              Artikel <strong>&ldquo;{title}&rdquo;</strong> akan dihapus dari CMS dan tidak lagi
              tampil di portal berita. Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deleting}
              onClick={handleDelete}
            >
              {deleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Ya, Hapus Artikel
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
