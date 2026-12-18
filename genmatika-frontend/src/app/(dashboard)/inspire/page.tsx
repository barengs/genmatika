"use client";

import { useState } from "react";
import { Award, ShieldCheck, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { InspireEditor } from "@/components/inspire/InspireEditor";
import { InspireFeed } from "@/components/inspire/InspireFeed";
import { InspireGrowth } from "@/components/inspire/InspireGrowth";
import { useAppSelector } from "@/store";

type Tab = "feed" | "growth" | "editor";

export default function InspireModulePage() {
  const roles = useAppSelector((s) => s.auth.user?.roles ?? []);
  const isEditor =
    roles.includes("super_admin") ||
    roles.some((r) => ["admin", "content_editor"].includes(r));

  const [tab, setTab] = useState<Tab>("feed");

  return (
    <div className="space-y-6">
      <PageHeader
        title="GM-INSPIRE — Inspiration & Gamification Hub"
        subtitle="Kutipan harian siap bagikan, kisah sukses video YouTube, tantangan mingguan, jurnal refleksi, dan gamifikasi sehat."
        breadcrumbs={[{ label: "GENMATIKA", href: "/dashboard" }, { label: "GM-INSPIRE" }]}
        actions={<Badge variant="orange">Fase 3</Badge>}
      />

      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        <button
          type="button"
          onClick={() => setTab("feed")}
          className={`inline-flex items-center gap-2 rounded px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === "feed" ? "bg-[#0B2857] text-white" : "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-50 dark:hover:bg-slate-800"
          }`}
        >
          <Sparkles className="h-4 w-4" /> Inspirasi Hari Ini
        </button>
        <button
          type="button"
          onClick={() => setTab("growth")}
          className={`inline-flex items-center gap-2 rounded px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === "growth" ? "bg-[#0B2857] text-white" : "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-50 dark:hover:bg-slate-800"
          }`}
        >
          <Award className="h-4 w-4" /> Tantangan, Refleksi & Poin
        </button>
        {isEditor && (
          <button
            type="button"
            onClick={() => setTab("editor")}
            className={`ml-auto inline-flex items-center gap-2 rounded px-4 py-2 text-xs font-semibold cursor-pointer ${
              tab === "editor" ? "bg-[#0B2857] text-white" : "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            <ShieldCheck className="h-4 w-4" /> Moderasi & Konten
          </button>
        )}
      </div>

      {tab === "feed" && <InspireFeed />}
      {tab === "growth" && <InspireGrowth />}
      {tab === "editor" && isEditor && <InspireEditor />}
    </div>
  );
}
