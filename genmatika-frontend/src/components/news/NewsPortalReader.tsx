"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Eye,
  Heart,
  MessageSquare,
  Search,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useGetEventsQuery,
  useGetNewsCategoriesQuery,
  useGetNewsQuery,
} from "@/store/api/baseApi";
import { formatShortDate } from "@/lib/utils";

export function NewsPortalReader() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);

  const { data: categoriesRes } = useGetNewsCategoriesQuery();
  const { data: newsRes, isLoading } = useGetNewsQuery({
    page,
    per_page: 9,
    search,
    category,
    status: "published",
    sort_by: "published_at",
    sort_dir: "desc",
  });
  const { data: eventsRes } = useGetEventsQuery();

  const categories = categoriesRes?.data ?? [];
  const articles = newsRes?.data ?? [];
  const events = eventsRes?.data ?? [];
  const totalPages = newsRes?.meta?.total_pages ?? 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Portal Berita & Agenda AI/TIK
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Artikel terkurasi, wawasan teknologi, dan informasi agenda pengembangan diri GENMATIKA.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari artikel berita..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Filter Kategori */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setCategory("all");
            setPage(1);
          }}
          className={`cursor-pointer rounded border px-3 py-1.5 text-xs font-semibold transition-colors ${
            category === "all"
              ? "border-[#0B2857] bg-[#0B2857] text-white"
              : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          Semua Topik
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              setCategory(cat.slug);
              setPage(1);
            }}
            className={`cursor-pointer rounded border px-3 py-1.5 text-xs font-semibold transition-colors ${
              category === cat.slug
                ? "border-[#0B2857] bg-[#0B2857] text-white"
                : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Editorial Article Grid */}
        <div className="space-y-4 lg:col-span-8">
          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} className="p-5">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="mt-3 h-6 w-full" />
                  <Skeleton className="mt-2 h-14 w-full" />
                </Card>
              ))}
            </div>
          ) : articles.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Belum ada artikel pada kategori ini.
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Coba ubah kata kunci pencarian atau pilih topik lain.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {articles.map((art) => (
                <Card key={art.id} className="flex flex-col justify-between">
                  <CardContent className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="info">{art.category_name || "Berita"}</Badge>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {formatShortDate(art.published_at || art.created_at)}
                        </span>
                      </div>
                      <Link
                        href={`/news/${art.slug}`}
                        className="mt-2.5 block text-base font-bold leading-snug text-[var(--text-primary)] hover:text-[#1688D4]"
                      >
                        {art.title}
                      </Link>
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {art.excerpt}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5" /> {art.views_count}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Heart className="h-3.5 w-3.5" /> {art.likes_count}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3.5 w-3.5" /> {art.comments_count}
                        </span>
                      </div>
                      <Link
                        href={`/news/${art.slug}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#1688D4] hover:underline"
                      >
                        Baca <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Sebelumnya
              </Button>
              <span className="text-xs text-[var(--text-muted)]">
                Hal {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Berikutnya
              </Button>
            </div>
          )}
        </div>

        {/* Sidebar Agenda */}
        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <Calendar className="h-4 w-4 text-[#FF9418]" />
                Agenda & Bootcamp Mendatang
              </div>
              {events.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Belum ada agenda terjadwal.</p>
              ) : (
                events.slice(0, 5).map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs dark:bg-slate-900/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline">{ev.event_type}</Badge>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {formatShortDate(ev.start_at)}
                      </span>
                    </div>
                    <div className="mt-1.5 font-semibold text-[var(--text-primary)]">
                      {ev.title}
                    </div>
                    {ev.description && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                        {ev.description}
                      </p>
                    )}
                    {ev.registration_url && (
                      <a
                        href={ev.registration_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1688D4] hover:underline"
                      >
                        Daftar Kegiatan <ArrowRight className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
