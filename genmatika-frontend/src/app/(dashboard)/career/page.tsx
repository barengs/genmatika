"use client";

import { useState } from "react";
import {
  BriefcaseBusiness,
  ClipboardList,
  GraduationCap,
  ShieldCheck,
  UserRoundSearch,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { AlumniProfilePanel } from "@/components/career/AlumniProfilePanel";
import { CareerAdvisorPanel } from "@/components/career/CareerAdvisorPanel";
import { CareerAssessmentPanel } from "@/components/career/CareerAssessmentPanel";
import { JobBoardPanel } from "@/components/career/JobBoardPanel";
import { TalentPanel } from "@/components/career/TalentPanel";
import { useAppSelector } from "@/store";

type Tab = "assessment" | "advisor" | "profile" | "talent" | "jobs";

export default function CareerModulePage() {
  const roles = useAppSelector((s) => s.auth.user?.roles ?? []);
  const has = (...wanted: string[]) =>
    roles.includes("super_admin") || wanted.some((r) => roles.includes(r));

  const isSuperAdmin = roles.includes("super_admin");
  const isAdvisor = has("career_advisor", "admin");
  const isRecruiter = has("recruiter");
  const isAlumni = has("alumni");
  const canBePublic = isAlumni || isSuperAdmin || has("admin");
  const canTakeAssessment = isSuperAdmin || has("student", "alumni");
  const canApply = isSuperAdmin || has("student", "alumni");

  const [tab, setTab] = useState<Tab>(isAdvisor && !canTakeAssessment ? "advisor" : "assessment");

  const tabs: { key: Tab; label: string; icon: typeof ClipboardList; show: boolean }[] = [
    { key: "assessment", label: "Asesmen Karier (Privat)", icon: ClipboardList, show: canTakeAssessment || isAdvisor },
    { key: "advisor", label: "Tinjauan Advisor", icon: ShieldCheck, show: isAdvisor },
    { key: "profile", label: "Profil Alumni Saya", icon: GraduationCap, show: canBePublic },
    { key: "talent", label: isRecruiter ? "Pencarian Talenta" : "Alumni Showcase", icon: isRecruiter ? UserRoundSearch : Users, show: true },
    { key: "jobs", label: "Job Board", icon: BriefcaseBusiness, show: true },
  ];
  const visibleTabs = tabs.filter((t) => t.show);

  return (
    <div className="space-y-6">
      <PageHeader
        title="GM-CAREER — Dual-Track Talent Journey"
        subtitle="Asesmen minat & potensi privat untuk siswa, Alumni Showcase opt-in, pencarian talenta recruiter, dan Job Board."
        breadcrumbs={[{ label: "GENMATIKA", href: "/dashboard" }, { label: "GM-CAREER" }]}
        actions={<Badge variant="orange">Fase 3</Badge>}
      />

      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {visibleTabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex items-center gap-2 rounded px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
              tab === item.key
                ? "bg-[#0B2857] text-white"
                : "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800/60"
            }`}
          >
            <item.icon className="h-4 w-4" /> {item.label}
          </button>
        ))}
      </div>

      {tab === "assessment" && <CareerAssessmentPanel canTakeAssessment={canTakeAssessment} />}
      {tab === "advisor" && <CareerAdvisorPanel />}
      {tab === "profile" && <AlumniProfilePanel isAlumni={isAlumni} canBePublic={canBePublic} />}
      {tab === "talent" && <TalentPanel isRecruiter={isRecruiter} />}
      {tab === "jobs" && <JobBoardPanel isRecruiter={isRecruiter} canApply={canApply} />}
    </div>
  );
}
