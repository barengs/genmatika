"use client";

import { useMemo, useState } from "react";
import {
  BarChart3,
  ClipboardCheck,
  FileQuestion,
  History,
  LayoutGrid,
  Loader2,
  Play,
  ShieldCheck,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ExamCatalogPanel } from "@/components/exam/ExamCatalogPanel";
import { ExamManagerPanel } from "@/components/exam/ExamManagerPanel";
import { ExamSessionsPanel } from "@/components/exam/ExamSessionsPanel";
import { QuestionBankPanel } from "@/components/exam/QuestionBankPanel";
import {
  canGradeExams,
  canManageQuestionBank,
} from "@/components/exam/examUtils";
import { useAppSelector } from "@/store";

type TabId = "catalog" | "history" | "manager" | "bank" | "sessions";

interface TabDef {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export default function ExamModulePage() {
  const user = useAppSelector((s) => s.auth.user);
  const hydrated = useAppSelector((s) => s.auth.hydrated);
  const isQuestionManager = canManageQuestionBank(user);
  const isGrader = canGradeExams(user);

  const tabs = useMemo<TabDef[]>(() => {
    const items: TabDef[] = [];
    if (isQuestionManager) {
      items.push(
        { id: "manager", label: "Paket Ujian", icon: LayoutGrid },
        { id: "bank", label: "Bank Soal (6 Tipe)", icon: FileQuestion },
      );
    }
    if (isQuestionManager || isGrader) {
      items.push({
        id: "sessions",
        label: isQuestionManager ? "Sesi & Penilaian" : "Sesi & Nilai Esai",
        icon: BarChart3,
      });
    }
    items.push(
      { id: "catalog", label: "Katalog CBT", icon: Play },
      { id: "history", label: "Riwayat Saya", icon: History },
    );
    return items;
  }, [isQuestionManager, isGrader]);

  const [selectedTab, setSelectedTab] = useState<TabId | null>(null);
  const activeTab: TabId = selectedTab && tabs.some((t) => t.id === selectedTab)
    ? selectedTab
    : tabs[0]?.id ?? "catalog";

  return (
    <div>
      <PageHeader
        title="GM-EXAM — Computer Based Test"
        subtitle="Bank soal terpusat 6 tipe, timer server-side WebSocket, auto-save tangguh, Anti-Cheat Engine, dan analitik kompetensi."
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "GM-EXAM (CBT)" }]}
        actions={
          <Badge variant="success" className="gap-1.5 px-3 py-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Server Time Authority
          </Badge>
        }
      />

      {!hydrated ? (
        <div className="space-y-4">
          <Skeleton className="h-11 w-full max-w-xl" />
          <div className="grid gap-5 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="space-y-3 p-5">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-20 w-full" />
              </Card>
            ))}
          </div>
        </div>
      ) : tabs.length === 0 ? (
        <Card className="p-10 text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#1688D4]" />
          <p className="mt-3 text-sm text-[var(--text-muted)]">Menyiapkan modul ujian...</p>
        </Card>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedTab(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-all ${
                    active
                      ? "bg-[#0B2857] text-white shadow-sm"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === "catalog" && (
            <div className="space-y-4">
              {isQuestionManager && (
                <Card>
                  <CardContent className="flex flex-wrap items-center gap-4 p-4 text-xs text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-[#1688D4]" />
                      Anda juga dapat menguji paket CBT sebagai peserta (percobaan tetap dihitung per akun).
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <ClipboardCheck className="h-4 w-4 text-[#159B79]" />
                      Sesi berlangsung otomatis dilanjutkan saat memilih paket yang sama.
                    </span>
                  </CardContent>
                </Card>
              )}
              <ExamCatalogPanel />
            </div>
          )}
          {activeTab === "history" && <ExamSessionsPanel mode="own" title="Riwayat Sesi Ujian Saya" />}
          {activeTab === "manager" && isQuestionManager && <ExamManagerPanel />}
          {activeTab === "bank" && isQuestionManager && <QuestionBankPanel />}
          {activeTab === "sessions" && (isQuestionManager || isGrader) && (
            <ExamSessionsPanel mode="manage" canGrade={isGrader} />
          )}
        </div>
      )}
    </div>
  );
}
