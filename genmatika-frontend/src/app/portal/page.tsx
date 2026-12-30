"use client";

import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  Briefcase,
  ClipboardCheck,
  Newspaper,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionPlaceholder } from "@/components/ui/page-placeholder";
import { useAppSelector } from "@/store";
import {
  useGetCoursesQuery,
  useGetDailyQuoteQuery,
  useGetNewsQuery,
} from "@/store/api/baseApi";
import { formatShortDate } from "@/lib/utils";

export default function PortalHomePage() {
  const user = useAppSelector((s) => s.auth.user);
  const { data: quoteRes, isLoading: quoteLoading } = useGetDailyQuoteQuery();
  const { data: coursesRes, isLoading: coursesLoading } = useGetCoursesQuery({ per_page: 4 });
  const { data: newsRes, isLoading: newsLoading } = useGetNewsQuery({
    per_page: 4,
    status: "published",
  });

  const quote = quoteRes?.data;
  const courses = coursesRes?.data ?? [];
  const articles = newsRes?.data ?? [];

  return (
    <div className="space-y-6">
      {/* Welcome Banner — Clean & Focused for Learners */}
      <div className="rounded border border-[var(--border-subtle)] bg-[#0B2857] p-6 text-white">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Portal Peserta GENMATIKA
            </div>
            <h1 className="mt-1 text-2xl font-bold">
              Halo, {user?.full_name || "Peserta"}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Lanjutkan perjalanan belajar AI & TIK, ikuti ujian sertifikasi CBT, dan bangun portofolio karier Anda.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="cta" size="sm" asChild>
              <Link href="/portal/learning">
                Lanjut Belajar <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="border-white/25 bg-white/10 text-white hover:bg-white/20"
              asChild
            >
              <Link href="/portal/ai">
                <Bot className="h-3.5 w-3.5" /> Tanya GEN-Bot
              </Link>
            </Button>
          </div>
        </div>
        {quoteLoading ? (
          <div className="mt-4 border-t border-white/15 pt-3">
            <Skeleton className="h-4 w-3/4 bg-white/20" />
          </div>
        ) : quote?.quote ? (
          <div className="mt-4 border-t border-white/15 pt-3 text-xs text-slate-200">
            <span className="font-semibold text-[#FF9418]">Kutipan Hari Ini:</span> “{quote.quote.content}”
            {quote.quote.author_name && (
              <>
                {" "}— <span className="text-slate-300">{quote.quote.author_name}</span>
              </>
            )}
          </div>
        ) : null}
      </div>

      {/* 4 Pintasan Utama Peserta */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { title: "Kursus & Materi", desc: "Ikuti jalur belajar AI & TIK", href: "/portal/learning", icon: BookOpen },
          { title: "Ujian CBT", desc: "Kerjakan evaluasi kompetensi", href: "/portal/exam", icon: ClipboardCheck },
          { title: "E-Sertifikat", desc: "Unduh & verifikasi sertifikat QR", href: "/portal/certificates", icon: Award },
          { title: "Karier & Talenta", desc: "Asesmen minat & peluang kerja", href: "/portal/career", icon: Briefcase },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="velzon-card flex items-start gap-3 p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-slate-50 text-[#0B2857] dark:bg-slate-800 dark:text-sky-300">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--text-primary)]">{item.title}</div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">{item.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Kursus Pilihan */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4 text-[#1688D4]" />
              Kursus Tersedia
            </CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/portal/learning">
                Lihat Semua <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {coursesLoading ? (
              <SectionPlaceholder layout="list" rows={4} label="Memuat daftar kursus..." />
            ) : courses.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                Belum ada kursus yang tersedia.
              </p>
            ) : (
              courses.map((course) => (
                <Link
                  key={course.id}
                  href={`/portal/learning/${course.slug}`}
                  className="flex items-center justify-between gap-3 rounded border border-[var(--border-subtle)] p-3.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {course.title}
                      </span>
                      {course.is_enrolled && <Badge variant="success">Terdaftar</Badge>}
                    </div>
                    <p className="mt-1 line-clamp-1 text-xs text-[var(--text-muted)]">
                      {course.description}
                    </p>
                  </div>
                  <Badge variant="outline" className="shrink-0">
                    {course.level}
                  </Badge>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        {/* Berita Terbaru */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Newspaper className="h-4 w-4 text-[#159B79]" />
              Berita Terbaru
            </CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/portal/news">
                Portal Berita <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {newsLoading ? (
              <SectionPlaceholder layout="list" rows={4} label="Memuat berita terbaru..." />
            ) : articles.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                Belum ada berita terbaru.
              </p>
            ) : (
              articles.map((art) => (
                <Link
                  key={art.id}
                  href={`/portal/news/${art.slug}`}
                  className="block rounded border border-[var(--border-subtle)] p-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                    <span className="font-medium text-[#1688D4]">
                      {art.category_name || "Berita"}
                    </span>
                    <span>{formatShortDate(art.published_at || art.created_at)}</span>
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs font-semibold text-[var(--text-primary)]">
                    {art.title}
                  </div>
                </Link>
              ))
            )}
            <div className="pt-1">
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link href="/portal/inspire">
                  <Sparkles className="h-3.5 w-3.5" />
                  Buka Tantangan & Inspirasi
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
