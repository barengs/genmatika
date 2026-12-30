"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PublicHeader } from "@/components/landing/PublicHeader";
import { PublicFooter } from "@/components/landing/PublicFooter";
import { NewsPortalReader } from "@/components/news/NewsPortalReader";

export default function PublicNewsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-page)]">
      <PublicHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <nav
          aria-label="Breadcrumb"
          className="mb-5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]"
        >
          <Link href="/" className="hover:text-[#1688D4] hover:underline">
            Beranda
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="font-medium text-[var(--text-primary)]">Berita</span>
        </nav>
        <NewsPortalReader />
      </main>
      <PublicFooter />
    </div>
  );
}
