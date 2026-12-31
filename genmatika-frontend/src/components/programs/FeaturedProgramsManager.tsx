"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  useCreateFeaturedProgramMutation,
  useDeleteFeaturedProgramMutation,
  useGetAdminProgramsQuery,
  useGetMyMenusQuery,
  useReorderFeaturedProgramsMutation,
  useUpdateFeaturedProgramMutation,
} from "@/store/api/baseApi";
import type { FeaturedProgram } from "@/lib/types";
import {
  PROGRAM_COLOR_PRESETS,
  PROGRAM_ICON_OPTIONS,
  resolveProgramIcon,
  slugifyProgramTitle,
} from "@/lib/program-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";

interface FormState {
  title: string;
  slug: string;
  slugTouched: boolean;
  icon: string;
  accent_color: string;
  check_color: string;
  items: string[];
  cta_label: string;
  cta_href: string;
  hrefTouched: boolean;
  sort_order: number;
  is_active: boolean;
}

const EMPTY_FORM = (nextOrder: number): FormState => ({
  title: "",
  slug: "",
  slugTouched: false,
  icon: "Brain",
  accent_color: "#142D6B",
  check_color: "#D95F18",
  items: [""],
  cta_label: "Pilih Program",
  cta_href: "/register",
  hrefTouched: false,
  sort_order: nextOrder,
  is_active: true,
});

function programToForm(p: FeaturedProgram): FormState {
  return {
    title: p.title,
    slug: p.slug,
    slugTouched: true,
    icon: p.icon,
    accent_color: p.accent_color,
    check_color: p.check_color,
    items: p.items.length > 0 ? [...p.items] : [""],
    cta_label: p.cta_label,
    cta_href: p.cta_href,
    hrefTouched: true,
    sort_order: p.sort_order,
    is_active: p.is_active,
  };
}

export function FeaturedProgramsManager() {
  const { data: menusRes } = useGetMyMenusQuery();
  const perm = useMemo(
    () => menusRes?.data?.find((m) => m.code === "programs"),
    [menusRes?.data],
  );
  const canCreate = perm?.can_create ?? true;
  const canUpdate = perm?.can_update ?? true;
  const canDelete = perm?.can_delete ?? true;

  const { data: res, isLoading, isError, refetch } = useGetAdminProgramsQuery();
  const [createProgram, { isLoading: isCreating }] = useCreateFeaturedProgramMutation();
  const [updateProgram, { isLoading: isUpdating }] = useUpdateFeaturedProgramMutation();
  const [deleteProgram, { isLoading: isDeleting }] = useDeleteFeaturedProgramMutation();
  const [reorderPrograms, { isLoading: isReordering }] =
    useReorderFeaturedProgramsMutation();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FeaturedProgram | null>(null);
  const [form, setForm] = useState<FormState>(() => EMPTY_FORM(10));
  const [deleteTarget, setDeleteTarget] = useState<FeaturedProgram | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const allPrograms = res?.data ?? [];
  const activeCount = allPrograms.filter((p) => p.is_active).length;
  const inactiveCount = allPrograms.length - activeCount;

  const filteredPrograms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPrograms.filter((p) => {
      if (statusFilter === "active" && !p.is_active) return false;
      if (statusFilter === "inactive" && p.is_active) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.items.some((item) => item.toLowerCase().includes(q))
      );
    });
  }, [allPrograms, search, statusFilter]);

  const isSaving = isCreating || isUpdating;
  const isFiltered = search.trim().length > 0 || statusFilter !== "all";

  function openCreate() {
    const maxOrder = allPrograms.reduce((max, p) => Math.max(max, p.sort_order), 0);
    setEditing(null);
    setForm(EMPTY_FORM(maxOrder + 10));
    setFormOpen(true);
  }

  function openEdit(program: FeaturedProgram) {
    setEditing(program);
    setForm(programToForm(program));
    setFormOpen(true);
  }

  function updateTitle(title: string) {
    setForm((prev) => {
      const nextSlug = prev.slugTouched ? prev.slug : slugifyProgramTitle(title);
      const nextHref = prev.hrefTouched
        ? prev.cta_href
        : nextSlug
          ? `/register?program=${nextSlug}`
          : "/register";
      return { ...prev, title, slug: nextSlug, cta_href: nextHref };
    });
  }

  function updateSlug(rawSlug: string) {
    const nextSlug = slugifyProgramTitle(rawSlug);
    setForm((prev) => ({
      ...prev,
      slug: rawSlug,
      slugTouched: true,
      cta_href: prev.hrefTouched
        ? prev.cta_href
        : nextSlug
          ? `/register?program=${nextSlug}`
          : "/register",
    }));
  }

  function updateItem(idx: number, value: string) {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? value : it)),
    }));
  }

  function addItem() {
    setForm((prev) => {
      if (prev.items.length >= 12) return prev;
      return { ...prev, items: [...prev.items, ""] };
    });
  }

  function removeItem(idx: number) {
    setForm((prev) => {
      if (prev.items.length <= 1) return { ...prev, items: [""] };
      return { ...prev, items: prev.items.filter((_, i) => i !== idx) };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedItems = form.items.map((s) => s.trim()).filter(Boolean);
    if (!form.title.trim()) {
      notify.error("Judul program wajib diisi.");
      return;
    }
    if (cleanedItems.length === 0) {
      notify.error("Tambahkan minimal 1 poin materi program.");
      return;
    }

    const payload = {
      title: form.title.trim(),
      slug: form.slug.trim() || undefined,
      icon: form.icon,
      accent_color: form.accent_color.trim(),
      check_color: form.check_color.trim() || form.accent_color.trim(),
      items: cleanedItems,
      cta_label: form.cta_label.trim() || "Pilih Program",
      cta_href: form.cta_href.trim() || undefined,
      sort_order: Number.isFinite(form.sort_order) ? form.sort_order : 0,
      is_active: form.is_active,
    };

    try {
      if (editing) {
        await updateProgram({ id: editing.id, body: payload }).unwrap();
        notify.success(`Program "${payload.title}" berhasil diperbarui.`);
      } else {
        await createProgram(payload).unwrap();
        notify.success(`Program "${payload.title}" berhasil ditambahkan.`);
      }
      setFormOpen(false);
    } catch (err) {
      notify.error(err, "Gagal menyimpan program unggulan.");
    }
  }

  async function handleToggleActive(program: FeaturedProgram) {
    setTogglingId(program.id);
    try {
      await updateProgram({
        id: program.id,
        body: {
          title: program.title,
          slug: program.slug,
          icon: program.icon,
          accent_color: program.accent_color,
          check_color: program.check_color,
          items: program.items,
          cta_label: program.cta_label,
          cta_href: program.cta_href,
          sort_order: program.sort_order,
          is_active: !program.is_active,
        },
      }).unwrap();
      notify.success(
        `Program "${program.title}" sekarang ${!program.is_active ? "aktif di landing page" : "disembunyikan"}.`,
      );
    } catch (err) {
      notify.error(err, "Gagal mengubah status program.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= allPrograms.length) return;
    const ids = allPrograms.map((p) => p.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    try {
      await reorderPrograms({ ordered_ids: ids }).unwrap();
      notify.success("Urutan program berhasil diperbarui.");
    } catch (err) {
      notify.error(err, "Gagal mengubah urutan program.");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    try {
      await deleteProgram(deleteTarget.id).unwrap();
      notify.success(`Program "${deleteTarget.title}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      notify.error(err, "Gagal menghapus program.");
    }
  }

  const PreviewIcon = resolveProgramIcon(form.icon);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-[#1688D4]" />
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Program Unggulan
            </h1>
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Kelola bidang pelatihan TIK &amp; Aplikasi yang tampil pada landing page publik.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/#program" target="_blank">
              <ExternalLink className="h-4 w-4" />
              Lihat Landing Page
            </Link>
          </Button>
          {canCreate && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Tambah Program
            </Button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="velzon-card p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Total Program
          </div>
          <div className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {allPrograms.length}
          </div>
        </div>
        <div className="velzon-card p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Tampil (Aktif)
          </div>
          <div className="mt-1 text-2xl font-bold text-[#159B79]">{activeCount}</div>
        </div>
        <div className="velzon-card p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Disembunyikan
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-500">{inactiveCount}</div>
        </div>
      </div>

      {/* Toolbar & Table */}
      <div className="velzon-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul, slug, atau materi..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: "all", label: "Semua" },
                { key: "active", label: "Aktif" },
                { key: "inactive", label: "Nonaktif" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={cn(
                  "rounded border px-3 py-1.5 text-xs font-semibold transition-colors",
                  statusFilter === opt.key
                    ? "border-[#1688D4] bg-[#1688D4] text-white"
                    : "border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:bg-slate-50 dark:hover:bg-slate-800",
                )}
              >
                {opt.label}
              </button>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              aria-label="Muat ulang"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : isError ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Gagal memuat daftar program unggulan.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => refetch()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Coba Lagi
            </Button>
          </div>
        ) : filteredPrograms.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--text-muted)]">
            {allPrograms.length === 0
              ? "Belum ada program unggulan. Klik Tambah Program untuk memulai."
              : "Tidak ada program yang sesuai dengan pencarian atau filter."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-slate-50 text-xs uppercase tracking-wider text-[var(--text-muted)] dark:bg-slate-900/50">
                <tr>
                  <th className="px-4 py-3 font-semibold">Urutan</th>
                  <th className="px-4 py-3 font-semibold">Program</th>
                  <th className="px-4 py-3 font-semibold">Materi</th>
                  <th className="px-4 py-3 font-semibold">CTA Link</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredPrograms.map((program) => {
                  const Icon = resolveProgramIcon(program.icon);
                  const globalIdx = allPrograms.findIndex((p) => p.id === program.id);
                  return (
                    <tr
                      key={program.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900/40"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <span className="w-7 text-xs font-semibold text-[var(--text-muted)]">
                            {program.sort_order}
                          </span>
                          {canUpdate && !isFiltered && (
                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={isReordering || globalIdx <= 0}
                                onClick={() => handleMove(globalIdx, -1)}
                                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-slate-200 hover:text-[var(--text-primary)] disabled:opacity-30 dark:hover:bg-slate-700"
                                aria-label="Naikkan urutan"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={
                                  isReordering ||
                                  globalIdx < 0 ||
                                  globalIdx >= allPrograms.length - 1
                                }
                                onClick={() => handleMove(globalIdx, 1)}
                                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-slate-200 hover:text-[var(--text-primary)] disabled:opacity-30 dark:hover:bg-slate-700"
                                aria-label="Turunkan urutan"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white"
                            style={{ backgroundColor: program.accent_color }}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--text-primary)]">
                              {program.title}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                              <span>{program.slug}</span>
                              <span
                                className="inline-block h-2.5 w-2.5 rounded-full border border-slate-200"
                                style={{ backgroundColor: program.check_color }}
                                title={`Warna centang: ${program.check_color}`}
                              />
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="max-w-xs space-y-0.5 text-xs text-[var(--text-secondary)]">
                          {program.items.slice(0, 2).map((item, i) => (
                            <div key={i} className="flex items-center gap-1.5 truncate">
                              <Check
                                className="h-3 w-3 shrink-0"
                                style={{ color: program.check_color }}
                                strokeWidth={2.5}
                              />
                              <span className="truncate">{item}</span>
                            </div>
                          ))}
                          {program.items.length > 2 && (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              +{program.items.length - 2} poin lainnya
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                        <div className="font-medium">{program.cta_label}</div>
                        <div className="max-w-[180px] truncate text-[11px] text-[var(--text-muted)]">
                          {program.cta_href}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        {canUpdate ? (
                          <button
                            type="button"
                            disabled={togglingId === program.id}
                            onClick={() => handleToggleActive(program)}
                            className="disabled:opacity-60"
                            title="Klik untuk mengubah status tampil"
                          >
                            <Badge variant={program.is_active ? "success" : "default"}>
                              {program.is_active ? "Aktif" : "Nonaktif"}
                            </Badge>
                          </button>
                        ) : (
                          <Badge variant={program.is_active ? "success" : "default"}>
                            {program.is_active ? "Aktif" : "Nonaktif"}
                          </Badge>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canUpdate && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openEdit(program)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                              onClick={() => setDeleteTarget(program)}
                              aria-label={`Hapus ${program.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal with Live Card Preview */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Edit Program: ${editing.title}` : "Tambah Program Unggulan"}
            </DialogTitle>
            <DialogDescription>
              Perubahan yang disimpan akan langsung tercermin pada bagian Program Unggulan di
              landing page.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
            {/* Form Fields */}
            <div className="space-y-4 lg:col-span-7">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    Judul Program *
                  </label>
                  <Input
                    value={form.title}
                    onChange={(e) => updateTitle(e.target.value)}
                    placeholder="Contoh: Artificial Intelligence"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    Slug URL
                  </label>
                  <Input
                    value={form.slug}
                    onChange={(e) => updateSlug(e.target.value)}
                    placeholder="artificial-intelligence"
                  />
                </div>
              </div>

              {/* Icon Picker */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  Ikon Program
                </label>
                <div className="grid grid-cols-8 gap-1.5 rounded border border-[var(--border-subtle)] p-2">
                  {PROGRAM_ICON_OPTIONS.map((iconName) => {
                    const IconOpt = resolveProgramIcon(iconName);
                    const selected = form.icon === iconName;
                    return (
                      <button
                        key={iconName}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, icon: iconName }))}
                        className={cn(
                          "flex h-9 w-full items-center justify-center rounded border transition-colors",
                          selected
                            ? "border-[#1688D4] bg-[#1688D4]/10 text-[#1688D4]"
                            : "border-transparent text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800",
                        )}
                        title={iconName}
                        aria-label={`Pilih ikon ${iconName}`}
                      >
                        <IconOpt className="h-4 w-4" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Colors */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    Warna Ikon &amp; Tombol
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/.test(form.accent_color) ? form.accent_color : "#142D6B"}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          accent_color: e.target.value.toUpperCase(),
                        }))
                      }
                      className="h-9 w-11 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0.5"
                    />
                    <Input
                      value={form.accent_color}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, accent_color: e.target.value }))
                      }
                      placeholder="#142D6B"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {PROGRAM_COLOR_PRESETS.map((c) => (
                      <button
                        key={`accent-${c.value}`}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, accent_color: c.value }))
                        }
                        className="h-5 w-5 rounded-sm border border-slate-200 transition-transform hover:scale-110"
                        style={{ backgroundColor: c.value }}
                        title={c.label}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    Warna Tanda Centang
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={/^#[0-9A-Fa-f]{6}$/.test(form.check_color) ? form.check_color : "#D95F18"}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          check_color: e.target.value.toUpperCase(),
                        }))
                      }
                      className="h-9 w-11 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0.5"
                    />
                    <Input
                      value={form.check_color}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, check_color: e.target.value }))
                      }
                      placeholder="#D95F18"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {PROGRAM_COLOR_PRESETS.map((c) => (
                      <button
                        key={`check-${c.value}`}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, check_color: c.value }))
                        }
                        className="h-5 w-5 rounded-sm border border-slate-200 transition-transform hover:scale-110"
                        style={{ backgroundColor: c.value }}
                        title={c.label}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Dynamic Syllabus Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    Poin Materi ({form.items.length}/12) *
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={form.items.length >= 12}
                    onClick={addItem}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Poin
                  </Button>
                </div>
                <div className="space-y-2">
                  {form.items.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input
                        value={item}
                        onChange={(e) => updateItem(idx, e.target.value)}
                        placeholder={`Poin materi #${idx + 1}`}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => removeItem(idx)}
                        aria-label={`Hapus poin ${idx + 1}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              {/* CTA & Order */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    Label Tombol CTA
                  </label>
                  <Input
                    value={form.cta_label}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, cta_label: e.target.value }))
                    }
                    placeholder="Pilih Program"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    Urutan Tampil
                  </label>
                  <Input
                    type="number"
                    value={form.sort_order}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        sort_order: Number(e.target.value || 0),
                      }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  Link Tombol CTA
                </label>
                <Input
                  value={form.cta_href}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      cta_href: e.target.value,
                      hrefTouched: true,
                    }))
                  }
                  placeholder="/register?program=artificial-intelligence"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-sm text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, is_active: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#1688D4]"
                />
                <span>Tampilkan program ini di landing page</span>
              </label>
            </div>

            {/* Live Card Preview */}
            <div className="space-y-3 lg:col-span-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Pratinjau Kartu
              </div>
              <div className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[#F4F7FA] p-6">
                <div className="mx-auto flex max-w-[280px] flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                  <div
                    className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-xl text-white shadow-xs"
                    style={{
                      backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(form.accent_color)
                        ? form.accent_color
                        : "#142D6B",
                    }}
                  >
                    <PreviewIcon className="h-6 w-6" strokeWidth={2} />
                  </div>

                  <h3 className="text-lg font-bold tracking-tight text-[#0B2857]">
                    {form.title.trim() || "Nama Program"}
                  </h3>

                  <ul className="mt-4 mb-6 flex-1 space-y-2.5 text-[13px] leading-snug text-slate-600">
                    {(form.items.filter((s) => s.trim()).length > 0
                      ? form.items.filter((s) => s.trim())
                      : ["Poin materi pertama", "Poin materi kedua"]
                    ).map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check
                          className="mt-0.5 h-3.5 w-3.5 shrink-0"
                          style={{
                            color: /^#[0-9A-Fa-f]{6}$/.test(form.check_color)
                              ? form.check_color
                              : "#D95F18",
                          }}
                          strokeWidth={2.5}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <div
                    className="inline-flex h-10 w-full items-center justify-center rounded-lg border bg-white px-4 text-xs font-semibold"
                    style={{
                      borderColor: /^#[0-9A-Fa-f]{6}$/.test(form.accent_color)
                        ? form.accent_color
                        : "#142D6B",
                      color: /^#[0-9A-Fa-f]{6}$/.test(form.accent_color)
                        ? form.accent_color
                        : "#142D6B",
                    }}
                  >
                    {form.cta_label.trim() || "Pilih Program"}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFormOpen(false)}
                  disabled={isSaving}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving
                    ? "Menyimpan..."
                    : editing
                      ? "Simpan Perubahan"
                      : "Tambah Program"}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Program Unggulan?</DialogTitle>
            <DialogDescription>
              Program <strong>{deleteTarget?.title}</strong> akan dihapus permanen dari
              database dan tidak lagi tampil di landing page.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
            >
              Batal
            </Button>
            <Button
              type="button"
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Menghapus..." : "Hapus Permanen"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
