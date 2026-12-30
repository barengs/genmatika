"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Loader2, ShieldCheck, UserCog } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable } from "@/components/data-table/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAppSelector } from "@/store";
import {
  useGetRbacRolesQuery,
  useGetUsersQuery,
  useUpdateUserRolesMutation,
} from "@/store/api/baseApi";
import type { UserListItem } from "@/lib/types";
import { formatShortDate, getInitials } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

export default function UsersPage() {
  const pathname = usePathname();
  const currentUser = useAppSelector((s) => s.auth.user);
  const isSuperAdmin = Boolean(currentUser?.roles?.includes("super_admin"));

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [editingUser, setEditingUser] = useState<UserListItem | null>(null);
  const [selectedRoleCodes, setSelectedRoleCodes] = useState<string[]>([]);

  const { data, isLoading, isError, error, refetch } = useGetUsersQuery({
    page,
    per_page: 10,
    search,
    role,
    sort_by: sortBy,
    sort_dir: sortDir,
  });

  const { data: rbacRolesRes } = useGetRbacRolesQuery(undefined, { skip: !isSuperAdmin });
  const [updateUserRoles, { isLoading: savingRoles }] = useUpdateUserRolesMutation();

  const availableRoles = rbacRolesRes?.data ?? [];

  useEffect(() => {
    if (isError) {
      notify.error(
        getApiErrorMessage(error, "Gagal memuat daftar pengguna. Silakan coba muat ulang."),
      );
    }
  }, [isError, error]);

  const openRoleDialog = (target: UserListItem) => {
    setEditingUser(target);
    setSelectedRoleCodes([...target.roles]);
  };

  const toggleRoleCode = (code: string) => {
    setSelectedRoleCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const handleSaveUserRoles = async () => {
    if (!editingUser) return;
    if (selectedRoleCodes.length === 0) {
      notify.warning("Pengguna minimal harus memiliki satu peran.");
      return;
    }
    try {
      await updateUserRoles({
        userId: editingUser.id,
        body: { role_codes: selectedRoleCodes },
      }).unwrap();
      notify.success(`Peran untuk "${editingUser.full_name}" berhasil diperbarui.`);
      setEditingUser(null);
    } catch (err) {
      notify.error(err, "Gagal memperbarui peran pengguna.");
    }
  };

  const columns = useMemo<ColumnDef<UserListItem, unknown>[]>(() => {
    const base: ColumnDef<UserListItem, unknown>[] = [
      {
        accessorKey: "full_name",
        header: "Pengguna",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-[#1688D4]/15 text-xs font-bold text-[#0B2857] dark:text-sky-300">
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
    ];

    if (isSuperAdmin) {
      base.push({
        id: "actions",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => (
          <Button variant="outline" size="sm" onClick={() => openRoleDialog(row.original)}>
            <UserCog className="h-3.5 w-3.5" />
            Atur Peran
          </Button>
        ),
      });
    }

    return base;
  }, [isSuperAdmin]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengguna & Multi-Role RBAC"
        subtitle="Kelola peran pengguna dan cakupan izin granular dengan kepatuhan UU PDP."
        breadcrumbs={
          pathname.startsWith("/admin")
            ? [{ label: "Backoffice", href: "/admin" }, { label: "Pengguna & RBAC" }]
            : [{ label: "GENMATIKA", href: "/dashboard" }, { label: "Pengguna & RBAC" }]
        }
        actions={
          (isSuperAdmin || currentUser?.roles?.includes("admin")) && (
            <Button variant="default" size="sm" asChild>
              <Link href="/admin/rbac">
                <ShieldCheck className="h-4 w-4" />
                Matrix Role & Menu
              </Link>
            </Button>
          )
        }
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
          { label: "Admin", value: "admin" },
          { label: "School Admin", value: "school_admin" },
          { label: "Mentor", value: "mentor" },
          { label: "Course Manager", value: "course_manager" },
          { label: "Exam Manager", value: "exam_manager" },
          { label: "Content Editor", value: "content_editor" },
          { label: "Career Advisor", value: "career_advisor" },
          { label: "Siswa", value: "student" },
          { label: "Alumni", value: "alumni" },
          { label: "Recruiter", value: "recruiter" },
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

      {/* Modal Atur Peran Pengguna */}
      <Dialog open={Boolean(editingUser)} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Atur Peran Pengguna</DialogTitle>
            <DialogDescription>
              {editingUser
                ? `Pilih satu atau lebih peran untuk ${editingUser.full_name} (${editingUser.email}).`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {availableRoles.map((r) => {
              const checked = selectedRoleCodes.includes(r.code);
              return (
                <label
                  key={r.id}
                  className="flex cursor-pointer items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleRoleCode(r.code)}
                    className="mt-0.5 h-4 w-4 rounded-sm accent-[#0B2857]"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)]">
                      {r.name}{" "}
                      <span className="font-mono text-[10px] font-normal text-[var(--text-muted)]">
                        ({r.code})
                      </span>
                    </div>
                    {r.description && (
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {r.description}
                      </p>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button variant="outline" onClick={() => setEditingUser(null)}>
              Batal
            </Button>
            <Button variant="cta" disabled={savingRoles} onClick={handleSaveUserRoles}>
              {savingRoles && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan Peran
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
