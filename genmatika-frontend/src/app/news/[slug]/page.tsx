"use client";

import { useParams } from "next/navigation";
import { PublicHeader } from "@/components/landing/PublicHeader";
import { PublicFooter } from "@/components/landing/PublicFooter";
import { NewsArticleDetailView } from "@/components/news/NewsArticleDetailView";

export default function PublicArticleDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-page)]">
      <PublicHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <NewsArticleDetailView
          slug={slug}
          backHref="/news"
          backLabel="Kembali ke Daftar Berita"
          showBackBar
        />
      </main>
      <PublicFooter />
    </div>
  );
}
