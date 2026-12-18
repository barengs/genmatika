"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  Eye,
  Heart,
  Loader2,
  MessageSquare,
  Send,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { YouTubeEmbedPlayer } from "@/components/video/YouTubeEmbedPlayer";
import {
  useAddArticleCommentMutation,
  useGetArticleBySlugQuery,
  useToggleArticleInteractionMutation,
} from "@/store/api/baseApi";
import { useAppSelector } from "@/store";
import { formatShortDate } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

export default function PublicArticleDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [commentBody, setCommentBody] = useState("");
  const [actionHint, setActionHint] = useState<string | null>(null);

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
      notify.error(getApiErrorMessage(err, "Gagal memperbarui interaksi artikel. Silakan coba lagi."));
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
    <div className="min-h-screen bg-[#F4F7FA]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/images/logo-genmatika.png"
              alt="Logo GENMATIKA"
              className="h-8 w-8 object-contain"
            />
            <span className="font-[family-name:var(--font-poppins)] text-base font-bold text-[#0B2857]">
              GENMATIKA <span className="text-[#1688D4]">NEWS</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/news">
                <ArrowLeft className="h-4 w-4" /> Portal Berita
              </Link>
            </Button>
            <Button variant="cta" size="sm" asChild>
              <Link href="/dashboard">Dashboard</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {isLoading ? (
          <Card className="space-y-4 p-8">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-48 w-full" />
          </Card>
        ) : isError || !article ? (
          <Card className="p-10 text-center">
            <h1 className="text-xl font-bold text-[#0B2857]">Artikel Tidak Ditemukan</h1>
            <p className="mt-2 text-sm text-slate-500">
              Artikel yang Anda cari mungkin belum dipublikasikan atau telah dihapus.
            </p>
            <Button className="mt-4" asChild>
              <Link href="/news">Kembali ke Berita</Link>
            </Button>
          </Card>
        ) : (
          <article className="space-y-6">
            <Card>
              <CardContent className="p-6 sm:p-8">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">{article.category_name || "Berita AI & TIK"}</Badge>
                  {article.tags.map((tag) => (
                    <Badge key={tag} variant="outline">
                      #{tag}
                    </Badge>
                  ))}
                </div>

                <h1 className="mt-4 text-2xl leading-tight font-extrabold text-[#0B2857] sm:text-3xl">
                  {article.title}
                </h1>

                <p className="mt-3 text-base text-slate-600">{article.excerpt}</p>

                <div className="mt-5 flex flex-wrap items-center gap-5 border-y border-slate-200 py-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#0B2857]">
                    <User className="h-3.5 w-3.5 text-[#1688D4]" />
                    {article.author_name}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatShortDate(article.published_at || article.created_at)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5" />
                    {article.views_count} dibaca
                  </span>
                </div>

                {article.video_embed_url && (
                  <div className="my-6">
                    <YouTubeEmbedPlayer videoIdOrUrl={article.video_embed_url} title={article.title} />
                  </div>
                )}

                <div className="mt-6 space-y-4 text-sm leading-7 whitespace-pre-line text-slate-700 sm:text-[15px]">
                  {article.content}
                </div>

                {/* Interactions */}
                <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
                  <div className="flex items-center gap-2.5">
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
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <MessageSquare className="h-4 w-4" /> {article.comments.length} Komentar
                  </span>
                </div>

                {actionHint && (
                  <div className="mt-3 rounded border border-[var(--border-subtle)] bg-slate-50 px-3.5 py-2 text-xs font-medium text-amber-700">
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
                <h2 className="text-base font-bold text-[#0B2857]">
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
                    className="flex-1 rounded border border-[var(--border-subtle)] bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1688D4]"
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
                    <p className="text-xs text-slate-500">
                      Belum ada komentar. Jadilah yang pertama berdiskusi!
                    </p>
                  ) : (
                    article.comments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded border border-[var(--border-subtle)] bg-slate-50/70 p-4"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#0B2857]">{c.user_name}</span>
                          <span className="text-slate-400">{formatShortDate(c.created_at)}</span>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-700">{c.body}</p>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </article>
        )}
      </main>
    </div>
  );
}
