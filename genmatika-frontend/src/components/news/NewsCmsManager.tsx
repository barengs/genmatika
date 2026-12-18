"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Calendar,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  FolderKanban,
  Heart,
  Loader2,
  MessageSquare,
  Newspaper,
  Plus,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable } from "@/components/data-table/DataTable";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useCreateArticleMutation,
  useCreateEventMutation,
  useCreateNewsCategoryMutation,
  useDeleteArticleMutation,
  useDeleteEventMutation,
  useDeleteNewsCategoryMutation,
  useDeleteNewsCommentMutation,
  useGetEventsQuery,
  useGetNewsCategoriesQuery,
  useGetNewsCommentsCmsQuery,
  useGetNewsQuery,
  useLazyGetArticleBySlugQuery,
  useModerateNewsCommentMutation,
  useUpdateArticleMutation,
  useUpdateNewsCategoryMutation,
} from "@/store/api/baseApi";
import type { ArticleListItem, NewsCategory } from "@/lib/types";
import { formatShortDate } from "@/lib/utils";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";

type CmsTab = "articles" | "categories" | "events" | "comments";

function slugifyClient(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const STATUS_BADGE: Record<string, { label: string; variant: "success" | "warning" | "info" | "outline" }> = {
  published: { label: "Published", variant: "success" },
  draft: { label: "Draft", variant: "outline" },
  review: { label: "Review", variant: "warning" },
  scheduled: { label: "Scheduled", variant: "info" },
};

export function NewsCmsManager() {
  const [tab, setTab] = useState<CmsTab>("articles");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("published_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [commentStatusFilter, setCommentStatusFilter] = useState("all");

  // Article modal state
  const [articleModalOpen, setArticleModalOpen] = useState(false);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [loadingArticleDetail, setLoadingArticleDetail] = useState(false);
  const [artForm, setArtForm] = useState({
    title: "",
    slug: "",
    category_id: "",
    excerpt: "",
    content: "",
    thumbnail_url: "",
    video_embed_url: "",
    tagsText: "",
    status: "draft",
  });

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<NewsCategory | null>(null);
  const [catSlugTouched, setCatSlugTouched] = useState(false);
  const [catForm, setCatForm] = useState({ name: "", slug: "", description: "" });

  // Event modal state
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [evForm, setEvForm] = useState({
    title: "",
    event_type: "webinar" as "webinar" | "workshop" | "competition" | "bootcamp",
    description: "",
    start_at: "2026-12-28T09:00",
    end_at: "2026-12-28T12:00",
    registration_url: "https://genmatika.id/daftar",
  });

  const { data: categoriesRes } = useGetNewsCategoriesQuery();
  const {
    data: newsRes,
    isLoading: newsLoading,
    isError: newsError,
    error: newsErr,
    refetch: refetchNews,
  } = useGetNewsQuery({
    page,
    per_page: 10,
    search,
    category: categoryFilter,
    status: statusFilter,
    sort_by: sortBy,
    sort_dir: sortDir,
  });
  const { data: eventsRes } = useGetEventsQuery();
  const { data: commentsRes, isLoading: commentsLoading } = useGetNewsCommentsCmsQuery(
    { status: commentStatusFilter },
    { skip: tab !== "comments" },
  );

  const [fetchArticleDetail] = useLazyGetArticleBySlugQuery();
  const [createArticle, { isLoading: creatingArt }] = useCreateArticleMutation();
  const [updateArticle, { isLoading: updatingArt }] = useUpdateArticleMutation();
  const [deleteArticle, { isLoading: deletingArt }] = useDeleteArticleMutation();

  const [createCategory, { isLoading: creatingCat }] = useCreateNewsCategoryMutation();
  const [updateCategory, { isLoading: updatingCat }] = useUpdateNewsCategoryMutation();
  const [deleteCategory, { isLoading: deletingCat }] = useDeleteNewsCategoryMutation();

  const [createEvent, { isLoading: creatingEv }] = useCreateEventMutation();
  const [deleteEvent, { isLoading: deletingEv }] = useDeleteEventMutation();

  const [moderateComment] = useModerateNewsCommentMutation();
  const [deleteComment] = useDeleteNewsCommentMutation();

  const categories = categoriesRes?.data ?? [];
  const articles = newsRes?.data ?? [];
  const events = eventsRes?.data ?? [];
  const comments = commentsRes?.data ?? [];

  useEffect(() => {
    if (newsError) {
      notify.error(getApiErrorMessage(newsErr, "Gagal memuat daftar artikel CMS."));
    }
  }, [newsError, newsErr]);

  const openCreateArticle = () => {
    setEditingArticleId(null);
    setSlugTouched(false);
    setArtForm({
      title: "",
      slug: "",
      category_id: categories[0]?.id ?? "",
      excerpt: "",
      content: "",
      thumbnail_url: "",
      video_embed_url: "",
      tagsText: "AI Literacy, GENMATIKA",
      status: "draft",
    });
    setArticleModalOpen(true);
  };

  const openEditArticle = async (item: ArticleListItem) => {
    setEditingArticleId(item.id);
    setSlugTouched(true);
    setLoadingArticleDetail(true);
    setArticleModalOpen(true);
    try {
      const res = await fetchArticleDetail(item.slug, false).unwrap();
      const d = res.data;
      setArtForm({
        title: d.title,
        slug: d.slug,
        category_id: d.category_id ?? "",
        excerpt: d.excerpt ?? "",
        content: d.content ?? "",
        thumbnail_url: d.thumbnail_url ?? "",
        video_embed_url: d.video_embed_url ?? "",
        tagsText: (d.tags ?? []).join(", "),
        status: d.status,
      });
    } catch (err) {
      notify.error(err, "Gagal memuat detail artikel untuk disunting.");
      setArticleModalOpen(false);
    } finally {
      setLoadingArticleDetail(false);
    }
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (artForm.title.trim().length < 5) {
      notify.warning("Judul artikel minimal 5 karakter.");
      return;
    }
    if (artForm.content.trim().length < 20) {
      notify.warning("Konten artikel minimal 20 karakter.");
      return;
    }
    const payload = {
      title: artForm.title.trim(),
      slug: artForm.slug.trim() || undefined,
      category_id: artForm.category_id || undefined,
      excerpt: artForm.excerpt.trim() || undefined,
      content: artForm.content.trim(),
      thumbnail_url: artForm.thumbnail_url.trim() || undefined,
      video_embed_url: artForm.video_embed_url.trim() || undefined,
      status: artForm.status,
      tags: artForm.tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    };

    try {
      if (editingArticleId) {
        await updateArticle({ id: editingArticleId, body: payload }).unwrap();
        notify.success("Artikel berita berhasil diperbarui.");
      } else {
        await createArticle(payload).unwrap();
        notify.success(
          payload.status === "published"
            ? "Artikel berhasil dipublikasikan."
            : "Draf artikel berhasil disimpan.",
        );
      }
      setArticleModalOpen(false);
    } catch (err) {
      notify.error(err, "Gagal menyimpan artikel.");
    }
  };

  const handleDeleteArticle = async (item: ArticleListItem) => {
    try {
      await deleteArticle(item.id).unwrap();
      notify.success(`Artikel "${item.title}" berhasil dihapus.`);
    } catch (err) {
      notify.error(err, "Gagal menghapus artikel.");
    }
  };

  const openCreateCategory = () => {
    setEditingCategory(null);
    setCatSlugTouched(false);
    setCatForm({ name: "", slug: "", description: "" });
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: NewsCategory) => {
    setEditingCategory(cat);
    setCatSlugTouched(true);
    setCatForm({ name: cat.name, slug: cat.slug, description: cat.description });
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (catForm.name.trim().length < 2) {
      notify.warning("Nama kategori minimal 2 karakter.");
      return;
    }
    const payload = {
      name: catForm.name.trim(),
      slug: catForm.slug.trim() || undefined,
      description: catForm.description.trim(),
    };
    try {
      if (editingCategory) {
        await updateCategory({ id: editingCategory.id, body: payload }).unwrap();
        notify.success(`Kategori "${payload.name}" berhasil diperbarui.`);
      } else {
        await createCategory(payload).unwrap();
        notify.success(`Kategori "${payload.name}" berhasil ditambahkan.`);
      }
      setCatModalOpen(false);
    } catch (err) {
      notify.error(err, "Gagal menyimpan kategori berita.");
    }
  };

  const handleDeleteCategory = async (cat: NewsCategory) => {
    try {
      await deleteCategory(cat.id).unwrap();
      notify.success(`Kategori "${cat.name}" berhasil dihapus.`);
    } catch (err) {
      notify.error(err, "Gagal menghapus kategori berita.");
    }
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (evForm.title.trim().length < 4) {
      notify.warning("Judul agenda minimal 4 karakter.");
      return;
    }
    if (new Date(evForm.end_at) <= new Date(evForm.start_at)) {
      notify.warning("Waktu selesai agenda harus setelah waktu mulai.");
      return;
    }
    try {
      await createEvent({
        title: evForm.title.trim(),
        event_type: evForm.event_type,
        description: evForm.description.trim() || undefined,
        start_at: new Date(evForm.start_at).toISOString(),
        end_at: new Date(evForm.end_at).toISOString(),
        registration_url: evForm.registration_url.trim() || undefined,
      }).unwrap();
      notify.success("Agenda kegiatan berhasil ditambahkan.");
      setEventModalOpen(false);
      setEvForm((prev) => ({ ...prev, title: "", description: "" }));
    } catch (err) {
      notify.error(err, "Gagal menambahkan agenda kegiatan.");
    }
  };

  const handleDeleteEvent = async (id: string, title: string) => {
    try {
      await deleteEvent(id).unwrap();
      notify.success(`Agenda "${title}" berhasil dihapus.`);
    } catch (err) {
      notify.error(err, "Gagal menghapus agenda.");
    }
  };

  const handleModerateComment = async (id: string, status: "visible" | "hidden" | "flagged") => {
    try {
      await moderateComment({ id, body: { status } }).unwrap();
      notify.success(`Status komentar diperbarui menjadi ${status}.`);
    } catch (err) {
      notify.error(err, "Gagal memperbarui status komentar.");
    }
  };

  const handleDeleteComment = async (id: string) => {
    try {
      await deleteComment(id).unwrap();
      notify.success("Komentar berhasil dihapus.");
    } catch (err) {
      notify.error(err, "Gagal menghapus komentar.");
    }
  };

  const columns = useMemo<ColumnDef<ArticleListItem, unknown>[]>(
    () => [
      {
        accessorKey: "title",
        header: "Artikel & Slug",
        cell: ({ row }) => (
          <div className="max-w-md">
            <div className="font-semibold text-[var(--text-primary)]">{row.original.title}</div>
            <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
              /news/{row.original.slug}
            </div>
            {row.original.tags.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {row.original.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-sm bg-slate-100 px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] dark:bg-slate-800"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        ),
      },
      {
        accessorKey: "category_name",
        header: "Kategori",
        enableSorting: false,
        cell: ({ row }) => (
          <Badge variant="outline">{row.original.category_name || "Tanpa Kategori"}</Badge>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const info = STATUS_BADGE[row.original.status] ?? {
            label: row.original.status,
            variant: "outline" as const,
          };
          return <Badge variant={info.variant}>{info.label}</Badge>;
        },
      },
      {
        accessorKey: "views_count",
        header: "Statistik",
        cell: ({ row }) => (
          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" /> {row.original.views_count}
            </span>
            <span className="inline-flex items-center gap-1">
              <Heart className="h-3.5 w-3.5" /> {row.original.likes_count}
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3.5 w-3.5" /> {row.original.comments_count}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "published_at",
        header: "Tanggal",
        cell: ({ row }) => (
          <span className="text-xs text-[var(--text-muted)]">
            {formatShortDate(row.original.published_at || row.original.created_at)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Aksi CMS",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="sm" asChild title="Pratinjau di Portal">
              <Link href={`/news/${row.original.slug}`} target="_blank">
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openEditArticle(row.original)}
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={deletingArt}
              onClick={() => handleDeleteArticle(row.original)}
              className="text-[#DC2626] hover:text-[#DC2626]"
              title="Hapus artikel"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ),
      },
    ],
    [deletingArt],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="CMS Berita & Agenda (GM-NEWS)"
        subtitle="Kelola artikel, pengaturan slug, status publikasi, kategori berita, agenda, dan moderasi komentar."
        breadcrumbs={[
          { label: "Backoffice", href: "/admin" },
          { label: "CMS Berita" },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={openCreateCategory}>
              <FolderKanban className="h-3.5 w-3.5" />
              Kategori Baru
            </Button>
            <Button variant="cta" size="sm" onClick={openCreateArticle}>
              <Plus className="h-3.5 w-3.5" />
              Tulis Artikel
            </Button>
          </div>
        }
      />

      {/* Tabs CMS */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {[
          { key: "articles" as const, label: `Artikel (${newsRes?.meta?.total ?? articles.length})`, icon: Newspaper },
          { key: "categories" as const, label: `Kategori Berita (${categories.length})`, icon: FolderKanban },
          { key: "events" as const, label: `Agenda & Event (${events.length})`, icon: Calendar },
          { key: "comments" as const, label: "Moderasi Komentar", icon: MessageSquare },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded border px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "border-[#0B2857] bg-[#0B2857] text-white"
                  : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ARTIKEL */}
      {tab === "articles" && (
        <DataTable
          columns={columns}
          data={articles}
          meta={newsRes?.meta}
          isLoading={newsLoading}
          isError={newsError}
          onRetry={() => refetchNews()}
          searchPlaceholder="Cari judul, slug, atau konten artikel..."
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          filterLabel="Kategori"
          filterValue={categoryFilter}
          onFilterChange={(val) => {
            setCategoryFilter(val);
            setPage(1);
          }}
          filterOptions={[
            { label: "Semua Kategori", value: "all" },
            ...categories.map((c) => ({ label: c.name, value: c.slug })),
          ]}
          toolbarExtra={
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter status artikel"
              className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="all">Semua Status</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="review">Review</option>
              <option value="scheduled">Scheduled</option>
            </select>
          }
          page={page}
          onPageChange={setPage}
          sortBy={sortBy}
          sortDir={sortDir}
          onSortChange={(col, dir) => {
            setSortBy(col);
            setSortDir(dir);
          }}
          exportFilename="genmatika-cms-berita.csv"
          exportHeaders={["Judul", "Slug", "Kategori", "Status", "Views", "Likes"]}
          exportRowMapper={(row) => [
            row.title,
            row.slug,
            row.category_name || "-",
            row.status,
            row.views_count,
            row.likes_count,
          ]}
        />
      )}

      {/* TAB 2: KATEGORI BERITA */}
      {tab === "categories" && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="text-base">Kategori Berita</CardTitle>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Atur taksonomi, slug URL, dan deskripsi kategori untuk portal berita GENMATIKA.
              </p>
            </div>
            <Button variant="cta" size="sm" onClick={openCreateCategory}>
              <Plus className="h-3.5 w-3.5" />
              Tambah Kategori
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] dark:bg-slate-900/60">
                  <tr>
                    <th className="px-4 py-3">Nama Kategori</th>
                    <th className="px-4 py-3">Slug</th>
                    <th className="px-4 py-3">Deskripsi</th>
                    <th className="px-4 py-3 text-center">Artikel</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {categories.map((cat) => (
                    <tr key={cat.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{cat.name}</td>
                      <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">{cat.slug}</td>
                      <td className="max-w-md px-4 py-3 text-[var(--text-muted)]">
                        {cat.description || "—"}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-[var(--text-primary)]">
                        {cat.article_count ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button variant="outline" size="sm" onClick={() => openEditCategory(cat)}>
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={deletingCat}
                            onClick={() => handleDeleteCategory(cat)}
                            className="text-[#DC2626] hover:text-[#DC2626]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {categories.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-muted)]">
                        Belum ada kategori berita.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 3: AGENDA & EVENT */}
      {tab === "events" && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="text-base">Agenda & Event</CardTitle>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Kelola jadwal webinar, workshop, kompetisi, dan bootcamp GENMATIKA.
              </p>
            </div>
            <Button variant="cta" size="sm" onClick={() => setEventModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Tambah Agenda
            </Button>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col justify-between rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant="info">{ev.event_type}</Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={deletingEv}
                      onClick={() => handleDeleteEvent(ev.id, ev.title)}
                      className="h-7 px-2 text-[#DC2626] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-[var(--text-primary)]">{ev.title}</h3>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{ev.description || "—"}</p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                  <span>{formatShortDate(ev.start_at)}</span>
                  {ev.registration_url && (
                    <a
                      href={ev.registration_url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[#1688D4] hover:underline"
                    >
                      Tautan Daftar
                    </a>
                  )}
                </div>
              </div>
            ))}
            {events.length === 0 && (
              <p className="py-6 text-center text-xs text-[var(--text-muted)] md:col-span-2">
                Belum ada agenda kegiatan.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 4: MODERASI KOMENTAR */}
      {tab === "comments" && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="text-base">Moderasi Komentar Artikel</CardTitle>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Tinjau, sembunyikan, atau hapus komentar pembaca dari seluruh artikel berita.
              </p>
            </div>
            <select
              value={commentStatusFilter}
              onChange={(e) => setCommentStatusFilter(e.target.value)}
              className="h-9 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs"
            >
              <option value="all">Semua Status</option>
              <option value="visible">Tampil (Visible)</option>
              <option value="flagged">Ditandai (Flagged)</option>
              <option value="hidden">Disembunyikan (Hidden)</option>
            </select>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {commentsLoading ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">Memuat komentar...</p>
            ) : comments.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                Tidak ada komentar pada filter ini.
              </p>
            ) : (
              comments.map((c) => (
                <div
                  key={c.id}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">{c.user_name}</span>
                      <span className="mx-1.5 text-[var(--text-muted)]">di</span>
                      <Link
                        href={`/news/${c.article_slug}`}
                        target="_blank"
                        className="font-medium text-[#1688D4] hover:underline"
                      >
                        {c.article_title}
                      </Link>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant={
                          c.status === "visible"
                            ? "success"
                            : c.status === "flagged"
                              ? "warning"
                              : "outline"
                        }
                      >
                        {c.status}
                      </Badge>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {formatShortDate(c.created_at)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">{c.body}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                    {c.status !== "visible" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleModerateComment(c.id, "visible")}
                      >
                        <Eye className="h-3.5 w-3.5" /> Tampilkan
                      </Button>
                    )}
                    {c.status !== "hidden" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleModerateComment(c.id, "hidden")}
                      >
                        <EyeOff className="h-3.5 w-3.5" /> Sembunyikan
                      </Button>
                    )}
                    {c.status !== "flagged" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleModerateComment(c.id, "flagged")}
                      >
                        <Flag className="h-3.5 w-3.5" /> Tandai
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteComment(c.id)}
                      className="text-[#DC2626] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Hapus
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* MODAL ARTIKEL (CREATE & EDIT + SLUG EDITOR) */}
      <Dialog open={articleModalOpen} onOpenChange={setArticleModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingArticleId ? "Sunting Artikel Berita" : "Tulis Artikel Baru"}</DialogTitle>
            <DialogDescription>
              Atur judul, slug URL, kategori, status publikasi, tag, dan isi konten artikel.
            </DialogDescription>
          </DialogHeader>

          {loadingArticleDetail ? (
            <div className="flex items-center justify-center py-10 text-sm text-[var(--text-muted)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Memuat isi artikel...
            </div>
          ) : (
            <form onSubmit={handleSaveArticle} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold">Judul Artikel</label>
                <Input
                  value={artForm.title}
                  onChange={(e) => {
                    const val = e.target.value;
                    setArtForm((prev) => ({
                      ...prev,
                      title: val,
                      slug: slugTouched ? prev.slug : slugifyClient(val),
                    }));
                  }}
                  placeholder="Contoh: Panduan Literasi AI untuk Pelajar SMA/SMK"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold">Slug URL</label>
                  <button
                    type="button"
                    onClick={() => {
                      setSlugTouched(false);
                      setArtForm((prev) => ({ ...prev, slug: slugifyClient(prev.title) }));
                    }}
                    className="cursor-pointer text-[11px] font-medium text-[#1688D4] hover:underline"
                  >
                    Buat otomatis dari judul
                  </button>
                </div>
                <div className="flex items-center rounded border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900">
                  <span className="border-r border-[var(--border-subtle)] px-2.5 font-mono text-xs text-[var(--text-muted)]">
                    /news/
                  </span>
                  <input
                    value={artForm.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setArtForm((prev) => ({ ...prev, slug: slugifyClient(e.target.value) }));
                    }}
                    placeholder="slug-artikel-berita"
                    className="h-10 flex-1 bg-transparent px-3 font-mono text-xs text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Kategori</label>
                  <select
                    value={artForm.category_id}
                    onChange={(e) => setArtForm((p) => ({ ...p, category_id: e.target.value }))}
                    className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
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
                  <label className="mb-1 block text-xs font-semibold">Status Publikasi</label>
                  <select
                    value={artForm.status}
                    onChange={(e) => setArtForm((p) => ({ ...p, status: e.target.value }))}
                    className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                  >
                    <option value="draft">Draft (Belum Tayang)</option>
                    <option value="review">Review (Menunggu Tinjauan)</option>
                    <option value="scheduled">Scheduled (Terjadwal)</option>
                    <option value="published">Published (Tayang di Portal)</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">URL Thumbnail (Opsional)</label>
                  <Input
                    value={artForm.thumbnail_url}
                    onChange={(e) => setArtForm((p) => ({ ...p, thumbnail_url: e.target.value }))}
                    placeholder="https://..."
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">URL Video YouTube (Opsional)</label>
                  <Input
                    value={artForm.video_embed_url}
                    onChange={(e) => setArtForm((p) => ({ ...p, video_embed_url: e.target.value }))}
                    placeholder="https://youtube.com/watch?v=..."
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Ringkasan (Excerpt / SEO)</label>
                <Input
                  value={artForm.excerpt}
                  onChange={(e) => setArtForm((p) => ({ ...p, excerpt: e.target.value }))}
                  placeholder="Ringkasan singkat 1–2 kalimat yang tampil di kartu berita"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Tag (pisahkan dengan koma)</label>
                <Input
                  value={artForm.tagsText}
                  onChange={(e) => setArtForm((p) => ({ ...p, tagsText: e.target.value }))}
                  placeholder="AI Literacy, Beasiswa, Teknologi"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Konten Artikel</label>
                <textarea
                  rows={7}
                  value={artForm.content}
                  onChange={(e) => setArtForm((p) => ({ ...p, content: e.target.value }))}
                  placeholder="Tulis isi artikel lengkap di sini..."
                  className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#1688D4]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
                <Button type="button" variant="outline" onClick={() => setArticleModalOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="cta" disabled={creatingArt || updatingArt}>
                  {(creatingArt || updatingArt) && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingArticleId ? "Simpan Perubahan" : "Simpan Artikel"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL KATEGORI */}
      <Dialog open={catModalOpen} onOpenChange={setCatModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCategory ? "Edit Kategori Berita" : "Tambah Kategori Berita"}</DialogTitle>
            <DialogDescription>
              Kategori membantu mengelompokkan artikel berita di portal pembaca.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCategory} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold">Nama Kategori</label>
              <Input
                value={catForm.name}
                onChange={(e) => {
                  const val = e.target.value;
                  setCatForm((p) => ({
                    ...p,
                    name: val,
                    slug: catSlugTouched ? p.slug : slugifyClient(val),
                  }));
                }}
                placeholder="Contoh: Teknologi & AI"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Slug Kategori</label>
              <Input
                value={catForm.slug}
                onChange={(e) => {
                  setCatSlugTouched(true);
                  setCatForm((p) => ({ ...p, slug: slugifyClient(e.target.value) }));
                }}
                placeholder="teknologi-ai"
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Deskripsi</label>
              <textarea
                rows={3}
                value={catForm.description}
                onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Penjelasan singkat kategori..."
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
              <Button type="button" variant="outline" onClick={() => setCatModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="cta" disabled={creatingCat || updatingCat}>
                {(creatingCat || updatingCat) && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingCategory ? "Simpan Perubahan" : "Simpan Kategori"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL AGENDA */}
      <Dialog open={eventModalOpen} onOpenChange={setEventModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah Agenda Kegiatan</DialogTitle>
            <DialogDescription>Publikasikan jadwal webinar, workshop, atau kompetisi baru.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEvent} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold">Judul Agenda</label>
              <Input
                value={evForm.title}
                onChange={(e) => setEvForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Webinar Nasional Prompt Engineering"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Jenis Kegiatan</label>
                <select
                  value={evForm.event_type}
                  onChange={(e) =>
                    setEvForm((p) => ({
                      ...p,
                      event_type: e.target.value as typeof p.event_type,
                    }))
                  }
                  className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                >
                  <option value="webinar">Webinar</option>
                  <option value="workshop">Workshop</option>
                  <option value="bootcamp">Bootcamp</option>
                  <option value="competition">Kompetisi</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Tautan Pendaftaran</label>
                <Input
                  value={evForm.registration_url}
                  onChange={(e) => setEvForm((p) => ({ ...p, registration_url: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Mulai</label>
                <Input
                  type="datetime-local"
                  value={evForm.start_at}
                  onChange={(e) => setEvForm((p) => ({ ...p, start_at: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Selesai</label>
                <Input
                  type="datetime-local"
                  value={evForm.end_at}
                  onChange={(e) => setEvForm((p) => ({ ...p, end_at: e.target.value }))}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Deskripsi</label>
              <textarea
                rows={3}
                value={evForm.description}
                onChange={(e) => setEvForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
              <Button type="button" variant="outline" onClick={() => setEventModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="cta" disabled={creatingEv}>
                {creatingEv && <Loader2 className="h-4 w-4 animate-spin" />}
                Publikasikan Agenda
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
