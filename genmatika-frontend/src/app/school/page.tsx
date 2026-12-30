"use client";

import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  ClipboardCheck,
  Copy,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { pickActiveSchool } from "@/components/schools/SchoolClassesAndStudentsView";
import { useAppSelector } from "@/store";
import {
  useGetSchoolClassesQuery,
  useGetSchoolsQuery,
  useGetSchoolStudentsQuery,
} from "@/store/api/baseApi";
import { notify } from "@/lib/notify";

export default function SchoolDashboardPage() {
  const user = useAppSelector((s) => s.auth.user);
  const activeSchoolId = useAppSelector((s) => s.ui.activeSchoolId);
  const { data: schoolsRes, isLoading: loadingSchools } = useGetSchoolsQuery({ per_page: 50 });
  const school = pickActiveSchool(schoolsRes?.data ?? [], activeSchoolId);

  const { data: classesRes, isLoading: loadingClasses } = useGetSchoolClassesQuery(
    school?.id ?? "",
    { skip: !school?.id },
  );
  const { data: studentsRes } = useGetSchoolStudentsQuery(school?.id ?? "", {
    skip: !school?.id,
  });

  const classes = classesRes?.data ?? [];
  const students = studentsRes?.data ?? [];

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      notify.success(`Kode gabung kelas ${code} disalin.`);
    } catch {
      notify.error("Gagal menyalin kode kelas.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={school ? `Dashboard ${school.name}` : "Dashboard Workspace Sekolah"}
        subtitle={`Selamat datang, ${user?.full_name || "Admin Sekolah"}. Kelola kelas, siswa, pembelajaran, dan ujian CBT di lingkup sekolah Anda.`}
        breadcrumbs={[
          { label: "Workspace Sekolah" },
          { label: "Dashboard" },
        ]}
        actions={
          school && (
            <Button variant="cta" size="sm" asChild>
              <Link href="/school/schools">
                Kelola Kelas & Impor CSV
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )
        }
      />

      {/* Ringkasan KPI Sekolah */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Sekolah Aktif
          </div>
          {loadingSchools ? (
            <Skeleton className="mt-2 h-6 w-40" />
          ) : (
            <>
              <div className="mt-1.5 truncate text-base font-bold text-[var(--text-primary)]">
                {school?.name || "Belum Terafiliasi"}
              </div>
              <div className="mt-1 text-xs text-[var(--text-muted)]">
                {school ? `NPSN ${school.npsn} · ${school.city}` : "Hubungi pengelola pusat"}
              </div>
            </>
          )}
        </Card>

        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Total Kelas Aktif
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
            {classes.length}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            Tersedia kode gabung mandiri
          </div>
        </Card>

        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Anggota & Siswa
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
            {students.length}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            Terisolasi pada lingkup sekolah ini
          </div>
        </Card>

        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Status Kemitraan
          </div>
          <div className="mt-2">
            <Badge variant={school?.status === "active" ? "success" : "warning"}>
              {school?.status === "active" ? "Sekolah Mitra Aktif" : school?.status || "Aktif"}
            </Badge>
          </div>
          <div className="mt-1.5 text-xs text-[var(--text-muted)]">
            Akses RBAC & UU PDP aktif
          </div>
        </Card>
      </div>

      {/* Aksi Cepat Operasional */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: "Kelas & Impor Siswa",
            desc: "Buat kelas baru, bagikan kode gabung, atau impor siswa CSV",
            href: "/school/schools",
            icon: Building2,
          },
          {
            title: "Daftar Anggota Sekolah",
            desc: "Lihat daftar siswa, mentor, dan status akun sekolah Anda",
            href: "/school/users",
            icon: Users,
          },
          {
            title: "Pembelajaran & Tugas",
            desc: "Pantau kursus siswa dan beri nilai rubrik tugas proyek",
            href: "/school/learning",
            icon: BookOpen,
          },
          {
            title: "CBT & Penilaian Esai",
            desc: "Pantau sesi ujian CBT siswa dan tinjau jawaban esai",
            href: "/school/exam",
            icon: ClipboardCheck,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.title}
              href={item.href}
              className="velzon-card flex flex-col justify-between p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-8 w-8 items-center justify-center rounded border border-[var(--border-subtle)] bg-slate-50 text-[#159B79] dark:bg-slate-800">
                  <Icon className="h-4 w-4" />
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </div>
              <div className="mt-3 text-sm font-bold text-[var(--text-primary)]">{item.title}</div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{item.desc}</p>
            </Link>
          );
        })}
      </div>

      {/* Daftar Kelas & Kode Gabung Cepat */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daftar Kelas & Kode Gabung Cepat</CardTitle>
          <Button variant="outline" size="sm" asChild>
            <Link href="/school/certificates">
              <Award className="h-3.5 w-3.5" />
              Sertifikat Siswa
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {loadingClasses ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : classes.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--text-muted)]">
              Belum ada kelas terdaftar untuk sekolah ini.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {classes.map((cls) => (
                <div
                  key={cls.id}
                  className="flex items-center justify-between gap-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {cls.name}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {cls.grade_level} · {cls.academic_year} · {cls.students_count} siswa
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyCode(cls.join_code)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[var(--border-subtle)] bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-[var(--text-primary)] hover:bg-slate-100 dark:bg-slate-800"
                    title="Salin kode gabung kelas"
                  >
                    {cls.join_code}
                    <Copy className="h-3 w-3 text-[var(--text-muted)]" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
