"use client";

import { useAppSelector } from "@/store";
import { NewsCmsManager } from "@/components/news/NewsCmsManager";
import { NewsPortalReader } from "@/components/news/NewsPortalReader";

export default function NewsPage() {
  const user = useAppSelector((s) => s.auth.user);
  const isEditor =
    user?.roles?.some((r) => ["super_admin", "admin", "content_editor"].includes(r)) ?? false;

  return isEditor ? <NewsCmsManager /> : <NewsPortalReader />;
}
