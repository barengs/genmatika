"use client";

import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable } from "@/components/data-table/DataTable";
import { Badge } from "@/components/ui/badge";
import { useGetUsersQuery } from "@/store/api/baseApi";
import type { UserListItem } from "@/lib/types";
import { formatShortDate, getInitials } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

export default function UsersPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const { data, isLoading, isError, error, refetch } = useGetUsersQuery({
    page,
    per_page: 10,
    search,
    role,
    sort_by: sortBy,
    sort_dir: sortDir,
  });

  useEffect(() => {
    if (isError) {
      notify.error(
        getApiErrorMessage(error, "Gagal memuat daftar pengguna. Silakan coba muat ulang."),
      );
    }
  }, [isError, error]);

  const columns = useMemo<ColumnDef<UserListItem, unknown>[]>(
    () => [
      {
        accessorKey: "full_name",
        header: "Pengguna",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1688D4]/15 text-xs font-bold text-[#0B2857] dark:text-sky-300">
              {getInitials(row.original.full_name)}
            </div>
            <div>
              <div className="font-semibold text-[var(--text-primary)]">
                {row.original.full_name}
              </div>
              <div className="text-xs text-[var(--text-muted)]">{row.original.email}</div>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "roles",
        header: "Peran (RBAC)",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.roles.map((r) => (
              <Badge
                key={r}
                variant={
                  r === "super_admin"
                    ? "purple"
                    : r === "school_admin"
                      ? "orange"
                      : r === "mentor"
                        ? "info"
                        : "default"
                }
              >
                {r}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        accessorKey: "school_name",
        header: "Afiliasi Sekolah",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-xs text-[var(--text-secondary)]">
            {row.original.school_name || "Peserta Umum / Global"}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.status === "active" ? "success" : "danger"}>
            {row.original.status === "active" ? "Aktif" : row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: "created_at",
        header: "Terdaftar",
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
        title="Pengguna & Multi-Role RBAC"
        subtitle="Kelola 11 peran sistem dengan cakupan izin granular dan kepatuhan UU PDP."
        breadcrumbs={[
          { label: "GENMATIKA", href: "/dashboard" },
          { label: "Pengguna & RBAC" },
        ]}
      />

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        meta={data?.meta}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchPlaceholder="Cari nama atau email pengguna..."
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        filterLabel="Role"
        filterValue={role}
        onFilterChange={(val) => {
          setRole(val);
          setPage(1);
        }}
        filterOptions={[
          { label: "Semua Peran", value: "all" },
          { label: "Super Admin", value: "super_admin" },
          { label: "School Admin", value: "school_admin" },
          { label: "Mentor", value: "mentor" },
          { label: "Siswa", value: "student" },
          { label: "Alumni", value: "alumni" },
          { label: "Recruiter", value: "recruiter" },
          { label: "Career Advisor", value: "career_advisor" },
        ]}
        page={page}
        onPageChange={setPage}
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={(col, dir) => {
          setSortBy(col);
          setSortDir(dir);
        }}
        exportFilename="genmatika-pengguna.csv"
        exportHeaders={["Nama Lengkap", "Email", "Peran", "Sekolah", "Status"]}
        exportRowMapper={(row) => [
          row.full_name,
          row.email,
          row.roles.join("; "),
          row.school_name || "Umum",
          row.status,
        ]}
      />
    </div>
  );
}
