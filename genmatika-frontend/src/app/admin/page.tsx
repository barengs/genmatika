"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, ClipboardCheck, Newspaper, ShieldCheck } from "lucide-react";
import DashboardPage from "@/app/(dashboard)/dashboard/page";

const QUICK_CMS_LINKS = [
  {
    title: "CMS Berita & Kategori",
    desc: "Kelola artikel, slug, status tayang, kategori, dan moderasi komentar",
    href: "/admin/news",
    icon: Newspaper,
  },
  {
    title: "Studio Kurikulum",
    desc: "Kelola katalog kursus, modul, materi video, tugas, dan rubrik",
    href: "/admin/learning",
    icon: BookOpen,
  },
  {
    title: "Manajemen CBT",
    desc: "Bank soal 6 tipe, paket ujian, jadwal, dan analitik kelulusan",
    href: "/admin/exam",
    icon: ClipboardCheck,
  },
  {
    title: "Matrix Role & Menu",
    desc: "Atur menu database dan izin CRUD lintas 3 workspace RBAC",
    href: "/admin/rbac",
    icon: ShieldCheck,
  },
];

export default function AdminHomePage() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {QUICK_CMS_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="velzon-card flex flex-col justify-between p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded border border-[var(--border-subtle)] bg-slate-50 text-[#0B2857] dark:bg-slate-800 dark:text-sky-300">
                    <Icon className="h-4 w-4" />
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                </div>
                <div className="mt-3 text-sm font-bold text-[var(--text-primary)]">{item.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{item.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>

      <DashboardPage />
    </div>
  );
}
