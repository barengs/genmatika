"use client";

import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  Loader2,
  PlayCircle,
  Quote,
  Share2,
  Sparkles,
  Youtube,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionPlaceholder } from "@/components/ui/page-placeholder";
import {
  useCreateReportMutation,
  useGetDailyQuoteQuery,
  useGetQuotesQuery,
  useGetStoriesQuery,
} from "@/store/api/baseApi";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import type { Motivation } from "@/lib/types";
import { formatShortDate } from "@/lib/utils";

export function InspireFeed() {
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<Motivation | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: dailyRes, isLoading: dailyLoading } = useGetDailyQuoteQuery();
  const { data: quotesRes, isLoading: quotesLoading } = useGetQuotesQuery({ page: 1, per_page: 24 });
  const { data: storiesRes, isLoading: storiesLoading } = useGetStoriesQuery({ page: 1, per_page: 24 });
  const [createReport, { isLoading: reporting }] = useCreateReportMutation();

  const quotes = quotesRes?.data ?? [];
  const stories = storiesRes?.data ?? [];
  const activeQuote = quotes[quoteIndex % Math.max(quotes.length, 1)];

  const handleShare = async () => {
    if (!dailyRes?.data) {
      notify.warning("Kutipan harian belum tersedia untuk dibagikan.");
      return;
    }
    const text = dailyRes.data.share_text;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Kutipan Harian GENMATIKA", text, url: dailyRes.data.share_url });
        notify.success("Kutipan harian berhasil dibagikan.");
      } else {
        await navigator.clipboard.writeText(`${text} ${dailyRes.data.share_url}`);
        const msg = "Teks kartu berhasil disalin ke clipboard.";
        setNotice(msg);
        notify.success(msg);
      }
    } catch {
      const msg = "Bagikan dibatalkan atau tidak didukung browser.";
      setNotice(msg);
      notify.warning(msg);
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    if (!reason.trim()) {
      notify.warning("Mohon jelaskan alasan laporan sebelum mengirim.");
      return;
    }
    setError(null);
    try {
      await createReport({
        target_type: "motivation",
        target_id: reportTarget.id,
        reason: reason.trim(),
      }).unwrap();
      const msg = "Laporan terkirim. Moderator akan meninjaunya.";
      setNotice(msg);
      notify.success(msg);
      setReportTarget(null);
      setReason("");
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal mengirim laporan. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  return (
    <div className="space-y-5">
      {(notice || error) && (
        <div
          className={`rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm dark:bg-slate-900/50 ${
            error ? "text-[#DC2626]" : "text-[#118265]"
          }`}
        >
          {error || notice}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Card className="h-full border-[var(--border-subtle)] bg-[#0B2857] text-white">
            <CardContent className="flex h-full flex-col justify-between gap-5 p-6">
              <div>
                <div className="flex items-center justify-between">
                  <Badge variant="orange" className="uppercase tracking-wide">Kutipan Harian</Badge>
                  <Quote className="h-8 w-8 text-white/30" />
                </div>
                {dailyLoading ? (
                  <div className="mt-6 space-y-2.5" role="status" aria-live="polite">
                    <Skeleton className="h-6 w-full bg-white/20" />
                    <Skeleton className="h-6 w-5/6 bg-white/20" />
                    <Skeleton className="h-4 w-36 bg-white/15" />
                  </div>
                ) : (
                  <>
                    <blockquote className="mt-6 text-xl font-semibold leading-snug">
                      “{dailyRes?.data?.quote.content}”
                    </blockquote>
                    <p className="mt-3 text-sm text-white/70">— {dailyRes?.data?.quote.author_name || "Tim GENMATIKA"}</p>
                  </>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-white/20 pt-4">
                <span className="text-xs text-white/60">#{dailyRes?.data?.date}</span>
                <Button variant="cta" size="sm" onClick={handleShare} disabled={!dailyRes?.data}>
                  <Share2 className="h-4 w-4" /> Bagikan Kartu
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#1688D4]" />
                Carousel Kutipan Motivasi
              </CardTitle>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" onClick={() => setQuoteIndex((i) => Math.max(0, i - 1))} aria-label="Sebelumnya">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2 text-xs text-[var(--text-muted)]">
                  {(quoteIndex % Math.max(quotes.length, 1)) + 1}/{quotes.length}
                </span>
                <Button variant="outline" size="icon" onClick={() => setQuoteIndex((i) => i + 1)} aria-label="Berikutnya">
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {quotesLoading ? (
                <SectionPlaceholder layout="list" rows={2} label="Memuat kutipan motivasi..." />
              ) : activeQuote ? (
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
                  <Badge variant="info">{activeQuote.theme_category}</Badge>
                  <p className="mt-3 text-base font-medium leading-relaxed text-[var(--text-primary)]">
                    “{activeQuote.content}”
                  </p>
                  <p className="mt-2 text-xs text-[var(--text-muted)]">— {activeQuote.author_name}</p>
                </div>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">Belum ada kutipan motivasi.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Youtube className="h-4 w-4 text-[#DC2626]" />
            Kisah Sukses — Video Inspirasi
          </CardTitle>
          <Badge variant="outline">{stories.length} kisah</Badge>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {storiesLoading ? (
            <div className="md:col-span-2 xl:col-span-3">
              <SectionPlaceholder layout="cards" rows={3} label="Memuat kisah sukses..." />
            </div>
          ) : (
            stories.map((story) => (
            <div key={story.id} className="flex flex-col rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">{story.title}</h3>
                <Badge variant="purple">{story.theme_category}</Badge>
              </div>
              <p className="mt-2 line-clamp-4 flex-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {story.content}
              </p>
              <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                {story.author_name} · {formatShortDate(story.published_at || story.created_at)}
              </p>
              <div className="mt-3 flex items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                {story.youtube_video_id ? (
                  <Button variant="subtle" size="sm" onClick={() => setPlayingId(playingId === story.id ? null : story.id)}>
                    <PlayCircle className="h-4 w-4" />
                    {playingId === story.id ? "Tutup Video" : "Tonton Video"}
                  </Button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <Heart className="h-3 w-3 text-[#DC2626]" /> Tanpa video
                  </span>
                )}
                <Button variant="ghost" size="sm" onClick={() => setReportTarget(story)} className="ml-auto">
                  <Flag className="h-3.5 w-3.5" /> Laporkan
                </Button>
              </div>
              {playingId === story.id && story.youtube_video_id && (
                <div className="mt-3 aspect-video overflow-hidden rounded">
                  <iframe
                    className="h-full w-full"
                    src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(story.youtube_video_id ?? "")}`}
                    title={story.title ?? "Video Kisah Sukses"}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}
            </div>
          )))}
        </CardContent>
      </Card>

      {reportTarget && (
        <Card className="border-[var(--border-subtle)]">
          <CardHeader>
            <CardTitle>Laporkan Konten — {reportTarget.title || "Kutipan"}</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setReportTarget(null)}>Tutup</Button>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleReport} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Alasan Laporan</label>
                <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Jelaskan masalah konten..." required />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setReportTarget(null)}>Batal</Button>
                <Button type="submit" variant="destructive" size="sm" disabled={reporting}>
                  {reporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flag className="h-4 w-4" />}
                  Kirim Laporan
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
