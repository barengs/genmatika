"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  Check,
  Clock,
  Eye,
  Heart,
  Loader2,
  MessageSquare,
  Send,
  Share2,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { YouTubeEmbedPlayer } from "@/components/video/YouTubeEmbedPlayer";
import { NewsDetailSidebar } from "@/components/news/NewsDetailSidebar";
import {
  useAddArticleCommentMutation,
  useGetArticleBySlugQuery,
  useToggleArticleInteractionMutation,
} from "@/store/api/baseApi";
import { useAppSelector } from "@/store";
import { formatShortDate } from "@/lib/utils";
import { sanitizeArticleHtml, stripHtmlText } from "@/lib/html-content";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

interface NewsArticleDetailViewProps {
  slug: string;
  backHref: string;
  backLabel?: string;
  showBackBar?: boolean;
}

export function NewsArticleDetailView({
  slug,
  backHref,
  backLabel = "Kembali ke Portal Berita",
  showBackBar = true,
}: NewsArticleDetailViewProps) {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [commentBody, setCommentBody] = useState("");
  const [actionHint, setActionHint] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const { data, isLoading, isError, error: articleError } = useGetArticleBySlugQuery(slug);
  const [toggleInteraction] = useToggleArticleInteractionMutation();
  const [addComment, { isLoading: isPosting }] = useAddArticleCommentMutation();

  useEffect(() => {
    if (isError) {
      notify.error(
        getApiErrorMessage(articleError, "Gagal memuat artikel berita. Silakan coba lagi."),
      );
    }
  }, [isError, articleError]);

  const article = data?.data;

  const readingMinutes = article
    ? Math.max(
        1,
        Math.ceil(
          stripHtmlText(article.content)
            .split(/\s+/)
            .filter(Boolean).length / 200,
        ),
      )
    : 1;

  const handleCopyLink = async () => {
    try {
      if (!navigator.clipboard) {
        notify.warning("Browser tidak mendukung penyalinan otomatis. Salin URL dari address bar.");
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      notify.success("Tautan artikel berhasil disalin!");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      notify.error("Gagal menyalin tautan artikel.");
    }
  };

  const handleInteraction = async (type: "like" | "bookmark") => {
    if (!article) return;
    if (!isAuthenticated) {
      const msg = "Silakan masuk terlebih dahulu untuk menyukai atau menyimpan artikel.";
      setActionHint(msg);
      notify.warning(msg);
      return;
    }
    setActionHint(null);
    try {
      await toggleInteraction({ articleId: article.id, interaction_type: type }).unwrap();
      if (type === "like") {
        notify.success(
          article.is_liked ? "Tanda suka dibatalkan." : "Artikel berhasil disukai!",
        );
      } else {
        notify.success(
          article.is_bookmarked
            ? "Artikel dihapus dari daftar simpanan."
            : "Artikel berhasil disimpan!",
        );
      }
    } catch (err: unknown) {
      notify.error(
        getApiErrorMessage(err, "Gagal memperbarui interaksi artikel. Silakan coba lagi."),
      );
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article) return;
    if (!isAuthenticated) {
      const msg = "Silakan masuk terlebih dahulu untuk mengirim komentar.";
      setActionHint(msg);
      notify.warning(msg);
      return;
    }
    if (!commentBody.trim()) {
      notify.warning("Mohon tulis komentar Anda terlebih dahulu.");
      return;
    }
    setActionHint(null);
    try {
      await addComment({ articleId: article.id, body: commentBody.trim() }).unwrap();
      setCommentBody("");
      notify.success("Komentar Anda berhasil dikirim!");
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal mengirim komentar. Silakan coba lagi."));
    }
  };

  return (
    <div className="space-y-5">
      {showBackBar && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link href={backHref}>
              <ArrowLeft className="h-4 w-4" /> {backLabel}
            </Link>
          </Button>
          <div className="text-xs text-[var(--text-muted)]">
            <Link href={backHref} className="hover:text-[#1688D4] hover:underline">
              Portal Berita
            </Link>
            <span className="mx-1.5">/</span>
            {article?.category_slug ? (
              <Link
                href={`${backHref}?category=${encodeURIComponent(article.category_slug)}`}
                className="text-[var(--text-secondary)] hover:text-[#1688D4] hover:underline"
              >
                {article.category_name || "Berita"}
              </Link>
            ) : (
              <span className="text-[var(--text-secondary)]">
                {article?.category_name || "Berita"}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {isLoading ? (
            <Card className="space-y-4 p-8">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-48 w-full" />
            </Card>
          ) : isError || !article ? (
            <Card className="p-10 text-center">
              <h1 className="text-xl font-bold text-[var(--text-primary)]">
                Artikel Tidak Ditemukan
              </h1>
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                Artikel yang Anda cari mungkin belum dipublikasikan atau telah dihapus.
              </p>
              <Button className="mt-4" asChild>
                <Link href={backHref}>{backLabel}</Link>
              </Button>
            </Card>
          ) : (
            <article className="space-y-6">
              <Card>
                <CardContent className="p-6 sm:p-8">
                  <div className="flex flex-wrap items-center gap-2">
                    {article.category_slug ? (
                      <Link
                        href={`${backHref}?category=${encodeURIComponent(article.category_slug)}`}
                        className="inline-flex"
                      >
                        <Badge variant="info" className="hover:opacity-85">
                          {article.category_name || "Berita AI & TIK"}
                        </Badge>
                      </Link>
                    ) : (
                      <Badge variant="info">{article.category_name || "Berita AI & TIK"}</Badge>
                    )}
                    {article.tags.map((tag) => (
                      <Badge key={tag} variant="outline">
                        #{tag}
                      </Badge>
                    ))}
                  </div>

                  <h1 className="mt-4 text-2xl leading-tight font-extrabold text-[var(--text-primary)] sm:text-3xl">
                    {article.title}
                  </h1>

                  <p className="mt-3 text-base text-[var(--text-secondary)]">
                    {stripHtmlText(article.excerpt)}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-5 border-y border-[var(--border-subtle)] py-3 text-xs text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      <User className="h-3.5 w-3.5 text-[#1688D4]" />
                      {article.author_name}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatShortDate(article.published_at || article.created_at)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      {readingMinutes} menit baca
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Eye className="h-3.5 w-3.5" />
                      {article.views_count} dibaca
                    </span>
                  </div>

                  {article.thumbnail_url && (
                    <div className="my-6 overflow-hidden rounded border border-[var(--border-subtle)] bg-slate-100 dark:bg-slate-900">
                      <img
                        src={article.thumbnail_url}
                        alt={article.title}
                        className="max-h-[420px] w-full object-cover"
                      />
                    </div>
                  )}

                  {article.video_embed_url && (
                    <div className="my-6">
                      <YouTubeEmbedPlayer videoIdOrUrl={article.video_embed_url} title={article.title} />
                    </div>
                  )}

                  <div
                    className="genmatika-prose mt-6"
                    dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(article.content) }}
                  />

                  {/* Interactions */}
                  <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Button
                        variant={article.is_liked ? "destructive" : "outline"}
                        size="sm"
                        onClick={() => handleInteraction("like")}
                      >
                        <Heart className={`h-4 w-4 ${article.is_liked ? "fill-current" : ""}`} />
                        Suka ({article.likes_count})
                      </Button>
                      <Button
                        variant={article.is_bookmarked ? "electric" : "outline"}
                        size="sm"
                        onClick={() => handleInteraction("bookmark")}
                      >
                        <Bookmark
                          className={`h-4 w-4 ${article.is_bookmarked ? "fill-current" : ""}`}
                        />
                        Simpan ({article.bookmarks_count})
                      </Button>
                      <Button variant="outline" size="sm" onClick={handleCopyLink}>
                        {copiedLink ? (
                          <Check className="h-4 w-4 text-[#159B79]" />
                        ) : (
                          <Share2 className="h-4 w-4" />
                        )}
                        {copiedLink ? "Tersalin" : "Salin Tautan"}
                      </Button>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <MessageSquare className="h-4 w-4" /> {article.comments.length} Komentar
                    </span>
                  </div>

                  {actionHint && (
                    <div className="mt-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                      {actionHint}{" "}
                      <Link href="/login" className="underline">
                        Masuk di sini
                      </Link>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Comments Section */}
              <Card>
                <CardContent className="p-6">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    Diskusi Pembaca ({article.comments.length})
                  </h2>

                  <form onSubmit={handleCommentSubmit} className="mt-4 flex gap-2">
                    <input
                      value={commentBody}
                      onChange={(e) => setCommentBody(e.target.value)}
                      placeholder={
                        isAuthenticated
                          ? "Tulis tanggapan atau pertanyaan Anda..."
                          : "Masuk untuk menambahkan komentar..."
                      }
                      className="flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[#1688D4]"
                    />
                    <Button type="submit" variant="electric" disabled={isPosting}>
                      {isPosting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Kirim
                    </Button>
                  </form>

                  <div className="mt-6 space-y-4">
                    {article.comments.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        Belum ada komentar. Jadilah yang pertama berdiskusi!
                      </p>
                    ) : (
                      article.comments.map((c) => (
                        <div
                          key={c.id}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {c.user_name}
                            </span>
                            <span className="text-[var(--text-muted)]">
                              {formatShortDate(c.created_at)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{c.body}</p>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </article>
          )}
        </div>

        <div className="lg:col-span-4">
          <NewsDetailSidebar
            currentSlug={slug}
            activeCategorySlug={article?.category_slug}
            listBasePath={backHref}
          />
        </div>
      </div>
    </div>
  );
}
