"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  BarChart3,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  ShieldAlert,
  Target,
  Timer,
} from "lucide-react";
import { DataTable } from "@/components/data-table/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGetExamsQuery } from "@/store/api/baseApi";
import type { ExamListItem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  EXAM_STATUS_LABELS,
  EXAM_TYPE_LABELS,
  examStatusVariant,
  formatDateTimeId,
  formatScore,
} from "./examUtils";

export function ExamManagerPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const basePath = pathname.startsWith("/school/exam") ? "/school/exam" : "/admin/exam";

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data, isLoading, isFetching, refetch, isError, error: queryError } = useGetExamsQuery({
    page,
    per_page: 10,
    search,
    exam_type: typeFilter,
    status: statusFilter,
  });

  const exams = data?.data ?? [];
  const meta = data?.meta;

  const columns = useMemo<ColumnDef<ExamListItem, unknown>[]>(
    () => [
      {
        accessorKey: "title",
        header: "Paket Ujian",
        cell: ({ row }) => {
          const exam = row.original;
          return (
            <div className="min-w-[220px] max-w-md space-y-1">
              <div className="font-semibold text-[var(--text-primary)]">{exam.title}</div>
              <p className="line-clamp-1 text-xs text-[var(--text-muted)]">
                {exam.description || "Tanpa deskripsi."}
              </p>
              {(exam.school_name || exam.course_title) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-[var(--text-muted)]">
                  {exam.school_name && <Badge variant="purple">{exam.school_name}</Badge>}
                  {exam.course_title && (
                    <span className="truncate">Course: {exam.course_title}</span>
                  )}
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "exam_type",
        header: "Jenis & Status",
        cell: ({ row }) => {
          const exam = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="info">{EXAM_TYPE_LABELS[exam.exam_type] ?? exam.exam_type}</Badge>
              <Badge variant={examStatusVariant(exam.status)}>
                {EXAM_STATUS_LABELS[exam.status] ?? exam.status}
              </Badge>
              {exam.strict_anticheat && (
                <Badge variant="danger">
                  <ShieldAlert className="mr-1 h-3 w-3" /> Ketat
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "duration_minutes",
        header: "Durasi & Kelulusan",
        cell: ({ row }) => {
          const exam = row.original;
          return (
            <div className="space-y-1 whitespace-nowrap text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-1.5">
                <Timer className="h-3.5 w-3.5 text-[#1688D4]" />
                <span>{exam.duration_minutes} menit</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Target className="h-3.5 w-3.5 text-[#159B79]" />
                <span>Lulus {formatScore(exam.passing_score)}</span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Maks. {exam.max_attempts}x percobaan
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "questions_count",
        header: "Soal & Poin",
        cell: ({ row }) => {
          const exam = row.original;
          return (
            <div className="space-y-0.5 whitespace-nowrap text-xs">
              <div className="font-medium text-[var(--text-primary)]">
                {exam.questions_count} soal • {formatScore(exam.total_points)} poin
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Acak soal: {exam.is_randomized ? "Ya" : "Tidak"}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "start_time",
        header: "Jadwal & Kebijakan",
        enableSorting: false,
        cell: ({ row }) => {
          const exam = row.original;
          return (
            <div className="min-w-[170px] space-y-0.5 text-[11px] text-[var(--text-muted)]">
              <div className="text-[var(--text-secondary)]">
                {exam.start_time || exam.end_time
                  ? `${exam.start_time ? formatDateTimeId(exam.start_time) : "Sekarang"} — ${
                      exam.end_time ? formatDateTimeId(exam.end_time) : "Selesai"
                    }`
                  : "Kapan saja (selama terbit)"}
              </div>
              <div>
                Anti-cheat:{" "}
                {exam.strict_anticheat
                  ? `Ketat (maks. ${exam.max_cheat_warnings} peringatan)`
                  : "Standar"}
              </div>
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => {
          const exam = row.original;
          return (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <Button variant="ghost" size="sm" asChild>
                <Link href={`${basePath}/${exam.id}`}>
                  <Eye className="h-3.5 w-3.5" /> Detail
                </Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href={`${basePath}/${exam.id}/edit`}>
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </Link>
              </Button>
              <Button variant="subtle" size="sm" asChild>
                <Link href={`${basePath}/${exam.id}?tab=analytics`}>
                  <BarChart3 className="h-3.5 w-3.5" /> Analitik
                </Link>
              </Button>
            </div>
          );
        },
      },
    ],
    [basePath],
  );

  return (
    <div className="space-y-4">
      {isError && (
        <div className="flex items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-red-700 dark:bg-slate-900/50 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
          <span>
            {getApiErrorMessage(
              queryError,
              "Gagal memuat daftar paket ujian. Coba muat ulang beberapa saat lagi.",
            )}
          </span>
        </div>
      )}

      <DataTable
        columns={columns}
        data={exams}
        meta={meta}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        onRowClick={(row) => router.push(`${basePath}/${row.id}`)}
        searchPlaceholder="Cari judul atau deskripsi paket ujian..."
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        filterLabel="Jenis Ujian"
        filterValue={typeFilter}
        onFilterChange={(val) => {
          setTypeFilter(val);
          setPage(1);
        }}
        filterOptions={[
          { label: "Semua Jenis Ujian", value: "all" },
          ...Object.entries(EXAM_TYPE_LABELS).map(([value, label]) => ({
            value,
            label,
          })),
        ]}
        toolbarExtra={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter status paket ujian"
              className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="all">Semua Status</option>
              {Object.entries(EXAM_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Muat Ulang
            </Button>
            <Button variant="cta" size="sm" asChild>
              <Link href={`${basePath}/new`}>
                <Plus className="h-3.5 w-3.5" /> Buat Paket Ujian
              </Link>
            </Button>
          </div>
        }
        page={page}
        onPageChange={setPage}
        exportFilename="genmatika-paket-cbt.csv"
        exportHeaders={[
          "Judul",
          "Jenis",
          "Status",
          "Durasi (menit)",
          "Nilai Lulus",
          "Jumlah Soal",
          "Total Poin",
          "Maks Percobaan",
          "Anti-Cheat Ketat",
        ]}
        exportRowMapper={(exam) => [
          exam.title,
          EXAM_TYPE_LABELS[exam.exam_type] ?? exam.exam_type,
          EXAM_STATUS_LABELS[exam.status] ?? exam.status,
          exam.duration_minutes,
          exam.passing_score,
          exam.questions_count,
          exam.total_points,
          exam.max_attempts,
          exam.strict_anticheat ? "Ya" : "Tidak",
        ]}
        emptyTitle="Belum ada paket ujian"
        emptyDescription="Buat paket CBT pertama dari Bank Soal, atur jadwal, durasi, nilai lulus, dan kebijakan anti-cheat."
      />
    </div>
  );
}
