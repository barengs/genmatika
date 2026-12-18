"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Edit3,
  Grid3X3,
  Layers,
  Loader2,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { useAppSelector } from "@/store";
import {
  useCreateRbacMenuMutation,
  useCreateRbacRoleMutation,
  useDeleteRbacMenuMutation,
  useDeleteRbacRoleMutation,
  useGetRbacMatrixQuery,
  useUpdateRbacMenuMutation,
  useUpdateRbacRoleMutation,
  useUpdateRoleMatrixMutation,
} from "@/store/api/baseApi";
import type { RbacMenu, RbacRole, RoleMenuPermission, WorkspaceKey } from "@/lib/types";
import { MENU_ICON_OPTIONS, resolveMenuIcon } from "@/lib/menu-icons";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";

type TabKey = "matrix" | "menus" | "roles";
type CrudField = "can_create" | "can_read" | "can_update" | "can_delete";
type WorkspaceFilter = "all" | WorkspaceKey;

const WORKSPACE_LABELS: Record<WorkspaceKey, string> = {
  admin: "Backoffice",
  school: "Sekolah",
  portal: "Portal",
};

interface CrudFlags {
  can_create: boolean;
  can_read: boolean;
  can_update: boolean;
  can_delete: boolean;
}

const EMPTY_CRUD: CrudFlags = {
  can_create: false,
  can_read: false,
  can_update: false,
  can_delete: false,
};

const GROUP_OPTIONS = [
  "RINGKASAN",
  "MANAJEMEN KONTEN",
  "EVALUASI & TALENTA",
  "ORGANISASI & RBAC",
  "SISTEM & AI",
  "OPERASIONAL SEKOLAH",
  "AKADEMIK",
  "BELAJAR",
  "EKSPLORASI",
  "MENU UTAMA",
];

export default function RbacMatrixPage() {
  const user = useAppSelector((s) => s.auth.user);
  const roles = user?.roles ?? [];
  const isSuperAdmin = roles.includes("super_admin");
  const canViewRbac = isSuperAdmin || roles.includes("admin");

  const [tab, setTab] = useState<TabKey>("matrix");
  const [workspaceFilter, setWorkspaceFilter] = useState<WorkspaceFilter>("all");
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [draftPerms, setDraftPerms] = useState<Record<string, CrudFlags>>({});
  const [dirty, setDirty] = useState(false);
  const [showOverview, setShowOverview] = useState(false);
  const [menuSearch, setMenuSearch] = useState("");

  // Menu dialog state
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<RbacMenu | null>(null);
  const [menuForm, setMenuForm] = useState({
    code: "",
    label: "",
    href: "",
    icon: "Circle",
    workspace: "admin" as WorkspaceKey,
    group_name: "MANAJEMEN KONTEN",
    badge: "",
    sort_order: 100,
    is_external: false,
    is_active: true,
  });

  // Role dialog state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RbacRole | null>(null);
  const [roleForm, setRoleForm] = useState({
    code: "",
    name: "",
    description: "",
  });

  const {
    data: matrixRes,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetRbacMatrixQuery(undefined, { skip: !canViewRbac });

  const [updateRoleMatrix, { isLoading: savingMatrix }] = useUpdateRoleMatrixMutation();
  const [createMenu, { isLoading: creatingMenu }] = useCreateRbacMenuMutation();
  const [updateMenu, { isLoading: updatingMenu }] = useUpdateRbacMenuMutation();
  const [deleteMenu, { isLoading: deletingMenu }] = useDeleteRbacMenuMutation();
  const [createRole, { isLoading: creatingRole }] = useCreateRbacRoleMutation();
  const [updateRole, { isLoading: updatingRole }] = useUpdateRbacRoleMutation();
  const [deleteRole, { isLoading: deletingRole }] = useDeleteRbacRoleMutation();

  const matrixRoles = matrixRes?.data?.roles ?? [];
  const matrixMenus = matrixRes?.data?.menus ?? [];
  const matrixPermissions = matrixRes?.data?.permissions ?? [];

  useEffect(() => {
    if (isError) {
      notify.error(getApiErrorMessage(error, "Gagal memuat data matrix RBAC."));
    }
  }, [isError, error]);

  // Pilih role pertama otomatis saat data tersedia
  useEffect(() => {
    if (!selectedRoleId && matrixRoles.length > 0) {
      setSelectedRoleId(matrixRoles[0].id);
    }
  }, [matrixRoles, selectedRoleId]);

  const permissionLookup = useMemo(() => {
    const map = new Map<string, RoleMenuPermission>();
    for (const p of matrixPermissions) {
      map.set(`${p.role_id}:${p.menu_id}`, p);
    }
    return map;
  }, [matrixPermissions]);

  // Sinkronkan draft saat role atau data server berubah
  useEffect(() => {
    if (!selectedRoleId) return;
    const next: Record<string, CrudFlags> = {};
    for (const menu of matrixMenus) {
      const existing = permissionLookup.get(`${selectedRoleId}:${menu.id}`);
      next[menu.id] = existing
        ? {
            can_create: existing.can_create,
            can_read: existing.can_read,
            can_update: existing.can_update,
            can_delete: existing.can_delete,
          }
        : { ...EMPTY_CRUD };
    }
    setDraftPerms(next);
    setDirty(false);
  }, [selectedRoleId, matrixMenus, permissionLookup]);

  const selectedRole = useMemo(
    () => matrixRoles.find((r) => r.id === selectedRoleId) ?? null,
    [matrixRoles, selectedRoleId],
  );

  const visibleMatrixMenus = useMemo(() => {
    if (workspaceFilter === "all") return matrixMenus;
    return matrixMenus.filter((m) => m.workspace === workspaceFilter);
  }, [matrixMenus, workspaceFilter]);

  const filteredMenus = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return visibleMatrixMenus.filter((m) => {
      if (!q) return true;
      return (
        m.label.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.href.toLowerCase().includes(q) ||
        m.group_name.toLowerCase().includes(q)
      );
    });
  }, [visibleMatrixMenus, menuSearch]);

  const toggleCell = (menuId: string, field: CrudField) => {
    if (!isSuperAdmin) return;
    setDraftPerms((prev) => {
      const current = prev[menuId] ?? { ...EMPTY_CRUD };
      const nextVal = !current[field];
      let updated: CrudFlags = { ...current, [field]: nextVal };

      // Jika mengaktifkan C/U/D, otomatis aktifkan Read agar menu dapat diakses
      if (field !== "can_read" && nextVal) {
        updated.can_read = true;
      }
      // Jika menonaktifkan Read, nonaktifkan pula C/U/D pada baris tersebut
      if (field === "can_read" && !nextVal) {
        updated = { ...EMPTY_CRUD };
      }
      return { ...prev, [menuId]: updated };
    });
    setDirty(true);
  };

  const toggleRowAll = (menuId: string) => {
    if (!isSuperAdmin) return;
    setDraftPerms((prev) => {
      const current = prev[menuId] ?? { ...EMPTY_CRUD };
      const allOn =
        current.can_create && current.can_read && current.can_update && current.can_delete;
      const next: CrudFlags = allOn
        ? { ...EMPTY_CRUD }
        : { can_create: true, can_read: true, can_update: true, can_delete: true };
      return { ...prev, [menuId]: next };
    });
    setDirty(true);
  };

  const toggleColumnAll = (field: CrudField) => {
    if (!isSuperAdmin) return;
    const allChecked =
      visibleMatrixMenus.length > 0 &&
      visibleMatrixMenus.every((m) => Boolean(draftPerms[m.id]?.[field]));
    setDraftPerms((prev) => {
      const copy: Record<string, CrudFlags> = { ...prev };
      for (const m of visibleMatrixMenus) {
        const current = copy[m.id] ?? { ...EMPTY_CRUD };
        if (field === "can_read" && allChecked) {
          copy[m.id] = { ...EMPTY_CRUD };
        } else if (field !== "can_read" && !allChecked) {
          copy[m.id] = { ...current, [field]: true, can_read: true };
        } else {
          copy[m.id] = { ...current, [field]: !allChecked };
        }
      }
      return copy;
    });
    setDirty(true);
  };

  const handleSaveMatrix = async () => {
    if (!selectedRole || !isSuperAdmin) return;
    try {
      const permissions = matrixMenus.map((m) => ({
        menu_id: m.id,
        ...(draftPerms[m.id] ?? EMPTY_CRUD),
      }));
      await updateRoleMatrix({
        roleId: selectedRole.id,
        body: { permissions },
      }).unwrap();
      setDirty(false);
      notify.success(`Matrix izin CRUD untuk peran "${selectedRole.name}" berhasil disimpan.`);
    } catch (err) {
      notify.error(err, "Gagal menyimpan matrix izin peran.");
    }
  };

  const openCreateMenu = () => {
    setEditingMenu(null);
    const defaultWs: WorkspaceKey = workspaceFilter === "all" ? "admin" : workspaceFilter;
    setMenuForm({
      code: "",
      label: "",
      href: defaultWs === "admin" ? "/admin/" : defaultWs === "school" ? "/school/" : "/portal/",
      icon: "Circle",
      workspace: defaultWs,
      group_name: defaultWs === "admin" ? "MANAJEMEN KONTEN" : defaultWs === "school" ? "OPERASIONAL SEKOLAH" : "BELAJAR",
      badge: "",
      sort_order: (matrixMenus.length + 1) * 10,
      is_external: false,
      is_active: true,
    });
    setMenuModalOpen(true);
  };

  const openEditMenu = (menu: RbacMenu) => {
    setEditingMenu(menu);
    setMenuForm({
      code: menu.code,
      label: menu.label,
      href: menu.href,
      icon: menu.icon,
      workspace: menu.workspace,
      group_name: menu.group_name,
      badge: menu.badge ?? "",
      sort_order: menu.sort_order,
      is_external: menu.is_external,
      is_active: menu.is_active,
    });
    setMenuModalOpen(true);
  };

  const handleSubmitMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!menuForm.code.trim() || !menuForm.label.trim() || !menuForm.href.trim()) {
      notify.warning("Kode, nama menu, dan rute wajib diisi.");
      return;
    }
    const payload = {
      code: menuForm.code.trim().toLowerCase(),
      label: menuForm.label.trim(),
      href: menuForm.href.trim(),
      icon: menuForm.icon,
      workspace: menuForm.workspace,
      group_name: menuForm.group_name.trim().toUpperCase() || "MENU UTAMA",
      badge: menuForm.badge.trim() || null,
      sort_order: Number(menuForm.sort_order) || 0,
      is_external: menuForm.is_external,
      is_active: menuForm.is_active,
    };

    try {
      if (editingMenu) {
        await updateMenu({ id: editingMenu.id, body: payload }).unwrap();
        notify.success(`Menu "${payload.label}" berhasil diperbarui.`);
      } else {
        await createMenu(payload).unwrap();
        notify.success(`Menu baru "${payload.label}" berhasil ditambahkan ke database.`);
      }
      setMenuModalOpen(false);
    } catch (err) {
      notify.error(err, "Gagal menyimpan data menu.");
    }
  };

  const handleDeleteMenu = async (menu: RbacMenu) => {
    try {
      await deleteMenu(menu.id).unwrap();
      notify.success(`Menu "${menu.label}" berhasil dihapus.`);
    } catch (err) {
      notify.error(err, "Gagal menghapus menu.");
    }
  };

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleForm({ code: "", name: "", description: "" });
    setRoleModalOpen(true);
  };

  const openEditRole = (role: RbacRole) => {
    setEditingRole(role);
    setRoleForm({ code: role.code, name: role.name, description: role.description });
    setRoleModalOpen(true);
  };

  const handleSubmitRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleForm.name.trim() || (!editingRole && !roleForm.code.trim())) {
      notify.warning("Kode dan nama peran wajib diisi.");
      return;
    }
    try {
      if (editingRole) {
        await updateRole({
          id: editingRole.id,
          body: {
            name: roleForm.name.trim(),
            description: roleForm.description.trim(),
          },
        }).unwrap();
        notify.success(`Peran "${roleForm.name.trim()}" berhasil diperbarui.`);
      } else {
        const created = await createRole({
          code: roleForm.code.trim().toLowerCase(),
          name: roleForm.name.trim(),
          description: roleForm.description.trim(),
        }).unwrap();
        notify.success(`Peran baru "${created.data.name}" berhasil dibuat.`);
        setSelectedRoleId(created.data.id);
      }
      setRoleModalOpen(false);
    } catch (err) {
      notify.error(err, "Gagal menyimpan peran.");
    }
  };

  const handleDeleteRole = async (role: RbacRole) => {
    try {
      await deleteRole(role.id).unwrap();
      notify.success(`Peran "${role.name}" berhasil dihapus.`);
      if (selectedRoleId === role.id) {
        setSelectedRoleId("");
      }
    } catch (err) {
      notify.error(err, "Gagal menghapus peran.");
    }
  };

  if (!canViewRbac) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Matrix Role & Menu (RBAC)"
          subtitle="Pengelolaan hak akses menu dan izin CRUD berbasis peran."
          breadcrumbs={[{ label: "GENMATIKA", href: "/dashboard" }, { label: "Matrix RBAC" }]}
        />
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="mb-3 h-8 w-8 text-[var(--text-muted)]" />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Akses Terbatas untuk Administrator
            </h2>
            <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">
              Halaman pengelolaan menu database dan matrix izin CRUD hanya dapat diakses oleh Admin
              atau Super Admin.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Matrix Role & Menu (RBAC)"
        subtitle="Simpan menu ke database dan petakan izin Create, Read, Update, serta Delete per peran."
        breadcrumbs={[
          { label: "GENMATIKA", href: "/dashboard" },
          { label: "Pengguna & RBAC", href: "/users" },
          { label: "Matrix Role & Menu" },
        ]}
        actions={
          !isSuperAdmin ? (
            <Badge variant="outline">Mode Lihat Saja</Badge>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={openCreateRole}>
                <Plus className="h-3.5 w-3.5" />
                Peran Baru
              </Button>
              <Button variant="default" size="sm" onClick={openCreateMenu}>
                <Plus className="h-3.5 w-3.5" />
                Menu Baru
              </Button>
            </div>
          )
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            { key: "matrix" as const, label: "Role Matrix Menu (CRUD)", icon: Grid3X3 },
            { key: "menus" as const, label: `Manajemen Menu (${matrixMenus.length})`, icon: Layers },
            { key: "roles" as const, label: `Manajemen Peran (${matrixRoles.length})`, icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "border-[#0B2857] bg-[#0B2857] text-white"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {(tab === "matrix" || tab === "menus") && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={workspaceFilter}
              onChange={(e) => setWorkspaceFilter(e.target.value as WorkspaceFilter)}
              aria-label="Filter workspace"
              className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="all">Semua Workspace</option>
              <option value="admin">Backoffice Pusat (admin)</option>
              <option value="school">Workspace Sekolah (school)</option>
              <option value="portal">Portal Peserta (portal)</option>
            </select>
            {tab === "matrix" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowOverview((v) => !v)}
              >
                {showOverview ? "Tampilan Editor Per Peran" : "Ringkasan Semua Peran"}
              </Button>
            )}
          </div>
        )}
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="space-y-3 py-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </CardContent>
        </Card>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm font-semibold text-[#DC2626]">
              Gagal memuat konfigurasi RBAC.
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Muat Ulang
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* TAB 1: ROLE MATRIX MENU */}
          {tab === "matrix" && !showOverview && (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Role Selector Panel */}
              <Card className="lg:col-span-4">
                <CardHeader>
                  <CardTitle className="text-sm">Pilih Peran (Role)</CardTitle>
                  <Badge variant="outline">{matrixRoles.length} peran</Badge>
                </CardHeader>
                <CardContent className="space-y-1.5 p-3">
                  {matrixRoles.map((r) => {
                    const active = r.id === selectedRoleId;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRoleId(r.id)}
                        className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? "border-[#0B2857] bg-[#0B2857] text-white"
                            : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{r.name}</div>
                          <div
                            className={`mt-0.5 font-mono text-[10px] ${
                              active ? "text-slate-300" : "text-[var(--text-muted)]"
                            }`}
                          >
                            {r.code}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1 text-[10px]">
                          <span
                            className={`rounded-sm px-1.5 py-0.5 font-medium ${
                              active
                                ? "bg-white/15 text-white"
                                : "bg-slate-100 text-[var(--text-secondary)] dark:bg-slate-800"
                            }`}
                          >
                            {r.menu_count} menu
                          </span>
                          <span className={active ? "text-slate-300" : "text-[var(--text-muted)]"}>
                            {r.user_count} user
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </CardContent>
              </Card>

              {/* CRUD Permission Matrix Table for Selected Role */}
              <Card className="lg:col-span-8">
                <CardHeader className="flex-wrap">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <ShieldCheck className="h-4 w-4 text-[#0B2857] dark:text-sky-300" />
                      {selectedRole ? `Matrix Menu — ${selectedRole.name}` : "Pilih Peran"}
                    </CardTitle>
                    {selectedRole && (
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {selectedRole.description || `Kode peran: ${selectedRole.code}`}
                      </p>
                    )}
                  </div>
                  {isSuperAdmin && selectedRole && (
                    <div className="flex items-center gap-2">
                      {dirty && <Badge variant="warning">Belum disimpan</Badge>}
                      <Button
                        variant="cta"
                        size="sm"
                        disabled={!dirty || savingMatrix}
                        onClick={handleSaveMatrix}
                      >
                        {savingMatrix ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        Simpan Matrix
                      </Button>
                    </div>
                  )}
                </CardHeader>

                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-[var(--border-subtle)] bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] dark:bg-slate-900/60">
                        <tr>
                          <th className="px-4 py-3">Menu</th>
                          <th className="px-3 py-3 text-center">
                            <button
                              type="button"
                              disabled={!isSuperAdmin}
                              onClick={() => toggleColumnAll("can_create")}
                              className="cursor-pointer hover:text-[var(--text-primary)] disabled:cursor-default"
                              title="Pilih / hapus semua Create"
                            >
                              Create
                            </button>
                          </th>
                          <th className="px-3 py-3 text-center">
                            <button
                              type="button"
                              disabled={!isSuperAdmin}
                              onClick={() => toggleColumnAll("can_read")}
                              className="cursor-pointer hover:text-[var(--text-primary)] disabled:cursor-default"
                              title="Pilih / hapus semua Read"
                            >
                              Read
                            </button>
                          </th>
                          <th className="px-3 py-3 text-center">
                            <button
                              type="button"
                              disabled={!isSuperAdmin}
                              onClick={() => toggleColumnAll("can_update")}
                              className="cursor-pointer hover:text-[var(--text-primary)] disabled:cursor-default"
                              title="Pilih / hapus semua Update"
                            >
                              Update
                            </button>
                          </th>
                          <th className="px-3 py-3 text-center">
                            <button
                              type="button"
                              disabled={!isSuperAdmin}
                              onClick={() => toggleColumnAll("can_delete")}
                              className="cursor-pointer hover:text-[var(--text-primary)] disabled:cursor-default"
                              title="Pilih / hapus semua Delete"
                            >
                              Delete
                            </button>
                          </th>
                          {isSuperAdmin && <th className="px-3 py-3 text-right">Penuh</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {visibleMatrixMenus.map((menu) => {
                          const Icon = resolveMenuIcon(menu.icon);
                          const flags = draftPerms[menu.id] ?? EMPTY_CRUD;
                          const allChecked =
                            flags.can_create &&
                            flags.can_read &&
                            flags.can_update &&
                            flags.can_delete;
                          const lockedCell =
                            selectedRole?.code === "super_admin" && menu.code === "rbac";

                          return (
                            <tr
                              key={menu.id}
                              className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                            >
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-2.5">
                                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-slate-50 text-[var(--text-secondary)] dark:bg-slate-800">
                                    <Icon className="h-3.5 w-3.5" />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                                      <span className="truncate">{menu.label}</span>
                                      <Badge variant="outline" className="text-[10px]">
                                        {WORKSPACE_LABELS[menu.workspace]}
                                      </Badge>
                                      {!menu.is_active && (
                                        <Badge variant="outline" className="text-[10px]">
                                          Nonaktif
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-[var(--text-muted)]">
                                      {menu.group_name} ·{" "}
                                      <span className="font-mono">{menu.href}</span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                              {(
                                [
                                  "can_create",
                                  "can_read",
                                  "can_update",
                                  "can_delete",
                                ] as CrudField[]
                              ).map((field) => (
                                <td key={field} className="px-3 py-2.5 text-center">
                                  <input
                                    type="checkbox"
                                    checked={flags[field]}
                                    disabled={!isSuperAdmin || lockedCell}
                                    onChange={() => toggleCell(menu.id, field)}
                                    aria-label={`${menu.label} ${field}`}
                                    className="h-4 w-4 cursor-pointer rounded-sm border-slate-300 accent-[#0B2857] disabled:cursor-not-allowed disabled:opacity-50"
                                  />
                                </td>
                              ))}
                              {isSuperAdmin && (
                                <td className="px-3 py-2.5 text-right">
                                  <button
                                    type="button"
                                    disabled={lockedCell}
                                    onClick={() => toggleRowAll(menu.id)}
                                    className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[10px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                      allChecked
                                        ? "border-[#0B2857] bg-[#0B2857] text-white"
                                        : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
                                    }`}
                                  >
                                    {allChecked && <Check className="h-3 w-3" />}
                                    CRUD
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* TAB 1 ALT: CROSS-ROLE OVERVIEW MATRIX */}
          {tab === "matrix" && showOverview && (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle className="text-base">Ringkasan Matrix Seluruh Peran × Menu</CardTitle>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    C = Create · R = Read · U = Update · D = Delete. Klik peran untuk menyunting.
                  </p>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-[var(--border-subtle)] bg-slate-50 text-[11px] font-semibold text-[var(--text-muted)] dark:bg-slate-900/60">
                      <tr>
                        <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 dark:bg-slate-900">
                          Menu
                        </th>
                        {matrixRoles.map((r) => (
                          <th key={r.id} className="whitespace-nowrap px-3 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRoleId(r.id);
                                setShowOverview(false);
                              }}
                              className="cursor-pointer font-semibold text-[var(--text-primary)] hover:underline"
                            >
                              {r.name}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {visibleMatrixMenus.map((m) => (
                        <tr key={m.id}>
                          <td className="sticky left-0 z-10 bg-[var(--bg-card)] px-4 py-2.5 font-medium text-[var(--text-primary)]">
                            {m.label}
                          </td>
                          {matrixRoles.map((r) => {
                            const p = permissionLookup.get(`${r.id}:${m.id}`);
                            const letters = [
                              p?.can_create ? "C" : null,
                              p?.can_read ? "R" : null,
                              p?.can_update ? "U" : null,
                              p?.can_delete ? "D" : null,
                            ]
                              .filter(Boolean)
                              .join(" ");
                            return (
                              <td key={r.id} className="px-3 py-2.5 text-center font-mono text-[11px]">
                                {letters ? (
                                  <span className="inline-block rounded-sm border border-[var(--border-subtle)] bg-slate-50 px-1.5 py-0.5 font-semibold text-[var(--text-primary)] dark:bg-slate-800">
                                    {letters}
                                  </span>
                                ) : (
                                  <span className="text-[var(--text-muted)]">—</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* TAB 2: MANAJEMEN MENU DATABASE */}
          {tab === "menus" && (
            <Card>
              <CardHeader className="flex-wrap">
                <div>
                  <CardTitle className="text-base">Daftar Menu Tersimpan di Database</CardTitle>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Perubahan menu di sini langsung memperbarui sidebar dan matrix izin.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Cari nama, kode, atau rute..."
                    className="h-9 w-56 text-xs"
                  />
                  {isSuperAdmin && (
                    <Button variant="cta" size="sm" onClick={openCreateMenu}>
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Menu
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-[var(--border-subtle)] bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] dark:bg-slate-900/60">
                      <tr>
                        <th className="px-4 py-3">Urutan</th>
                        <th className="px-4 py-3">Menu</th>
                        <th className="px-4 py-3">Workspace</th>
                        <th className="px-4 py-3">Kode</th>
                        <th className="px-4 py-3">Rute</th>
                        <th className="px-4 py-3">Grup</th>
                        <th className="px-4 py-3">Status</th>
                        {isSuperAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {filteredMenus.map((menu) => {
                        const Icon = resolveMenuIcon(menu.icon);
                        const isCore =
                          menu.code === "dashboard" ||
                          menu.code === "rbac" ||
                          menu.code === "admin_dashboard" ||
                          menu.code === "school_dashboard";
                        return (
                          <tr
                            key={menu.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">
                              {menu.sort_order}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                <Icon className="h-4 w-4 text-[var(--text-secondary)]" />
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {menu.label}
                                </span>
                                {menu.badge && <Badge variant="orange">{menu.badge}</Badge>}
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge variant="outline">{WORKSPACE_LABELS[menu.workspace]}</Badge>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                              {menu.code}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                              {menu.href}
                            </td>
                            <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                              {menu.group_name}
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge variant={menu.is_active ? "success" : "outline"}>
                                {menu.is_active ? "Aktif" : "Nonaktif"}
                              </Badge>
                            </td>
                            {isSuperAdmin && (
                              <td className="px-4 py-2.5 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openEditMenu(menu)}
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    Edit
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    disabled={isCore || deletingMenu}
                                    onClick={() => handleDeleteMenu(menu)}
                                    title={
                                      isCore
                                        ? "Menu inti sistem tidak dapat dihapus"
                                        : "Hapus menu"
                                    }
                                    className="text-[#DC2626] hover:text-[#DC2626]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* TAB 3: MANAJEMEN PERAN */}
          {tab === "roles" && (
            <Card>
              <CardHeader className="flex-wrap">
                <div>
                  <CardTitle className="text-base">Daftar Peran (Role) Sistem & Kustom</CardTitle>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Peran bawaan sistem dilindungi dari penghapusan. Anda dapat menambah peran kustom
                    dan mengatur matrix menunya.
                  </p>
                </div>
                {isSuperAdmin && (
                  <Button variant="cta" size="sm" onClick={openCreateRole}>
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Peran
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-[var(--border-subtle)] bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] dark:bg-slate-900/60">
                      <tr>
                        <th className="px-4 py-3">Peran</th>
                        <th className="px-4 py-3">Kode</th>
                        <th className="px-4 py-3">Deskripsi</th>
                        <th className="px-4 py-3 text-center">Pengguna</th>
                        <th className="px-4 py-3 text-center">Menu Aktif</th>
                        {isSuperAdmin && <th className="px-4 py-3 text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {matrixRoles.map((role) => (
                        <tr
                          key={role.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[var(--text-primary)]">
                                {role.name}
                              </span>
                              {role.is_system && <Badge variant="outline">Sistem</Badge>}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                            {role.code}
                          </td>
                          <td className="max-w-md px-4 py-3 text-[var(--text-muted)]">
                            {role.description || "—"}
                          </td>
                          <td className="px-4 py-3 text-center font-semibold text-[var(--text-primary)]">
                            {role.user_count}
                          </td>
                          <td className="px-4 py-3 text-center font-semibold text-[var(--text-primary)]">
                            {role.menu_count}
                          </td>
                          {isSuperAdmin && (
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedRoleId(role.id);
                                    setShowOverview(false);
                                    setTab("matrix");
                                  }}
                                >
                                  Matrix
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openEditRole(role)}
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={role.is_system || deletingRole}
                                  onClick={() => handleDeleteRole(role)}
                                  title={
                                    role.is_system
                                      ? "Peran bawaan sistem tidak dapat dihapus"
                                      : "Hapus peran"
                                  }
                                  className="text-[#DC2626] hover:text-[#DC2626]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Modal Tambah / Edit Menu */}
      <Dialog open={menuModalOpen} onOpenChange={setMenuModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingMenu ? "Edit Menu" : "Tambah Menu Baru"}</DialogTitle>
            <DialogDescription>
              Menu tersimpan di database dan dapat langsung dipetakan pada Role Matrix Menu.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitMenu} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Kode Menu</label>
                <Input
                  value={menuForm.code}
                  onChange={(e) => setMenuForm((s) => ({ ...s, code: e.target.value }))}
                  placeholder="misal: reports"
                  disabled={editingMenu?.code === "dashboard" || editingMenu?.code === "rbac"}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Nama Tampilan</label>
                <Input
                  value={menuForm.label}
                  onChange={(e) => setMenuForm((s) => ({ ...s, label: e.target.value }))}
                  placeholder="misal: Laporan Nasional"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Workspace</label>
                <select
                  value={menuForm.workspace}
                  onChange={(e) =>
                    setMenuForm((s) => ({ ...s, workspace: e.target.value as WorkspaceKey }))
                  }
                  className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="admin">Backoffice Pusat (admin)</option>
                  <option value="school">Workspace Sekolah (school)</option>
                  <option value="portal">Portal Peserta (portal)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Ikon</label>
                <select
                  value={menuForm.icon}
                  onChange={(e) => setMenuForm((s) => ({ ...s, icon: e.target.value }))}
                  className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
                >
                  {MENU_ICON_OPTIONS.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Rute (Href)</label>
              <Input
                value={menuForm.href}
                onChange={(e) => setMenuForm((s) => ({ ...s, href: e.target.value }))}
                placeholder="/admin/reports"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">Grup Navigasi</label>
                <select
                  value={menuForm.group_name}
                  onChange={(e) => setMenuForm((s) => ({ ...s, group_name: e.target.value }))}
                  className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
                >
                  {GROUP_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Urutan</label>
                <Input
                  type="number"
                  value={menuForm.sort_order}
                  onChange={(e) =>
                    setMenuForm((s) => ({ ...s, sort_order: Number(e.target.value) || 0 }))
                  }
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Badge (Opsional)</label>
              <Input
                value={menuForm.badge}
                onChange={(e) => setMenuForm((s) => ({ ...s, badge: e.target.value }))}
                placeholder="misal: NEW, CBT, AI"
              />
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={menuForm.is_active}
                  onChange={(e) => setMenuForm((s) => ({ ...s, is_active: e.target.checked }))}
                  className="h-4 w-4 rounded-sm accent-[#0B2857]"
                />
                <span>Menu Aktif</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={menuForm.is_external}
                  onChange={(e) => setMenuForm((s) => ({ ...s, is_external: e.target.checked }))}
                  className="h-4 w-4 rounded-sm accent-[#0B2857]"
                />
                <span>Tautan Eksternal (Tab Baru)</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
              <Button type="button" variant="outline" onClick={() => setMenuModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="cta" disabled={creatingMenu || updatingMenu}>
                {(creatingMenu || updatingMenu) && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingMenu ? "Simpan Perubahan" : "Simpan Menu"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Tambah / Edit Peran */}
      <Dialog open={roleModalOpen} onOpenChange={setRoleModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingRole ? "Edit Peran" : "Tambah Peran Baru"}</DialogTitle>
            <DialogDescription>
              Buat peran kustom untuk memetakan hak akses menu CRUD yang spesifik.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitRole} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold">Kode Peran</label>
              <Input
                value={roleForm.code}
                onChange={(e) => setRoleForm((s) => ({ ...s, code: e.target.value }))}
                placeholder="misal: quality_auditor"
                disabled={Boolean(editingRole)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Nama Peran</label>
              <Input
                value={roleForm.name}
                onChange={(e) => setRoleForm((s) => ({ ...s, name: e.target.value }))}
                placeholder="misal: Auditor Mutu"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Deskripsi</label>
              <textarea
                rows={3}
                value={roleForm.description}
                onChange={(e) => setRoleForm((s) => ({ ...s, description: e.target.value }))}
                placeholder="Jelaskan tanggung jawab peran ini..."
                className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#1688D4]"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
              <Button type="button" variant="outline" onClick={() => setRoleModalOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="cta" disabled={creatingRole || updatingRole}>
                {(creatingRole || updatingRole) && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingRole ? "Simpan Perubahan" : "Buat Peran"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
