"use client";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import {
  BriefcaseBusiness,
  Building2,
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
import { IndustryPartnersPanel } from "@/components/career/IndustryPartnersPanel";
import { JobBoardPanel } from "@/components/career/JobBoardPanel";
import { TalentPanel } from "@/components/career/TalentPanel";
import { useAppSelector } from "@/store";

type Tab = "assessment" | "advisor" | "profile" | "talent" | "jobs" | "partners";

interface TabDef {
  key: Tab;
  label: string;
  icon: typeof ClipboardList;
}

export default function CareerModulePage() {
  const pathname = usePathname();
  const isAdminWorkspace = pathname.startsWith("/admin");
  const isPortalWorkspace = pathname.startsWith("/portal");
  const isSchoolWorkspace = pathname.startsWith("/school");

  const roles = useAppSelector((s) => s.auth.user?.roles ?? []);
  const isSuperAdmin = roles.includes("super_admin");
  const isAdminRole = isSuperAdmin || roles.includes("admin");
  const isAdvisorRole = isAdminRole || roles.includes("career_advisor");
  const isRecruiterRole = roles.includes("recruiter");
  const isAlumniRole = roles.includes("alumni");
  const isStudentRole = roles.includes("student");
  const isPureRecruiter = isRecruiterRole && !isSuperAdmin && !isStudentRole && !isAlumniRole;

  const visibleTabs = useMemo<TabDef[]>(() => {
    if (isAdminWorkspace) {
      const items: TabDef[] = [];
      if (isAdvisorRole) {
        items.push({
          key: "advisor",
          label: "Tinjauan Advisor & Rujukan",
          icon: ShieldCheck,
        });
      }
      if (isAdvisorRole || isRecruiterRole) {
        items.push({
          key: "jobs",
          label: "Manajemen Lowongan",
          icon: BriefcaseBusiness,
        });
      }
      items.push(
        {
          key: "talent",
          label: "Direktori Talenta",
          icon: UserRoundSearch,
        },
        {
          key: "partners",
          label: "Mitra Industri",
          icon: Building2,
        },
      );
      return items;
    }

    if (isPortalWorkspace) {
      if (isPureRecruiter) {
        return [
          { key: "talent", label: "Pencarian Talenta", icon: UserRoundSearch },
          { key: "jobs", label: "Lowongan & Pelamar", icon: BriefcaseBusiness },
        ];
      }
      const items: TabDef[] = [
        { key: "assessment", label: "Asesmen Karier (Privat)", icon: ClipboardList },
        { key: "jobs", label: "Lowongan & Lamaran", icon: BriefcaseBusiness },
      ];
      if (isAlumniRole || isSuperAdmin) {
        items.push({ key: "profile", label: "Profil Alumni Saya", icon: GraduationCap });
      }
      items.push({ key: "talent", label: "Alumni Showcase", icon: Users });
      return items;
    }

    // Fallback untuk rute legacy /career atau /school/career
    const items: TabDef[] = [];
    if (isSuperAdmin || isStudentRole || isAlumniRole || isAdvisorRole) {
      items.push({ key: "assessment", label: "Asesmen Karier (Privat)", icon: ClipboardList });
    }
    if (isAdvisorRole) {
      items.push({ key: "advisor", label: "Tinjauan Advisor", icon: ShieldCheck });
    }
    if (isAlumniRole || isAdminRole) {
      items.push({ key: "profile", label: "Profil Alumni Saya", icon: GraduationCap });
    }
    items.push(
      {
        key: "talent",
        label: isRecruiterRole ? "Pencarian Talenta" : "Alumni Showcase",
        icon: isRecruiterRole ? UserRoundSearch : Users,
      },
      { key: "jobs", label: "Job Board", icon: BriefcaseBusiness },
    );
    return items;
  }, [
    isAdminWorkspace,
    isPortalWorkspace,
    isPureRecruiter,
    isSuperAdmin,
    isAdminRole,
    isAdvisorRole,
    isRecruiterRole,
    isAlumniRole,
    isStudentRole,
  ]);

  const [selectedTab, setSelectedTab] = useState<Tab | null>(null);
  const activeTab: Tab =
    selectedTab && visibleTabs.some((t) => t.key === selectedTab)
      ? selectedTab
      : visibleTabs[0]?.key ?? "jobs";

  const headerMeta = isAdminWorkspace
    ? {
        title: "Manajemen Karier & Mitra (GM-CAREER)",
        subtitle:
          "Tinjau hasil asesmen karier peserta, kelola rujukan profesi, lowongan kerja, pelamar, direktori talenta, dan mitra industri.",
        breadcrumbs: [
          { label: "Backoffice", href: "/admin" },
          { label: "Karier & Mitra" },
        ],
        badge: (
          <Badge variant="success" className="gap-1.5 px-3 py-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Mode Pengelola
          </Badge>
        ),
      }
    : isPortalWorkspace && isPureRecruiter
      ? {
          title: "Portal Rekruter & Talenta (GM-CAREER)",
          subtitle:
            "Temukan talenta alumni terverifikasi, kelola lowongan perusahaan, dan pantau lamaran kandidat.",
          breadcrumbs: [
            { label: "Portal Peserta", href: "/portal" },
            { label: "Rekruter & Talenta" },
          ],
          badge: (
            <Badge variant="purple" className="gap-1.5 px-3 py-1.5">
              <UserRoundSearch className="h-3.5 w-3.5" /> Portal Rekruter
            </Badge>
          ),
        }
      : isPortalWorkspace
        ? {
            title: "Karier & Pengembangan Diri (GM-CAREER)",
            subtitle:
              "Ikuti asesmen minat & potensi privat, jelajahi peluang magang/kerja, dan bangun portofolio karier Anda.",
            breadcrumbs: [
              { label: "Portal Peserta", href: "/portal" },
              { label: "Karier" },
            ],
            badge: (
              <Badge variant="info" className="gap-1.5 px-3 py-1.5">
                <GraduationCap className="h-3.5 w-3.5" /> Portal Peserta
              </Badge>
            ),
          }
        : isSchoolWorkspace
          ? {
              title: "Karier & Alumni Sekolah (GM-CAREER)",
              subtitle:
                "Asesmen minat & potensi privat untuk siswa, Alumni Showcase opt-in, dan informasi lowongan.",
              breadcrumbs: [
                { label: "Workspace Sekolah", href: "/school" },
                { label: "Karier" },
              ],
              badge: <Badge variant="orange">Sekolah</Badge>,
            }
          : {
              title: "GM-CAREER — Dual-Track Talent Journey",
              subtitle:
                "Asesmen minat & potensi privat untuk siswa, Alumni Showcase opt-in, pencarian talenta recruiter, dan Job Board.",
              breadcrumbs: [{ label: "GENMATIKA", href: "/dashboard" }, { label: "GM-CAREER" }],
              badge: <Badge variant="orange">Fase 3</Badge>,
            };

  return (
    <div className="space-y-6">
      <PageHeader
        title={headerMeta.title}
        subtitle={headerMeta.subtitle}
        breadcrumbs={headerMeta.breadcrumbs}
        actions={headerMeta.badge}
      />

      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {visibleTabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setSelectedTab(item.key)}
            className={`inline-flex cursor-pointer items-center gap-2 rounded px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === item.key
                ? "bg-[#0B2857] text-white"
                : "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800/60"
            }`}
          >
            <item.icon className="h-4 w-4" /> {item.label}
          </button>
        ))}
      </div>

      {activeTab === "assessment" && (
        <CareerAssessmentPanel
          canTakeAssessment={isPortalWorkspace ? !isPureRecruiter : isSuperAdmin || isStudentRole || isAlumniRole}
        />
      )}
      {activeTab === "advisor" && <CareerAdvisorPanel />}
      {activeTab === "profile" && (
        <AlumniProfilePanel
          isAlumni={isPortalWorkspace ? isAlumniRole || isSuperAdmin : isAlumniRole}
          canBePublic={isPortalWorkspace ? isAlumniRole || isSuperAdmin : isAlumniRole || isAdminRole}
        />
      )}
      {activeTab === "talent" && (
        <TalentPanel
          isRecruiter={
            isAdminWorkspace
              ? isAdminRole || isRecruiterRole
              : isPortalWorkspace
                ? isPureRecruiter
                : isRecruiterRole || isAdminRole
          }
        />
      )}
      {activeTab === "jobs" &&
        (isAdminWorkspace ? (
          <JobBoardPanel
            key="admin-jobs"
            isRecruiter={isAdminRole || isRecruiterRole}
            isAdminManage={isAdminRole}
            canApply={false}
          />
        ) : isPortalWorkspace && isPureRecruiter ? (
          <JobBoardPanel key="recruiter-jobs" isRecruiter={true} canApply={false} />
        ) : isPortalWorkspace ? (
          <JobBoardPanel key="portal-jobs" isRecruiter={false} canApply={true} />
        ) : (
          <JobBoardPanel
            key="legacy-jobs"
            isRecruiter={isRecruiterRole}
            canApply={isSuperAdmin || isStudentRole || isAlumniRole}
          />
        ))}
      {activeTab === "partners" && isAdminWorkspace && <IndustryPartnersPanel />}
    </div>
  );
}
