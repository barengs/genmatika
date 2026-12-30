"use client";

import { useParams } from "next/navigation";
import { NewsArticleEditorPage } from "@/components/news/NewsArticleEditorPage";

export default function AdminEditArticlePage() {
  const params = useParams<{ id: string }>();
  return <NewsArticleEditorPage key={params.id} articleId={params.id} />;
}
