"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Building2, KeyRound, Loader2, MapPin, Plus, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable } from "@/components/data-table/DataTable";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  useCreateSchoolMutation,
  useGetSchoolsQuery,
  useJoinClassByCodeMutation,
} from "@/store/api/baseApi";
import { useAppSelector } from "@/store";
import type { SchoolItem } from "@/lib/types";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

const createSchoolSchema = z.object({
  name: z.string().min(3, "Nama sekolah minimal 3 karakter"),
  npsn: z.string().min(6, "NPSN minimal 6 karakter"),
  level: z.enum(["sma", "smk", "ma", "other"]),
  province: z.string().min(2, "Provinsi wajib diisi"),
  city: z.string().min(2, "Kota/Kabupaten wajib diisi"),
  email: z.string().email("Format email tidak valid").optional().or(z.literal("")),
  phone: z.string().optional(),
});

type CreateSchoolForm = z.infer<typeof createSchoolSchema>;

export default function SchoolsPage() {
  const pathname = usePathname();
  const wsPrefix = pathname.startsWith("/admin")
    ? "/admin"
    : pathname.startsWith("/school")
      ? "/school"
      : "";
  const user = useAppSelector((s) => s.auth.user);
  const canCreate = user?.roles.some((r) => r === "super_admin" || r === "admin") ?? false;

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joinMessage, setJoinMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { data, isLoading, isError, error: schoolsError, refetch } = useGetSchoolsQuery({
    page,
    per_page: 10,
    search,
    status,
    sort_by: sortBy,
    sort_dir: sortDir,
  });

  useEffect(() => {
    if (isError) {
      notify.error(
        getApiErrorMessage(schoolsError, "Gagal memuat daftar sekolah mitra. Silakan coba muat ulang."),
      );
    }
  }, [isError, schoolsError]);

  const [createSchool, { isLoading: isCreating }] = useCreateSchoolMutation();
  const [joinClassByCode, { isLoading: isJoining }] = useJoinClassByCodeMutation();

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinMessage(null);
    if (!joinCode.trim()) {
      notify.warning("Mohon masukkan kode kelas terlebih dahulu.");
      return;
    }
    try {
      const res = await joinClassByCode({ join_code: joinCode.trim() }).unwrap();
      const text = `Berhasil bergabung ke kelas ${res.data.name} (${res.data.join_code})!`;
      setJoinMessage({ ok: true, text });
      notify.success(text);
      setJoinCode("");
    } catch (err: unknown) {
      const text = getApiErrorMessage(err, "Kode kelas tidak ditemukan atau sudah tidak aktif.");
      setJoinMessage({ ok: false, text });
      notify.error(text);
    }
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateSchoolForm>({
    resolver: zodResolver(createSchoolSchema),
    defaultValues: { level: "sma" },
  });

  const onCreateSubmit = async (values: CreateSchoolForm) => {
    setSubmitError(null);
    try {
      await createSchool({
        ...values,
        email: values.email || undefined,
      }).unwrap();
      notify.success("Sekolah mitra berhasil didaftarkan!");
      reset();
      setDialogOpen(false);
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, "Gagal menambahkan sekolah mitra. Silakan coba lagi.");
      setSubmitError(msg);
      notify.error(msg);
    }
  };

  const columns = useMemo<ColumnDef<SchoolItem, unknown>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <input
            type="checkbox"
            checked={table.getIsAllRowsSelected()}
            onChange={table.getToggleAllRowsSelectedHandler()}
            aria-label="Pilih semua sekolah"
            className="h-4 w-4 rounded border-slate-300 accent-[#0B2857]"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            aria-label={`Pilih ${row.original.name}`}
            className="h-4 w-4 rounded border-slate-300 accent-[#0B2857]"
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
      {
        accessorKey: "name",
        header: "Nama Sekolah",
        cell: ({ row }) => (
          <Link href={`${wsPrefix}/schools/${row.original.id}`} className="group flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-[#0B2857]/10 text-[#0B2857] dark:bg-sky-500/15 dark:text-sky-300">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <div className="font-semibold text-[var(--text-primary)] group-hover:text-[#1688D4]">
                {row.original.name}
              </div>
              <div className="text-xs text-[var(--text-muted)]">{row.original.email || "—"}</div>
            </div>
          </Link>
        ),
      },
      {
        accessorKey: "npsn",
        header: "NPSN",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
            {row.original.npsn}
          </span>
        ),
      },
      {
        accessorKey: "level",
        header: "Jenjang",
        cell: ({ row }) => (
          <Badge variant="default" className="uppercase">
            {row.original.level}
          </Badge>
        ),
      },
      {
        accessorKey: "province",
        header: "Wilayah",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <MapPin className="h-3.5 w-3.5 text-[#1688D4]" />
            <span>
              {row.original.city}, {row.original.province}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "students_count",
        header: "Kelas & Siswa",
        cell: ({ row }) => (
          <div className="text-xs">
            <span className="font-semibold text-[var(--text-primary)]">
              {row.original.students_count} siswa
            </span>
            <span className="text-[var(--text-muted)]"> • {row.original.classes_count} kelas</span>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const st = row.original.status;
          const variant = st === "active" ? "success" : st === "pending" ? "warning" : "danger";
          const label = st === "active" ? "Aktif" : st === "pending" ? "Menunggu" : "Nonaktif";
          return <Badge variant={variant}>{label}</Badge>;
        },
      },
      {
        id: "actions",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => (
          <Button variant="subtle" size="sm" asChild>
            <Link href={`${wsPrefix}/schools/${row.original.id}`}>
              Kelola
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        ),
      },
    ],
    [wsPrefix],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manajemen Sekolah Mitra"
        subtitle="Kelola sekolah mitra, kelas, dan siswa dengan isolasi akses otomatis per sekolah."
        breadcrumbs={
          wsPrefix === "/admin"
            ? [{ label: "Backoffice", href: "/admin" }, { label: "Sekolah Mitra" }]
            : [{ label: "GENMATIKA", href: "/dashboard" }, { label: "Sekolah Mitra" }]
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {wsPrefix !== "/admin" && (
              <Dialog open={joinOpen} onOpenChange={setJoinOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm">
                    <KeyRound className="h-4 w-4 text-[#1688D4]" />
                    Gabung Kelas
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Gabung Kelas dengan Kode Unik</DialogTitle>
                    <DialogDescription>
                      Masukkan kode kelas dari guru atau admin sekolah (contoh: <code>GM-SMAN1-XI1</code>).
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleJoinClass} className="space-y-4">
                    <Input
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value)}
                      placeholder="Contoh: GM-SMAN1-XI1"
                      className="font-mono uppercase"
                    />
                    {joinMessage && (
                      <div
                        className={`rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs font-medium dark:bg-slate-900/50 ${
                          joinMessage.ok ? "text-[#159B79]" : "text-[#DC2626]"
                        }`}
                      >
                        {joinMessage.text}
                      </div>
                    )}
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setJoinOpen(false)}>
                        Tutup
                      </Button>
                      <Button type="submit" variant="electric" disabled={isJoining}>
                        {isJoining && <Loader2 className="h-4 w-4 animate-spin" />}
                        Gabung Sekarang
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            )}

            {canCreate ? (
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="cta" size="sm">
                    <Plus className="h-4 w-4" />
                    Tambah Sekolah
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Daftarkan Sekolah Mitra Baru</DialogTitle>
                    <DialogDescription>
                      Sekolah baru akan langsung tersimpan dan siap menerima data kelas serta
                      import siswa.
                    </DialogDescription>
                  </DialogHeader>

                  {submitError && (
                    <div className="mb-3 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-[#DC2626] dark:bg-slate-900/50">
                      {submitError}
                    </div>
                  )}

                  <form
                    onSubmit={handleSubmit(onCreateSubmit, () =>
                      notify.warning("Mohon lengkapi data sekolah yang wajib diisi dengan benar."),
                    )}
                    className="space-y-3.5"
                  >
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Nama Sekolah</label>
                      <Input placeholder="SMAN 1 Cendekia" {...register("name")} />
                      {errors.name && (
                        <p className="mt-1 text-xs text-[#DC2626]">{errors.name.message}</p>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">NPSN</label>
                        <Input placeholder="20219999" {...register("npsn")} />
                        {errors.npsn && (
                          <p className="mt-1 text-xs text-[#DC2626]">{errors.npsn.message}</p>
                        )}
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Jenjang</label>
                        <select
                          {...register("level")}
                          className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                        >
                          <option value="sma">SMA</option>
                          <option value="smk">SMK</option>
                          <option value="ma">MA</option>
                          <option value="other">Lainnya</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Provinsi</label>
                        <Input placeholder="Jawa Barat" {...register("province")} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Kota / Kabupaten</label>
                        <Input placeholder="Bandung" {...register("city")} />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Email Resmi Sekolah</label>
                      <Input type="email" placeholder="admin@sekolah.sch.id" {...register("email")} />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                        Batal
                      </Button>
                      <Button type="submit" variant="cta" disabled={isCreating}>
                        {isCreating && <Loader2 className="h-4 w-4 animate-spin" />}
                        Simpan Sekolah
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            ) : (
              <Badge variant="info" className="gap-1.5 px-3 py-1.5">
                <ShieldCheck className="h-3.5 w-3.5" />
                Akses Khusus Sekolah Anda
              </Badge>
            )}
          </div>
        }
      />

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        meta={data?.meta}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchPlaceholder="Cari nama sekolah, NPSN, provinsi..."
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        filterLabel="Status"
        filterValue={status}
        onFilterChange={(val) => {
          setStatus(val);
          setPage(1);
        }}
        filterOptions={[
          { label: "Semua Status", value: "all" },
          { label: "Aktif", value: "active" },
          { label: "Menunggu Verifikasi", value: "pending" },
          { label: "Nonaktif", value: "inactive" },
        ]}
        page={page}
        onPageChange={setPage}
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={(col, dir) => {
          setSortBy(col);
          setSortDir(dir);
        }}
        exportFilename="genmatika-sekolah-mitra.csv"
        exportHeaders={["Nama Sekolah", "NPSN", "Jenjang", "Kota", "Provinsi", "Siswa", "Status"]}
        exportRowMapper={(row) => [
          row.name,
          row.npsn,
          row.level.toUpperCase(),
          row.city,
          row.province,
          row.students_count,
          row.status,
        ]}
      />
    </div>
  );
}
