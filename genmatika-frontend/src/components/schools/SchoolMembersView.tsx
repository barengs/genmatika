"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, FileSpreadsheet, Loader2, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable } from "@/components/data-table/DataTable";
import { PagePlaceholder } from "@/components/ui/page-placeholder";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAppSelector } from "@/store";
import {
  useGetSchoolByIdQuery,
  useGetSchoolClassesQuery,
  useGetSchoolStudentsQuery,
  useImportSchoolUsersCsvMutation,
} from "@/store/api/baseApi";
import type { SchoolItem, SchoolStudentItem } from "@/lib/types";
import { formatShortDate, getInitials } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

interface SchoolMembersViewProps {
  schoolId: string;
  availableSchools?: SchoolItem[];
  onSelectSchoolId?: (schoolId: string) => void;
}

type SchoolMemberRole = "student" | "mentor" | "school_admin";

function roleBadgeMeta(role: string): {
  label: string;
  variant: "orange" | "info" | "default";
} {
  if (role === "school_admin") {
    return { label: "Admin Sekolah", variant: "orange" };
  }
  if (role === "mentor") {
    return { label: "Mentor", variant: "info" };
  }
  if (role === "student") {
    return { label: "Siswa", variant: "default" };
  }
  return { label: role, variant: "default" };
}

function cleanCsvField(value: string): string {
  return value.replace(/[\r\n,]+/g, " ").trim();
}

export function SchoolMembersView({
  schoolId,
  availableSchools,
  onSelectSchoolId,
}: SchoolMembersViewProps) {
  const currentUser = useAppSelector((s) => s.auth.user);
  const canManageMembers = Boolean(
    currentUser?.roles?.some(
      (r) => r === "super_admin" || r === "admin" || r === "school_admin",
    ),
  );

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [memberRole, setMemberRole] = useState<SchoolMemberRole>("student");
  const [nisnOrNip, setNisnOrNip] = useState("");
  const [phone, setPhone] = useState("");
  const [classId, setClassId] = useState("");
  const [defaultPassword, setDefaultPassword] = useState("");

  const {
    data: schoolRes,
    isLoading: schoolLoading,
    isError: schoolError,
    error: schoolErr,
  } = useGetSchoolByIdQuery(schoolId);
  const {
    data: studentsRes,
    isLoading: studentsLoading,
    isError: studentsError,
    error: studentsErr,
    refetch: refetchStudents,
  } = useGetSchoolStudentsQuery(schoolId);
  const { data: classesRes } = useGetSchoolClassesQuery(schoolId, {
    skip: !canManageMembers,
  });

  const [importCsv, { isLoading: isSaving }] = useImportSchoolUsersCsvMutation();

  useEffect(() => {
    if (schoolError) {
      notify.error(
        getApiErrorMessage(schoolErr, "Anda tidak memiliki akses ke data sekolah ini."),
      );
    }
  }, [schoolError, schoolErr]);

  useEffect(() => {
    if (studentsError) {
      notify.error(
        getApiErrorMessage(
          studentsErr,
          "Gagal memuat daftar anggota sekolah. Silakan coba muat ulang.",
        ),
      );
    }
  }, [studentsError, studentsErr]);

  const school = schoolRes?.data;
  const members = studentsRes?.data ?? [];
  const classes = classesRes?.data ?? [];

  const stats = useMemo(() => {
    const studentCount = members.filter((m) => m.member_role === "student").length;
    const mentorCount = members.filter((m) => m.member_role === "mentor").length;
    const adminCount = members.filter((m) => m.member_role === "school_admin").length;
    return {
      total: members.length,
      studentCount,
      mentorCount,
      adminCount,
    };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      const matchRole = roleFilter === "all" || m.member_role === roleFilter;
      const matchQuery =
        !q ||
        m.full_name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.nisn_or_nip ?? "").toLowerCase().includes(q);
      return matchRole && matchQuery;
    });
  }, [members, search, roleFilter]);

  const resetForm = () => {
    setFullName("");
    setEmail("");
    setMemberRole("student");
    setNisnOrNip("");
    setPhone("");
    setClassId("");
    setDefaultPassword("");
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = cleanCsvField(fullName);
    const cleanedEmail = cleanCsvField(email);

    if (cleanedName.length < 2) {
      notify.warning("Nama lengkap minimal 2 karakter.");
      return;
    }
    if (!cleanedEmail.includes("@")) {
      notify.warning("Format email tidak valid.");
      return;
    }
    if (defaultPassword.trim().length > 0 && defaultPassword.trim().length < 8) {
      notify.warning("Kata sandi awal minimal 8 karakter.");
      return;
    }

    const csv_content = [
      "full_name,email,member_role,nisn_or_nip,phone",
      [
        cleanedName,
        cleanedEmail,
        memberRole,
        cleanCsvField(nisnOrNip),
        cleanCsvField(phone),
      ].join(","),
    ].join("\n");

    try {
      const res = await importCsv({
        schoolId,
        csv_content,
        class_id: memberRole === "student" && classId ? classId : undefined,
        default_password: defaultPassword.trim() || undefined,
      }).unwrap();

      if (res.data.failed_rows.length > 0) {
        notify.error(res.data.failed_rows[0].reason);
        return;
      }

      if (res.data.imported_count > 0) {
        notify.success(`Akun "${cleanedName}" berhasil ditambahkan ke sekolah.`);
      } else {
        notify.success(`Akun "${cleanedName}" berhasil ditautkan ke sekolah ini.`);
      }

      resetForm();
      setDialogOpen(false);
    } catch (err: unknown) {
      notify.error(
        getApiErrorMessage(err, "Gagal menambahkan anggota sekolah. Silakan coba lagi."),
      );
    }
  };

  const columns = useMemo<ColumnDef<SchoolStudentItem, unknown>[]>(
    () => [
      {
        accessorKey: "full_name",
        header: "Anggota",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-[#159B79]/15 text-xs font-bold text-[#159B79]">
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
        accessorKey: "member_role",
        header: "Peran Sekolah",
        cell: ({ row }) => {
          const meta = roleBadgeMeta(row.original.member_role);
          return <Badge variant={meta.variant}>{meta.label}</Badge>;
        },
      },
      {
        accessorKey: "nisn_or_nip",
        header: "NISN / NIP",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {row.original.nisn_or_nip || "—"}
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
        accessorKey: "joined_at",
        header: "Bergabung",
        cell: ({ row }) => (
          <span className="text-xs text-[var(--text-muted)]">
            {formatShortDate(row.original.joined_at)}
          </span>
        ),
      },
    ],
    [],
  );

  if (schoolError) {
    return (
      <Card className="p-8 text-center">
        <h2 className="text-lg font-bold text-[#DC2626]">Akses Sekolah Ditolak</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          {getApiErrorMessage(
            schoolErr,
            "Anda hanya dapat melihat anggota sekolah yang terafiliasi dengan akun Anda.",
          )}
        </p>
      </Card>
    );
  }

  if (schoolLoading && !school) {
    return <PagePlaceholder variant="table" title="Memuat anggota sekolah..." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={school ? `Anggota Sekolah — ${school.name}` : "Anggota Sekolah"}
        subtitle={
          school
            ? `NPSN ${school.npsn} • ${school.city}, ${school.province} • Daftar siswa, mentor, dan admin sekolah terisolasi pada sekolah aktif.`
            : "Kelola siswa, mentor, dan admin pada lingkup sekolah aktif."
        }
        breadcrumbs={[
          { label: "Workspace Sekolah", href: "/school" },
          { label: "Anggota Sekolah" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {availableSchools && availableSchools.length > 1 && onSelectSchoolId && (
              <div className="flex items-center gap-1.5">
                <Building2 className="h-4 w-4 shrink-0 text-[#159B79]" />
                <select
                  value={schoolId}
                  onChange={(e) => onSelectSchoolId(e.target.value)}
                  aria-label="Pilih sekolah aktif"
                  className="h-9 max-w-[220px] rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#1688D4]"
                >
                  {availableSchools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.students_count} siswa)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <Button variant="outline" size="sm" asChild>
              <Link href="/school/schools">
                <FileSpreadsheet className="h-4 w-4" />
                Kelas & Impor CSV
              </Link>
            </Button>

            {canManageMembers && (
              <Dialog
                open={dialogOpen}
                onOpenChange={(open) => {
                  setDialogOpen(open);
                  if (!open) resetForm();
                }}
              >
                <DialogTrigger asChild>
                  <Button variant="cta" size="sm">
                    <UserPlus className="h-4 w-4" />
                    Tambah Anggota
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Tambah Anggota Sekolah</DialogTitle>
                    <DialogDescription>
                      Tambahkan akun baru atau tautkan akun yang sudah ada ke{" "}
                      {school?.name || "sekolah aktif"}.
                    </DialogDescription>
                  </DialogHeader>

                  <form onSubmit={handleAddMember} className="space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Nama Lengkap</label>
                      <Input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Contoh: Bima Sakti"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Email</label>
                      <Input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@sekolah.sch.id"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Peran Sekolah</label>
                      <select
                        value={memberRole}
                        onChange={(e) => {
                          const nextRole = e.target.value as SchoolMemberRole;
                          setMemberRole(nextRole);
                          if (nextRole !== "student") setClassId("");
                        }}
                        className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                      >
                        <option value="student">Siswa</option>
                        <option value="mentor">Mentor / Guru</option>
                        <option value="school_admin">Admin Sekolah</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          NISN / NIP (Opsional)
                        </label>
                        <Input
                          value={nisnOrNip}
                          onChange={(e) => setNisnOrNip(e.target.value)}
                          placeholder="0081112233"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          No. Telepon (Opsional)
                        </label>
                        <Input
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="081234567890"
                        />
                      </div>
                    </div>

                    {memberRole === "student" && (
                      <div>
                        <label className="mb-1 block text-xs font-semibold">
                          Masukkan ke Kelas (Opsional)
                        </label>
                        <select
                          value={classId}
                          onChange={(e) => setClassId(e.target.value)}
                          className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                        >
                          <option value="">— Belum dimasukkan ke kelas —</option>
                          {classes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.join_code})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        Kata Sandi Awal (Opsional)
                      </label>
                      <Input
                        type="password"
                        value={defaultPassword}
                        onChange={(e) => setDefaultPassword(e.target.value)}
                        placeholder="Kosongkan untuk sandi awal Genmatika2026!"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setDialogOpen(false)}
                      >
                        Batal
                      </Button>
                      <Button type="submit" variant="cta" disabled={isSaving}>
                        {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                        Simpan Anggota
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
        }
      />

      {/* Ringkasan Anggota Sekolah */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Total Anggota
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]">{stats.total}</div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">Terisolasi di sekolah aktif</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Siswa
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
            {stats.studentCount}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">Peserta didik terdaftar</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Mentor / Guru
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
            {stats.mentorCount}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">Pengajar & pembimbing</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Admin Sekolah
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
            {stats.adminCount}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">Pengelola operasional sekolah</div>
        </Card>
      </div>

      <DataTable
        columns={columns}
        data={filteredMembers}
        isLoading={studentsLoading}
        isError={studentsError}
        onRetry={() => refetchStudents()}
        searchPlaceholder="Cari nama anggota, email, atau NISN / NIP..."
        searchValue={search}
        onSearchChange={setSearch}
        filterLabel="Peran"
        filterValue={roleFilter}
        onFilterChange={setRoleFilter}
        filterOptions={[
          { label: "Semua Peran", value: "all" },
          { label: "Siswa", value: "student" },
          { label: "Mentor / Guru", value: "mentor" },
          { label: "Admin Sekolah", value: "school_admin" },
        ]}
        emptyTitle="Belum ada anggota terdaftar di sekolah ini"
        emptyDescription='Gunakan tombol "Tambah Anggota", tab Import Massal CSV di menu Kelas & Siswa, atau bagikan kode gabung kelas.'
        exportFilename={`anggota-${school?.npsn || "sekolah"}.csv`}
        exportHeaders={["Nama Lengkap", "Email", "Peran Sekolah", "NISN/NIP", "Status", "Bergabung"]}
        exportRowMapper={(r) => [
          r.full_name,
          r.email,
          roleBadgeMeta(r.member_role).label,
          r.nisn_or_nip,
          r.status,
          formatShortDate(r.joined_at),
        ]}
      />
    </div>
  );
}
