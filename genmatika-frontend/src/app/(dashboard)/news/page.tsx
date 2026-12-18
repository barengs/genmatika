"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Calendar,
  ExternalLink,
  Eye,
  Heart,
  Loader2,
  MessageSquare,
  Newspaper,
  Plus,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable } from "@/components/data-table/DataTable";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  useCreateArticleMutation,
  useCreateEventMutation,
  useGetEventsQuery,
  useGetNewsCategoriesQuery,
  useGetNewsQuery,
} from "@/store/api/baseApi";
import { useAppSelector } from "@/store";
import type { ArticleListItem } from "@/lib/types";
import { formatShortDate } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

export default function NewsCmsPage() {
  const user = useAppSelector((s) => s.auth.user);
  const canPublish =
    user?.roles.some((r) => ["super_admin", "admin", "content_editor"].includes(r)) ?? false;

  const [tab, setTab] = useState<"articles" | "events">("articles");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sortBy, setSortBy] = useState("published_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  // Article modal state
  const [articleOpen, setArticleOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [tagsText, setTagsText] = useState("Generative AI, Literasi Digital");
  const [status, setStatus] = useState("published");
  const [formError, setFormError] = useState<string | null>(null);

  // Event modal state
  const [eventOpen, setEventOpen] = useState(false);
  const [evTitle, setEvTitle] = useState("");
  const [evType, setEvType] = useState<"webinar" | "workshop" | "competition" | "bootcamp">("webinar");
  const [evDesc, setEvDesc] = useState("");
  const [evStart, setEvStart] = useState("2026-12-28T09:00");
  const [evEnd, setEvEnd] = useState("2026-12-28T12:00");
  const [evRegUrl, setEvRegUrl] = useState("https://genmatika.id/daftar");

  const { data: categoriesRes } = useGetNewsCategoriesQuery();
  const { data: newsRes, isLoading, isError, error: newsErr, refetch } = useGetNewsQuery({
    page,
    per_page: 10,
    search,
    category,
    sort_by: sortBy,
    sort_dir: sortDir,
  });
  const { data: eventsRes, isError: eventsError, error: eventsErr } = useGetEventsQuery();

  useEffect(() => {
    if (isError) {
      notify.error(
        getApiErrorMessage(newsErr, "Gagal memuat daftar artikel berita. Silakan coba muat ulang."),
      );
    }
  }, [isError, newsErr]);

  useEffect(() => {
    if (eventsError) {
      notify.error(
        getApiErrorMessage(eventsErr, "Gagal memuat daftar agenda kegiatan. Silakan coba muat ulang."),
      );
    }
  }, [eventsError, eventsErr]);

  const [createArticle, { isLoading: isCreatingArticle }] = useCreateArticleMutation();
  const [createEvent, { isLoading: isCreatingEvent }] = useCreateEventMutation();

  const categories = categoriesRes?.data ?? [];
  const events = eventsRes?.data ?? [];

  const handleCreateArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (title.trim().length < 5) {
      notify.warning("Judul artikel minimal 5 karakter.");
      return;
    }
    if (content.trim().length < 20) {
      notify.warning("Konten artikel minimal 20 karakter.");
      return;
    }
    try {
      await createArticle({
        title: title.trim(),
        category_id: categoryId || undefined,
        excerpt: excerpt.trim() || undefined,
        content: content.trim(),
        video_embed_url: videoUrl.trim() || undefined,
        status,
        tags: tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }).unwrap();
      notify.success("Artikel berita berhasil disimpan!");
      setTitle("");
      setExcerpt("");
      setContent("");
      setVideoUrl("");
      setArticleOpen(false);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan artikel. Silakan coba lagi.");
      setFormError(msg);
      notify.error(msg);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) {
      notify.warning("Judul agenda wajib diisi.");
      return;
    }
    if (!evStart || !evEnd) {
      notify.warning("Waktu mulai dan selesai agenda wajib diisi.");
      return;
    }
    if (new Date(evEnd) < new Date(evStart)) {
      notify.warning("Waktu selesai agenda harus setelah waktu mulai.");
      return;
    }
    try {
      await createEvent({
        title: evTitle.trim(),
        description: evDesc.trim(),
        event_type: evType,
        start_at: new Date(evStart).toISOString(),
        end_at: new Date(evEnd).toISOString(),
        registration_url: evRegUrl.trim() || undefined,
      }).unwrap();
      notify.success("Agenda kegiatan berhasil ditambahkan!");
      setEvTitle("");
      setEvDesc("");
      setEventOpen(false);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal menyimpan agenda kegiatan. Silakan coba lagi."));
    }
  };

  const columns = useMemo<ColumnDef<ArticleListItem, unknown>[]>(
    () => [
      {
        accessorKey: "title",
        header: "Judul Artikel",
        cell: ({ row }) => (
          <div className="max-w-md">
            <Link
              href={`/news/${row.original.slug}`}
              className="font-semibold text-[var(--text-primary)] hover:text-[#1688D4]"
            >
              {row.original.title}
            </Link>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <span>{row.original.author_name}</span>
              {row.original.tags.slice(0, 2).map((t) => (
                <span key={t} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">
                  #{t}
                </span>
              ))}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "category_name",
        header: "Kategori",
        enableSorting: false,
        cell: ({ row }) => <Badge variant="info">{row.original.category_name || "Umum"}</Badge>,
      },
      {
        accessorKey: "views_count",
        header: "Interaksi",
        cell: ({ row }) => (
          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" /> {row.original.views_count}
            </span>
            <span className="inline-flex items-center gap-1">
              <Heart className="h-3.5 w-3.5 text-[#DC2626]" /> {row.original.likes_count}
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3.5 w-3.5 text-[#1688D4]" /> {row.original.comments_count}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.status === "published" ? "success" : "warning"}>
            {row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: "published_at",
        header: "Terbit",
        cell: ({ row }) => (
          <span className="text-xs text-[var(--text-muted)]">
            {formatShortDate(row.original.published_at || row.original.created_at)}
          </span>
        ),
      },
      {
        id: "open",
        header: "Publik",
        enableSorting: false,
        cell: ({ row }) => (
          <Button variant="subtle" size="sm" asChild>
            <Link href={`/news/${row.original.slug}`}>
              Baca
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="GM-NEWS — Tech & AI News Hub"
        subtitle="Kelola artikel berita berstandar SEO, pencarian cepat, dan agenda kegiatan GENMATIKA."
        breadcrumbs={[{ label: "GENMATIKA", href: "/dashboard" }, { label: "GM-NEWS" }]}
        actions={
          canPublish && (
            <div className="flex items-center gap-2">
              <Dialog open={eventOpen} onOpenChange={setEventOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm">
                    <Calendar className="h-4 w-4 text-[#1688D4]" />
                    Tambah Agenda
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Tambah Agenda Kegiatan GENMATIKA</DialogTitle>
                    <DialogDescription>Publikasikan webinar, workshop, kompetisi, atau bootcamp.</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleCreateEvent} className="space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Judul Agenda</label>
                      <Input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} required />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Tipe</label>
                        <select
                          value={evType}
                          onChange={(e) => setEvType(e.target.value as typeof evType)}
                          className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                        >
                          <option value="webinar">Webinar</option>
                          <option value="workshop">Workshop</option>
                          <option value="bootcamp">Bootcamp</option>
                          <option value="competition">Kompetisi</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Tautan Pendaftaran</label>
                        <Input value={evRegUrl} onChange={(e) => setEvRegUrl(e.target.value)} />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Mulai</label>
                        <Input type="datetime-local" value={evStart} onChange={(e) => setEvStart(e.target.value)} required />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Selesai</label>
                        <Input type="datetime-local" value={evEnd} onChange={(e) => setEvEnd(e.target.value)} required />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Deskripsi</label>
                      <textarea
                        rows={3}
                        value={evDesc}
                        onChange={(e) => setEvDesc(e.target.value)}
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setEventOpen(false)}>Batal</Button>
                      <Button type="submit" variant="cta" disabled={isCreatingEvent}>
                        {isCreatingEvent && <Loader2 className="h-4 w-4 animate-spin" />}
                        Simpan Agenda
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>

              <Dialog open={articleOpen} onOpenChange={setArticleOpen}>
                <DialogTrigger asChild>
                  <Button variant="cta" size="sm">
                    <Plus className="h-4 w-4" />
                    Tulis Artikel
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>Tulis Artikel Berita Baru</DialogTitle>
                    <DialogDescription>
                      Mendukung format Markdown, multi-tag, dan embed video YouTube terpublikasi.
                    </DialogDescription>
                  </DialogHeader>
                  {formError && (
                    <div className="mb-3 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-[#DC2626] dark:bg-slate-900/50">
                      {formError}
                    </div>
                  )}
                  <form onSubmit={handleCreateArticle} className="space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Judul Artikel</label>
                      <Input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Minimal 5 karakter"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Kategori</label>
                        <select
                          value={categoryId}
                          onChange={(e) => setCategoryId(e.target.value)}
                          className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                        >
                          <option value="">Pilih Kategori</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Status Publikasi</label>
                        <select
                          value={status}
                          onChange={(e) => setStatus(e.target.value)}
                          className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                        >
                          <option value="published">Published (Langsung Tayang)</option>
                          <option value="draft">Draft</option>
                          <option value="review">Review</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Ringkasan (Excerpt)</label>
                      <Input
                        value={excerpt}
                        onChange={(e) => setExcerpt(e.target.value)}
                        placeholder="Ringkasan singkat untuk SEO dan kartu berita"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Konten Artikel (Markdown)</label>
                      <textarea
                        rows={6}
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder="Tulis isi berita minimal 20 karakter..."
                        required
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1688D4]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Embed YouTube (Opsional)</label>
                        <Input
                          value={videoUrl}
                          onChange={(e) => setVideoUrl(e.target.value)}
                          placeholder="https://www.youtube.com/watch?v=..."
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Tags (pisah koma)</label>
                        <Input value={tagsText} onChange={(e) => setTagsText(e.target.value)} />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <Button type="button" variant="outline" onClick={() => setArticleOpen(false)}>Batal</Button>
                      <Button type="submit" variant="cta" disabled={isCreatingArticle}>
                        {isCreatingArticle && <Loader2 className="h-4 w-4 animate-spin" />}
                        Publikasikan Artikel
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          )
        }
      />

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[var(--border-subtle)] pb-3">
        <button
          type="button"
          onClick={() => setTab("articles")}
          className={`inline-flex items-center gap-2 rounded px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === "articles"
              ? "bg-[#0B2857] text-white"
              : "bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100"
          }`}
        >
          <Newspaper className="h-4 w-4" />
          Artikel Berita ({newsRes?.meta?.total ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setTab("events")}
          className={`inline-flex items-center gap-2 rounded px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === "events"
              ? "bg-[#0B2857] text-white"
              : "bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100"
          }`}
        >
          <Calendar className="h-4 w-4" />
          Agenda & Events ({events.length})
        </button>
      </div>

      {tab === "articles" ? (
        <DataTable
          columns={columns}
          data={newsRes?.data ?? []}
          meta={newsRes?.meta}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => refetch()}
          searchPlaceholder="Cari judul, topik, atau isi artikel..."
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          filterLabel="Kategori"
          filterValue={category}
          onFilterChange={(val) => {
            setCategory(val);
            setPage(1);
          }}
          filterOptions={[
            { label: "Semua Kategori", value: "all" },
            ...categories.map((c) => ({ label: c.name, value: c.slug })),
          ]}
          page={page}
          onPageChange={setPage}
          sortBy={sortBy}
          sortDir={sortDir}
          onSortChange={(col, dir) => {
            setSortBy(col);
            setSortDir(dir);
          }}
          exportFilename="genmatika-berita.csv"
          exportHeaders={["Judul", "Kategori", "Penulis", "Views", "Likes", "Status"]}
          exportRowMapper={(r) => [
            r.title,
            r.category_name || "Umum",
            r.author_name,
            r.views_count,
            r.likes_count,
            r.status,
          ]}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => (
            <Card key={ev.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="orange" className="uppercase">
                    {ev.event_type}
                  </Badge>
                  <span className="text-xs text-[var(--text-muted)]">
                    {formatShortDate(ev.start_at)}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">{ev.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {ev.description}
                </p>
              </div>
              {ev.registration_url && (
                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)]">
                  <Button variant="electric" size="sm" className="w-full" asChild>
                    <a href={ev.registration_url} target="_blank" rel="noreferrer">
                      Daftar Kegiatan
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
