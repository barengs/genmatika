"use client";

import Link from "next/link";
import { ArrowRight, Eye, MessageSquare, Newspaper, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGetNewsQuery } from "@/store/api/baseApi";
import { formatShortDate } from "@/lib/utils";
import { stripHtmlText } from "@/lib/html-content";

export function LatestNewsSection() {
  const { data: newsRes, isLoading, isError, refetch } = useGetNewsQuery({
    page: 1,
    per_page: 6,
    status: "published",
    sort_by: "published_at",
    sort_dir: "desc",
  });

  const articles = newsRes?.data ?? [];

  return (
    <section id="berita" className="bg-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge variant="info" className="mb-3">
              GM-NEWS · Berita & Literasi
            </Badge>
            <h2 className="text-2xl font-bold tracking-tight text-[#0B2857] sm:text-3xl">
              Berita Terbaru GENMATIKA
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
              Ikuti kabar terbaru seputar literasi digital, inovasi AI, agenda bootcamp, dan
              prestasi pelajar Indonesia.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-fit border-slate-300 bg-white text-[#0B2857] hover:bg-slate-50"
            asChild
          >
            <Link href="/news">
              Lihat Semua Berita
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded border border-slate-200 bg-white"
              >
                <div className="aspect-video w-full animate-pulse bg-slate-100" />
                <div className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <div className="h-5 w-20 animate-pulse rounded-sm bg-slate-200" />
                    <div className="h-4 w-16 animate-pulse rounded-sm bg-slate-200" />
                  </div>
                  <div className="h-5 w-full animate-pulse rounded-sm bg-slate-200" />
                  <div className="h-12 w-full animate-pulse rounded-sm bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="mt-10 rounded border border-slate-200 bg-[#F4F7FA] p-8 text-center">
            <p className="text-sm font-semibold text-[#0B2857]">
              Gagal memuat berita terbaru.
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Terjadi kendala saat menghubungi server. Silakan coba muat ulang.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4 border-slate-300 bg-white text-[#0B2857] hover:bg-slate-50"
              onClick={() => refetch()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Muat Ulang
            </Button>
          </div>
        ) : articles.length === 0 ? (
          <div className="mt-10 rounded border border-slate-200 bg-[#F4F7FA] p-8 text-center">
            <Newspaper className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-semibold text-[#0B2857]">
              Belum ada berita yang dipublikasikan saat ini.
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Kunjungi halaman Berita secara berkala untuk informasi terbaru.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((art) => (
              <Link
                key={art.id}
                href={`/news/${art.slug}`}
                className="group flex h-full flex-col overflow-hidden rounded border border-slate-200 bg-white transition-colors hover:border-[#1688D4]/60 hover:bg-slate-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1688D4]"
              >
                <div className="aspect-video w-full overflow-hidden border-b border-slate-200 bg-slate-100">
                  {art.thumbnail_url ? (
                    <img
                      src={art.thumbnail_url}
                      alt={art.title}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-slate-50">
                      <Newspaper className="h-8 w-8 text-[#1688D4]/40" />
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="info">{art.category_name || "Berita"}</Badge>
                      <span className="text-[11px] text-slate-500">
                        {formatShortDate(art.published_at || art.created_at)}
                      </span>
                    </div>
                    <h3 className="mt-3 line-clamp-2 text-base font-bold leading-snug text-[#0B2857] transition-colors group-hover:text-[#1688D4]">
                      {art.title}
                    </h3>
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-600">
                      {stripHtmlText(art.excerpt)}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5" /> {art.views_count}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3.5 w-3.5" /> {art.comments_count}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#1688D4] group-hover:underline">
                      Baca Selengkapnya
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
