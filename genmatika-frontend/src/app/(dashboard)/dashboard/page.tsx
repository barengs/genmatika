"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Award,
  BookOpen,
  Building2,
  ClipboardCheck,
  PlusCircle,
  TrendingUp,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/dashboard/StatCard";
import { ChartCard } from "@/components/dashboard/ChartCard";
import { EnrollmentTrendChart } from "@/components/charts/EnrollmentTrendChart";
import { ParticipantDonutChart } from "@/components/charts/ParticipantDonutChart";
import { ProvinceBarChart } from "@/components/charts/ProvinceBarChart";
import { DataTable } from "@/components/data-table/DataTable";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppDispatch, useAppSelector } from "@/store";
import { setTrendRange, type TrendRange } from "@/store/slices/uiSlice";
import {
  useGetDashboardSummaryQuery,
  useGetRecentActivitiesQuery,
} from "@/store/api/baseApi";
import type { RecentActivityItem } from "@/lib/types";
import { formatShortDate } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

const KPI_STYLE_MAP: Record<
  string,
  { icon: typeof Users; accent: string; bg: string }
> = {
  active_students: {
    icon: Users,
    accent: "#159B79",
    bg: "bg-[#159B79]/12",
  },
  completed_exams: {
    icon: ClipboardCheck,
    accent: "#1688D4",
    bg: "bg-[#1688D4]/12",
  },
  partner_schools: {
    icon: Building2,
    accent: "#FF9418",
    bg: "bg-[#FF9418]/12",
  },
  issued_certificates: {
    icon: Award,
    accent: "#7546B8",
    bg: "bg-[#7546B8]/12",
  },
};

const TREND_RANGES: TrendRange[] = ["ALL", "1M", "6M", "1Y"];

export default function DashboardPage() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const trendRange = useAppSelector((s) => s.ui.trendRange);
  const [activityPage, setActivityPage] = useState(1);

  const {
    data: summaryRes,
    isLoading: summaryLoading,
    isError: summaryError,
    error: summaryErr,
    refetch: refetchSummary,
  } = useGetDashboardSummaryQuery();

  const {
    data: activitiesRes,
    isLoading: activitiesLoading,
    isError: activitiesError,
    error: activitiesErr,
    refetch: refetchActivities,
  } = useGetRecentActivitiesQuery({ page: activityPage, per_page: 5 });

  useEffect(() => {
    if (summaryError) {
      notify.error(
        getApiErrorMessage(summaryErr, "Gagal memuat ringkasan dashboard. Silakan coba muat ulang."),
      );
    }
  }, [summaryError, summaryErr]);

  useEffect(() => {
    if (activitiesError) {
      notify.error(
        getApiErrorMessage(activitiesErr, "Gagal memuat aktivitas terbaru. Silakan coba muat ulang."),
      );
    }
  }, [activitiesError, activitiesErr]);

  const summary = summaryRes?.data;

  const filteredTrends = useMemo(() => {
    const all = summary?.monthly_trends ?? [];
    if (trendRange === "1M") return all.slice(-3);
    if (trendRange === "6M") return all.slice(-6);
    return all;
  }, [summary, trendRange]);

  const activityColumns = useMemo<ColumnDef<RecentActivityItem, unknown>[]>(
    () => [
      {
        accessorKey: "reference_code",
        header: "ID Aktivitas",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-[#1688D4]">
            {row.original.reference_code}
          </span>
        ),
      },
      {
        accessorKey: "user_name",
        header: "Pengguna",
        cell: ({ row }) => (
          <div className="font-medium text-[var(--text-primary)]">{row.original.user_name}</div>
        ),
      },
      {
        accessorKey: "module",
        header: "Modul",
        cell: ({ row }) => <Badge variant="info">{row.original.module}</Badge>,
      },
      {
        accessorKey: "action",
        header: "Aktivitas",
        cell: ({ row }) => (
          <span className="line-clamp-1 max-w-[260px] text-xs text-[var(--text-secondary)]">
            {row.original.action}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const st = row.original.status;
          const variant =
            st === "Lulus" || st === "Terbit" || st === "Selesai"
              ? "success"
              : st === "Aktif"
                ? "info"
                : "default";
          return <Badge variant={variant}>{st}</Badge>;
        },
      },
      {
        accessorKey: "created_at",
        header: "Tanggal",
        cell: ({ row }) => (
          <span className="text-xs text-[var(--text-muted)]">
            {formatShortDate(row.original.created_at)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Selamat datang, ${user?.full_name || "Pengelola GENMATIKA"}!`}
        subtitle="Pantau perkembangan pembelajaran AI & TIK, ujian CBT, dan sekolah mitra secara real-time."
        breadcrumbs={[{ label: "GENMATIKA" }, { label: "Dashboard" }]}
        actions={
          <Button variant="cta" size="sm" asChild>
            <Link href="/schools">
              <PlusCircle className="h-4 w-4" />
              Kelola Sekolah Mitra
            </Link>
          </Button>
        }
      />

      {/* Row 1: 4 KPI Stat Cards (Velzon Pattern) */}
      {summaryLoading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="velzon-card p-5">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="mt-4 h-8 w-20" />
              <Skeleton className="mt-4 h-3 w-24" />
            </div>
          ))}
        </div>
      ) : summaryError ? (
        <div className="velzon-card flex items-center justify-between rounded border border-[var(--border-subtle)] bg-slate-50 p-5 text-sm text-[#DC2626] dark:bg-slate-900/50">
          <span>
            {getApiErrorMessage(
              summaryErr,
              "Gagal memuat ringkasan dashboard. Silakan coba muat ulang.",
            )}
          </span>
          <Button variant="outline" size="sm" onClick={() => refetchSummary()}>
            Muat Ulang
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {(summary?.kpis ?? []).map((kpi) => {
            const style = KPI_STYLE_MAP[kpi.key] || KPI_STYLE_MAP.active_students;
            return (
              <StatCard
                key={kpi.key}
                label={kpi.label}
                value={kpi.value}
                deltaPercent={kpi.delta_percent}
                sparkline={kpi.sparkline}
                linkLabel={kpi.link_label}
                linkHref={kpi.link_href}
                icon={style.icon}
                accentColor={style.accent}
                iconBgClass={style.bg}
              />
            );
          })}
        </div>
      )}

      {/* Row 2: 8 Cols Trend Chart + 4 Cols School Distribution by Province */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <ChartCard
          className="xl:col-span-8"
          title="Tren Enrollment & Kelulusan CBT"
          subtitle="Komposisi pendaftaran course, penyelesaian modul, dan tingkat kelulusan ujian bulanan"
          action={
            <div className="inline-flex rounded border border-[var(--border-subtle)] bg-slate-50 p-0.5 dark:bg-slate-800">
              {TREND_RANGES.map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => dispatch(setTrendRange(range))}
                  className={`rounded-sm px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    trendRange === range
                      ? "bg-[#0B2857] text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          }
        >
          {summaryLoading ? (
            <Skeleton className="h-[320px] w-full" />
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-3 rounded border border-[var(--border-subtle)] bg-slate-50/70 p-3.5 text-center sm:grid-cols-4 dark:bg-slate-900/40">
                <div>
                  <div className="text-base font-bold text-[var(--text-primary)]">1.134</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Total Enrollment</div>
                </div>
                <div>
                  <div className="text-base font-bold text-[var(--text-primary)]">785</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Course Selesai</div>
                </div>
                <div>
                  <div className="text-base font-bold text-[#159B79]">84.8%</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Rata-Rata Kelulusan</div>
                </div>
                <div>
                  <div className="text-base font-bold text-[#1688D4]">91.8%</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Puncak CBT (Des)</div>
                </div>
              </div>
              <EnrollmentTrendChart data={filteredTrends} />
            </>
          )}
        </ChartCard>

        <ChartCard
          className="xl:col-span-4"
          title="Sebaran Sekolah Mitra"
          subtitle="Distribusi sekolah aktif berdasarkan provinsi"
          action={
            <Button variant="subtle" size="sm" asChild>
              <Link href="/schools">Detail</Link>
            </Button>
          }
        >
          {summaryLoading ? (
            <Skeleton className="h-[320px] w-full" />
          ) : (
            <ProvinceBarChart data={summary?.province_distribution ?? []} />
          )}
        </ChartCard>
      </div>

      {/* Row 3: Popular Courses & Top Partner Schools (Velzon Best Selling / Top Sellers Pattern) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Course Paling Populer</CardTitle>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Kelas dengan partisipasi dan tingkat penyelesaian tertinggi
              </p>
            </div>
            <Badge variant="info">GM-LEARN</Badge>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {summaryLoading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (
              (summary?.popular_courses ?? []).map((course) => (
                <div
                  key={course.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-[#1688D4]/10 text-[#1688D4]">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {course.title}
                      </div>
                      <div className="text-xs capitalize text-[var(--text-muted)]">
                        Level: {course.level}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-5 text-right">
                    <div>
                      <div className="text-sm font-semibold text-[var(--text-primary)]">
                        {course.enrolled_count}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">Peserta</div>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#159B79]">
                        {course.completion_rate}%
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">Progres</div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Sekolah Mitra Paling Aktif</CardTitle>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Ringkasan jumlah kelas, siswa terdaftar, dan progres rata-rata
              </p>
            </div>
            <Badge variant="success">Multi-Sekolah</Badge>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {summaryLoading ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (
              (summary?.top_schools ?? []).map((school) => (
                <div
                  key={school.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-[#0B2857]/10 text-[#0B2857] dark:bg-sky-500/15 dark:text-sky-300">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {school.name}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">{school.province}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-5 text-right">
                    <div>
                      <div className="text-sm font-semibold text-[var(--text-primary)]">
                        {school.classes_count} kelas
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {school.students_count} siswa
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-sm bg-[#159B79]/12 px-2 py-1 text-xs font-semibold text-[#159B79]">
                      <TrendingUp className="h-3.5 w-3.5" />
                      {school.completion_rate}%
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 4: 4 Cols Participant Composition Donut + 8 Cols Recent Activities TanStack Table */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <ChartCard
          className="xl:col-span-4"
          title="Komposisi Peserta"
          subtitle="Distribusi siswa sekolah, peserta mandiri, dan alumni"
        >
          {summaryLoading ? (
            <Skeleton className="h-[290px] w-full" />
          ) : (
            <ParticipantDonutChart data={summary?.participant_composition ?? []} />
          )}
        </ChartCard>

        <Card className="xl:col-span-8">
          <CardHeader>
            <div>
              <CardTitle>Aktivitas & Ujian Terbaru</CardTitle>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Log aktivitas pembelajaran, ujian, dan sertifikasi terbaru secara real-time
              </p>
            </div>
            <Badge variant="purple">Audit Real-Time</Badge>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={activityColumns}
              data={activitiesRes?.data ?? []}
              meta={activitiesRes?.meta}
              isLoading={activitiesLoading}
              isError={activitiesError}
              onRetry={() => refetchActivities()}
              page={activityPage}
              onPageChange={setActivityPage}
              exportFilename="genmatika-aktivitas-terbaru.csv"
              exportHeaders={["Kode", "Pengguna", "Modul", "Aktivitas", "Status", "Tanggal"]}
              exportRowMapper={(row) => [
                row.reference_code,
                row.user_name,
                row.module,
                row.action,
                row.status,
                row.created_at,
              ]}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
