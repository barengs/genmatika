"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ArrowLeft,
  Building2,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  Plus,
  Upload,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  useCreateSchoolClassMutation,
  useGetSchoolByIdQuery,
  useGetSchoolClassesQuery,
  useGetSchoolStudentsQuery,
  useImportSchoolUsersCsvMutation,
} from "@/store/api/baseApi";
import type {
  ClassItem,
  CsvImportReport,
  SchoolItem,
  SchoolStudentItem,
} from "@/lib/types";
import { downloadCsv, formatShortDate } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

const SAMPLE_CSV = `full_name,email,member_role,nisn_or_nip,phone
Bima Sakti,bima.siswa@sekolah.sch.id,student,0081112233,081290001122
Citra Lestari,citra.siswa@sekolah.sch.id,student,0081112234,081290001123
Agus Hermawan S.Kom,agus.mentor@sekolah.sch.id,mentor,198801022015031001,081290009988`;

export function pickActiveSchool(
  schools: SchoolItem[],
  activeSchoolId: string | null,
): SchoolItem | undefined {
  if (schools.length === 0) return undefined;
  if (activeSchoolId) {
    const matched = schools.find((s) => s.id === activeSchoolId);
    if (matched) return matched;
  }
  return (
    schools.find(
      (s) => s.status === "active" && (s.classes_count > 0 || s.students_count > 0),
    ) ??
    schools.find((s) => s.status === "active") ??
    schools[0]
  );
}

interface SchoolClassesAndStudentsViewProps {
  schoolId: string;
  mode?: "workspace" | "detail";
  availableSchools?: SchoolItem[];
  onSelectSchoolId?: (schoolId: string) => void;
}

export function SchoolClassesAndStudentsView({
  schoolId,
  mode = "detail",
  availableSchools,
  onSelectSchoolId,
}: SchoolClassesAndStudentsViewProps) {
  const pathname = usePathname();
  const wsPrefix = pathname.startsWith("/admin")
    ? "/admin"
    : pathname.startsWith("/school")
      ? "/school"
      : "";
  const isWorkspaceMode = mode === "workspace";
  const schoolsHomeHref = `${wsPrefix}/schools`;
  const workspaceHome =
    wsPrefix === "/admin"
      ? { label: "Backoffice", href: "/admin" }
      : wsPrefix === "/school"
        ? { label: "Workspace Sekolah", href: "/school" }
        : { label: "GENMATIKA", href: "/dashboard" };
  const parentLabel = wsPrefix === "/school" ? "Kelas & Siswa" : "Sekolah Mitra";

  const [tab, setTab] = useState<"classes" | "members" | "import">("classes");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [classSearch, setClassSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [memberSearch, setMemberSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [classDialogOpen, setClassDialogOpen] = useState(false);
  const [className, setClassName] = useState("");
  const [gradeLevel, setGradeLevel] = useState("XI");
  const [academicYear, setAcademicYear] = useState("2026/2027");
  const [csvContent, setCsvContent] = useState(SAMPLE_CSV);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [importReport, setImportReport] = useState<CsvImportReport | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const {
    data: schoolRes,
    isLoading: schoolLoading,
    isError: schoolError,
    error: schoolErr,
  } = useGetSchoolByIdQuery(schoolId);
  const {
    data: classesRes,
    isLoading: classesLoading,
    isError: classesError,
    refetch: refetchClasses,
  } = useGetSchoolClassesQuery(schoolId);
  const {
    data: studentsRes,
    isLoading: studentsLoading,
    isError: studentsError,
    error: studentsErr,
    refetch: refetchStudents,
  } = useGetSchoolStudentsQuery(schoolId);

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

  const [createClass, { isLoading: isCreatingClass }] = useCreateSchoolClassMutation();
  const [importCsv, { isLoading: isImporting }] = useImportSchoolUsersCsvMutation();

  const school = schoolRes?.data;
  const classes = classesRes?.data ?? [];
  const members = studentsRes?.data ?? [];

  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    return classes.filter((cls) => {
      const matchGrade = gradeFilter === "all" || cls.grade_level === gradeFilter;
      const matchQuery =
        !q ||
        cls.name.toLowerCase().includes(q) ||
        cls.join_code.toLowerCase().includes(q) ||
        cls.academic_year.toLowerCase().includes(q);
      return matchGrade && matchQuery;
    });
  }, [classes, classSearch, gradeFilter]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      const matchRole = roleFilter === "all" || m.member_role === roleFilter;
      const matchQuery =
        !q ||
        m.full_name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.nisn_or_nip ?? "").toLowerCase().includes(q);
      return matchRole && matchQuery;
    });
  }, [members, memberSearch, roleFilter]);

  const handleCopyCode = async (code: string) => {
    try {
      if (!navigator.clipboard) {
        notify.warning(
          "Browser tidak mendukung penyalinan otomatis. Silakan salin secara manual.",
        );
        return;
      }
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      notify.success(`Kode kelas ${code} berhasil disalin!`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      notify.error("Gagal menyalin kode kelas. Silakan salin secara manual.");
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) {
      notify.warning("Nama kelas wajib diisi.");
      return;
    }
    try {
      await createClass({
        schoolId,
        body: {
          name: className.trim(),
          grade_level: gradeLevel,
          academic_year: academicYear,
        },
      }).unwrap();
      notify.success(`Kelas "${className.trim()}" berhasil dibuat!`);
      setClassName("");
      setClassDialogOpen(false);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal membuat kelas baru. Silakan coba lagi."));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCsvContent(reader.result);
        notify.info(`Berkas "${file.name}" berhasil dimuat dan siap diimpor.`);
      }
    };
    reader.onerror = () => {
      notify.error("Gagal membaca berkas CSV. Pastikan format berkas sudah benar.");
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setImportReport(null);
    if (!csvContent.trim()) {
      notify.warning("Data CSV tidak boleh kosong.");
      return;
    }
    try {
      const res = await importCsv({
        schoolId,
        csv_content: csvContent,
        class_id: selectedClassId || undefined,
      }).unwrap();
      setImportReport(res.data);
      if (res.data.failed_rows.length > 0) {
        notify.warning(
          `Import selesai: ${res.data.imported_count} akun baru, ${res.data.linked_existing_count} ditautkan, ${res.data.failed_rows.length} baris dilewati.`,
        );
      } else {
        notify.success(
          `Import berhasil: ${res.data.imported_count} akun baru dan ${res.data.linked_existing_count} akun ditautkan.`,
        );
      }
    } catch (err: unknown) {
      const msg = getApiErrorMessage(
        err,
        "Import CSV gagal diproses. Mohon periksa format data Anda.",
      );
      setImportError(msg);
      notify.error(msg);
    }
  };

  const classColumns = useMemo<ColumnDef<ClassItem, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Nama Kelas",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-[var(--text-primary)]">{row.original.name}</div>
            <div className="text-xs text-[var(--text-muted)]">
              TA {row.original.academic_year}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "grade_level",
        header: "Tingkat & Tahun Ajaran",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Badge variant="info">Kelas {row.original.grade_level}</Badge>
            <span className="text-xs text-[var(--text-secondary)]">
              {row.original.academic_year}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "join_code",
        header: "Kode Gabung",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <code className="rounded border border-[var(--border-subtle)] bg-slate-50 px-2 py-1 font-mono text-xs font-bold text-[#0B2857] dark:bg-slate-900/50 dark:text-[#38BDF8]">
              {row.original.join_code}
            </code>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0"
              onClick={(e) => {
                e.stopPropagation();
                handleCopyCode(row.original.join_code);
              }}
              aria-label={`Salin kode ${row.original.join_code}`}
            >
              {copiedCode === row.original.join_code ? (
                <Check className="h-3.5 w-3.5 text-[#159B79]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        ),
      },
      {
        accessorKey: "students_count",
        header: "Jumlah Siswa",
        cell: ({ row }) => (
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            {row.original.students_count} siswa
          </span>
        ),
      },
      {
        accessorKey: "is_active",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.is_active ? "success" : "outline"}>
            {row.original.is_active ? "Aktif" : "Arsip"}
          </Badge>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [copiedCode],
  );

  const memberColumns = useMemo<ColumnDef<SchoolStudentItem, unknown>[]>(
    () => [
      {
        accessorKey: "full_name",
        header: "Nama Lengkap",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-[var(--text-primary)]">{row.original.full_name}</div>
            <div className="text-xs text-[var(--text-muted)]">{row.original.email}</div>
          </div>
        ),
      },
      {
        accessorKey: "member_role",
        header: "Peran di Sekolah",
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.member_role === "school_admin"
                ? "orange"
                : row.original.member_role === "mentor"
                  ? "info"
                  : "default"
            }
          >
            {row.original.member_role}
          </Badge>
        ),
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
            {row.original.status}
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
      <div className="space-y-4">
        {!isWorkspaceMode && (
          <Button variant="ghost" size="sm" asChild>
            <Link href={schoolsHomeHref}>
              <ArrowLeft className="h-4 w-4" /> Kembali ke {parentLabel}
            </Link>
          </Button>
        )}
        <Card className="p-8 text-center">
          <h2 className="text-lg font-bold text-[#DC2626]">Akses Sekolah Ditolak</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {getApiErrorMessage(
              schoolErr,
              "Anda hanya dapat mengelola sekolah yang terafiliasi dengan akun Anda.",
            )}
          </p>
        </Card>
      </div>
    );
  }

  if (schoolLoading && !school) {
    return <PagePlaceholder variant="detail" title="Memuat data kelas & siswa..." />;
  }

  const headerTitle = isWorkspaceMode
    ? school
      ? `Kelas & Siswa — ${school.name}`
      : "Kelas & Siswa"
    : school?.name || "Memuat Sekolah...";

  const headerBreadcrumbs = isWorkspaceMode
    ? [
        { label: "Workspace Sekolah", href: "/school" },
        { label: "Kelas & Siswa" },
      ]
    : [
        { label: workspaceHome.label, href: workspaceHome.href },
        { label: parentLabel, href: schoolsHomeHref },
        { label: school?.name || "Detail" },
      ];

  return (
    <div className="space-y-6">
      {!isWorkspaceMode && (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link href={schoolsHomeHref}>
              <ArrowLeft className="h-4 w-4" /> {parentLabel}
            </Link>
          </Button>
        </div>
      )}

      <PageHeader
        title={headerTitle}
        subtitle={
          school
            ? `NPSN ${school.npsn} • ${school.city}, ${school.province} • ${classes.length} kelas • ${members.length} siswa & anggota`
            : "Kelola kelas, siswa, anggota sekolah, dan import massal CSV"
        }
        breadcrumbs={headerBreadcrumbs}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isWorkspaceMode &&
              availableSchools &&
              availableSchools.length > 1 &&
              onSelectSchoolId && (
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
                        {s.name} ({s.classes_count} kelas)
                      </option>
                    ))}
                  </select>
                </div>
              )}

            <Dialog open={classDialogOpen} onOpenChange={setClassDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="cta" size="sm">
                  <Plus className="h-4 w-4" />
                  Buat Kelas Baru
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Buat Kelas Baru</DialogTitle>
                  <DialogDescription>
                    Sistem akan menghasilkan Kode Gabung Kelas unik secara otomatis.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateClass} className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Nama Kelas</label>
                    <Input
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      placeholder="Contoh: XI RPL 1 — AI & Python"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Tingkat</label>
                      <select
                        value={gradeLevel}
                        onChange={(e) => setGradeLevel(e.target.value)}
                        className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                      >
                        <option value="X">Kelas X</option>
                        <option value="XI">Kelas XI</option>
                        <option value="XII">Kelas XII</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Tahun Ajaran</label>
                      <Input
                        value={academicYear}
                        onChange={(e) => setAcademicYear(e.target.value)}
                        placeholder="2026/2027"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setClassDialogOpen(false)}
                    >
                      Batal
                    </Button>
                    <Button type="submit" variant="cta" disabled={isCreatingClass}>
                      {isCreatingClass && <Loader2 className="h-4 w-4 animate-spin" />}
                      Simpan Kelas
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {[
          { id: "classes", label: `Kelas & Kode Gabung (${classes.length})`, icon: GraduationCap },
          { id: "members", label: `Siswa & Anggota (${members.length})`, icon: Users },
          { id: "import", label: "Import Massal CSV", icon: FileSpreadsheet },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "bg-[#0B2857] text-white"
                  : "bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "classes" && (
        <DataTable
          columns={classColumns}
          data={filteredClasses}
          isLoading={classesLoading}
          isError={classesError}
          onRetry={() => refetchClasses()}
          searchPlaceholder="Cari nama kelas, kode gabung, tahun ajaran..."
          searchValue={classSearch}
          onSearchChange={setClassSearch}
          filterLabel="Tingkat"
          filterValue={gradeFilter}
          onFilterChange={setGradeFilter}
          filterOptions={[
            { label: "Semua Tingkat", value: "all" },
            { label: "Kelas X", value: "X" },
            { label: "Kelas XI", value: "XI" },
            { label: "Kelas XII", value: "XII" },
          ]}
          emptyTitle="Belum ada kelas terdaftar"
          emptyDescription='Klik "Buat Kelas Baru" untuk menambahkan kelas dan menghasilkan kode gabung.'
          exportFilename={`kelas-${school?.npsn || "sekolah"}.csv`}
          exportHeaders={["Nama Kelas", "Tingkat", "Tahun Ajaran", "Kode Gabung", "Jumlah Siswa", "Status"]}
          exportRowMapper={(r) => [
            r.name,
            r.grade_level,
            r.academic_year,
            r.join_code,
            r.students_count,
            r.is_active ? "Aktif" : "Arsip",
          ]}
        />
      )}

      {tab === "members" && (
        <DataTable
          columns={memberColumns}
          data={filteredMembers}
          isLoading={studentsLoading}
          isError={studentsError}
          onRetry={() => refetchStudents()}
          searchPlaceholder="Cari nama siswa, email, atau NISN / NIP..."
          searchValue={memberSearch}
          onSearchChange={setMemberSearch}
          filterLabel="Peran"
          filterValue={roleFilter}
          onFilterChange={setRoleFilter}
          filterOptions={[
            { label: "Semua Peran", value: "all" },
            { label: "Siswa", value: "student" },
            { label: "Mentor", value: "mentor" },
            { label: "Admin Sekolah", value: "school_admin" },
          ]}
          emptyTitle="Belum ada siswa atau anggota"
          emptyDescription="Gunakan tab Import Massal CSV atau bagikan kode gabung kelas kepada siswa."
          exportFilename={`anggota-${school?.npsn || "sekolah"}.csv`}
          exportHeaders={["Nama", "Email", "Peran", "NISN/NIP", "Status"]}
          exportRowMapper={(r) => [r.full_name, r.email, r.member_role, r.nisn_or_nip, r.status]}
        />
      )}

      {tab === "import" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>Onboarding Massal Siswa & Guru (CSV)</CardTitle>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Format kolom: <code>full_name,email,member_role,nisn_or_nip,phone</code>
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  downloadCsv(
                    "template-import-genmatika.csv",
                    ["full_name", "email", "member_role", "nisn_or_nip", "phone"],
                    [
                      ["Bima Sakti", "bima@sekolah.sch.id", "student", "0081112233", "0812345678"],
                      ["Agus Hermawan", "agus@sekolah.sch.id", "mentor", "19880102", "0812987654"],
                    ],
                  );
                  notify.success("Template CSV berhasil diunduh.");
                }}
              >
                <Download className="h-3.5 w-3.5" />
                Unduh Template
              </Button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleImportSubmit} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Pilih File CSV (Opsional)
                    </label>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleFileUpload}
                      className="block w-full text-xs text-[var(--text-secondary)] file:mr-3 file:rounded-sm file:border-0 file:bg-[#1688D4]/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#1688D4]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Masukkan Siswa ke Kelas (Opsional)
                    </label>
                    <select
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="flex h-9 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs"
                    >
                      <option value="">— Hanya tautkan ke sekolah —</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.join_code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">Data CSV</label>
                  <textarea
                    rows={7}
                    value={csvContent}
                    onChange={(e) => setCsvContent(e.target.value)}
                    className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#1688D4]"
                  />
                </div>

                {importError && (
                  <div className="rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-[#DC2626] dark:bg-slate-900/50">
                    {importError}
                  </div>
                )}

                <Button type="submit" variant="cta" disabled={isImporting}>
                  {isImporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Proses Import CSV
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Hasil Import Terakhir</CardTitle>
            </CardHeader>
            <CardContent>
              {importReport ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 dark:bg-slate-900/50">
                      <div className="text-lg font-bold">{importReport.total_rows}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Total Baris</div>
                    </div>
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-[#159B79] dark:bg-slate-900/50">
                      <div className="text-lg font-bold">{importReport.imported_count}</div>
                      <div className="text-[11px]">Akun Baru</div>
                    </div>
                    <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-[#1688D4] dark:bg-slate-900/50">
                      <div className="text-lg font-bold">{importReport.linked_existing_count}</div>
                      <div className="text-[11px]">Ditautkan</div>
                    </div>
                  </div>
                  {importReport.failed_rows.length > 0 && (
                    <div className="space-y-1.5 rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs text-[#DC2626] dark:bg-slate-900/50">
                      <div className="font-semibold">
                        {importReport.failed_rows.length} baris dilewati:
                      </div>
                      {importReport.failed_rows.map((fr) => (
                        <div key={`${fr.line}-${fr.email}`}>
                          Baris {fr.line} ({fr.email || "—"}): {fr.reason}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Unggah atau tempel data CSV lalu klik &ldquo;Proses Import CSV&rdquo;. Akun baru
                  mendapatkan kata sandi awal aman (<code>Genmatika2026!</code>) dan otomatis
                  terhubung ke sekolah ini.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
