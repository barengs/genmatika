"use client";

import { useParams } from "next/navigation";
import { NewsArticleDetailView } from "@/components/news/NewsArticleDetailView";

export default function PortalNewsDetailPage() {
  const params = useParams<{ slug: string }>();

  return (
    <NewsArticleDetailView
      slug={params.slug}
      backHref="/portal/news"
      backLabel="Kembali ke Portal Berita"
    />
  );
}
