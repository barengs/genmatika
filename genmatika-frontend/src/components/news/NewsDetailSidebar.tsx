"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Eye,
  FolderOpen,
  Info,
  Newspaper,
  Search,
  Tag,
  TrendingUp,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppSelector } from "@/store";
import {
  useGetEventsQuery,
  useGetNewsCategoriesQuery,
  useGetNewsQuery,
  useGetNewsTagsQuery,
} from "@/store/api/baseApi";
import { cn, formatShortDate } from "@/lib/utils";

interface NewsDetailSidebarProps {
  currentSlug: string;
  activeCategorySlug?: string | null;
  listBasePath: string;
}

export function NewsDetailSidebar({
  currentSlug,
  activeCategorySlug,
  listBasePath,
}: NewsDetailSidebarProps) {
  const router = useRouter();
  const { isAuthenticated, hydrated } = useAppSelector((s) => s.auth);
  const [searchQuery, setSearchQuery] = useState("");

  const { data: latestRes, isLoading: latestLoading } = useGetNewsQuery({
    page: 1,
    per_page: 6,
    status: "published",
    sort_by: "published_at",
    sort_dir: "desc",
  });
  const { data: popularRes, isLoading: popularLoading } = useGetNewsQuery({
    page: 1,
    per_page: 5,
    status: "published",
    sort_by: "views_count",
    sort_dir: "desc",
  });
  const { data: categoriesRes, isLoading: categoriesLoading } = useGetNewsCategoriesQuery();
  const { data: tagsRes } = useGetNewsTagsQuery();
  const { data: eventsRes } = useGetEventsQuery();

  const latestArticles = (latestRes?.data ?? [])
    .filter((item) => item.slug !== currentSlug)
    .slice(0, 5);

  const popularSource = popularRes?.data ?? [];
  const popularFiltered = popularSource.filter((item) => item.slug !== currentSlug);
  const popularArticles = (popularFiltered.length >= 4 ? popularFiltered : popularSource).slice(
    0,
    4,
  );

  const categories = categoriesRes?.data ?? [];
  const tags = tagsRes?.data ?? [];
  const events = (eventsRes?.data ?? []).slice(0, 3);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) {
      router.push(`${listBasePath}?search=${encodeURIComponent(q)}`);
    } else {
      router.push(listBasePath);
    }
  };

  const showGuestInfo = listBasePath === "/news" && (!hydrated || !isAuthenticated);

  return (
    <aside className="space-y-5" aria-label="Informasi dan Berita Terkait">
      {/* 1. Cari Berita */}
      <Card>
        <CardContent className="p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Search className="h-4 w-4 text-[#1688D4]" />
            Cari Berita
          </div>
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Kata kunci artikel..."
              className="h-9 text-xs"
            />
            <Button type="submit" variant="electric" size="sm" className="h-9 px-3">
              <Search className="h-3.5 w-3.5" />
              <span className="sr-only">Cari</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 2. Berita Terbaru */}
      <Card>
        <CardContent className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Newspaper className="h-4 w-4 text-[#1688D4]" />
              Berita Terbaru
            </div>
            <Link
              href={listBasePath}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1688D4] hover:underline"
            >
              Semua <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {latestLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="h-14 w-20 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-full" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : latestArticles.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Belum ada berita terbaru lainnya.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {latestArticles.map((item) => (
                <Link
                  key={item.id}
                  href={`${listBasePath}/${item.slug}`}
                  className="group flex gap-3 py-3 first:pt-0 last:pb-0 focus:outline-none"
                >
                  <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded border border-[var(--border-subtle)] bg-slate-100 dark:bg-slate-900">
                    {item.thumbnail_url ? (
                      <img
                        src={item.thumbnail_url}
                        alt={item.title}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <Newspaper className="h-5 w-5 text-[#1688D4]/45" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-xs leading-snug font-semibold text-[var(--text-primary)] transition-colors group-hover:text-[#1688D4]">
                      {item.title}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2.5 text-[11px] text-[var(--text-muted)]">
                      <span>{formatShortDate(item.published_at || item.created_at)}</span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3 w-3" /> {item.views_count}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Kategori Berita */}
      <Card>
        <CardContent className="p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <FolderOpen className="h-4 w-4 text-[#159B79]" />
            Kategori Berita
          </div>

          {categoriesLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          ) : categories.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Belum ada kategori tersedia.</p>
          ) : (
            <div className="space-y-1">
              {categories.map((cat) => {
                const isActive = cat.slug === activeCategorySlug;
                return (
                  <Link
                    key={cat.id}
                    href={`${listBasePath}?category=${encodeURIComponent(cat.slug)}`}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs font-medium transition-colors",
                      isActive
                        ? "border-[#1688D4]/40 bg-[#1688D4]/10 font-semibold text-[#1688D4]"
                        : "border-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:bg-slate-50 hover:text-[var(--text-primary)] dark:hover:bg-slate-800/50",
                    )}
                  >
                    <span className="truncate">{cat.name}</span>
                    <Badge variant={isActive ? "info" : "outline"} className="shrink-0 text-[10px]">
                      {cat.article_count ?? 0}
                    </Badge>
                  </Link>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. Berita Terpopuler */}
      <Card>
        <CardContent className="p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <TrendingUp className="h-4 w-4 text-[#FF9418]" />
            Berita Terpopuler
          </div>

          {popularLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : popularArticles.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Belum ada data berita terpopuler.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {popularArticles.map((item, idx) => (
                <Link
                  key={item.id}
                  href={`${listBasePath}/${item.slug}`}
                  className="group flex items-start gap-3 py-3 first:pt-0 last:pb-0 focus:outline-none"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-slate-50 font-mono text-xs font-bold text-[#0B2857] dark:bg-slate-900 dark:text-[#38BDF8]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-xs leading-snug font-semibold text-[var(--text-primary)] transition-colors group-hover:text-[#1688D4]">
                      {item.title}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span className="truncate">{item.category_name || "Berita"}</span>
                      <span>•</span>
                      <span className="inline-flex shrink-0 items-center gap-1">
                        <Eye className="h-3 w-3" /> {item.views_count}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 5. Topik Populer */}
      {tags.length > 0 && (
        <Card>
          <CardContent className="p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Tag className="h-4 w-4 text-[#7546B8]" />
              Topik Populer
            </div>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <Link
                  key={tag.id}
                  href={`${listBasePath}?tag=${encodeURIComponent(tag.slug)}`}
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[#1688D4]/50 hover:text-[#1688D4]"
                >
                  <span>#{tag.name}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    ({tag.article_count})
                  </span>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 6. Agenda & Event Mendatang */}
      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Calendar className="h-4 w-4 text-[#FF9418]" />
            Agenda & Event
          </div>
          {events.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Belum ada agenda terjadwal.</p>
          ) : (
            events.map((ev) => (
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
                <div className="mt-1.5 font-semibold text-[var(--text-primary)]">{ev.title}</div>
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

      {/* 7. Informasi GENMATIKA */}
      <Card className="border-[#0B2857]/15 bg-slate-50/70 dark:bg-slate-900/40">
        <CardContent className="p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
            <Info className="h-4 w-4 text-[#1688D4]" />
            Informasi GENMATIKA
          </div>

          {showGuestInfo ? (
            <>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                Tingkatkan keterampilan AI & TIK melalui kursus berbasis proyek, ujian CBT
                anti-cheat, dan e-sertifikat QR terverifikasi dalam satu ekosistem terpadu.
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <Button variant="cta" size="sm" className="w-full" asChild>
                  <Link href="/register">
                    Daftar Gratis <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
                <Button variant="outline" size="sm" className="w-full" asChild>
                  <Link href="/">Jelajahi Beranda</Link>
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                Lanjutkan perjalanan belajar Anda melalui modul terstruktur dan evaluasi kompetensi
                langsung di Portal Peserta.
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <Button variant="outline" size="sm" className="w-full justify-start" asChild>
                  <Link href="/portal/learning">
                    <BookOpen className="h-4 w-4 text-[#159B79]" />
                    Kursus Belajar
                  </Link>
                </Button>
                <Button variant="outline" size="sm" className="w-full justify-start" asChild>
                  <Link href="/portal/exam">
                    <ClipboardCheck className="h-4 w-4 text-[#FF9418]" />
                    Ujian CBT
                  </Link>
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </aside>
  );
}
