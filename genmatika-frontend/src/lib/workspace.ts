import type { MyMenuItem, WorkspaceKey } from "@/lib/types";

export interface WorkspaceMeta {
  key: WorkspaceKey;
  label: string;
  shortLabel: string;
  description: string;
  homePath: string;
}

export const WORKSPACES: Record<WorkspaceKey, WorkspaceMeta> = {
  admin: {
    key: "admin",
    label: "Backoffice Pengelola",
    shortLabel: "Backoffice",
    description: "CMS konten, kurikulum, CBT, sekolah mitra, dan RBAC sistem",
    homePath: "/admin",
  },
  school: {
    key: "school",
    label: "Workspace Sekolah",
    shortLabel: "Sekolah",
    description: "Operasional kelas, siswa, mentor, dan ujian lingkup sekolah",
    homePath: "/school",
  },
  portal: {
    key: "portal",
    label: "Portal Peserta",
    shortLabel: "Portal",
    description: "Ruang belajar, ujian CBT, sertifikat, berita, dan karier",
    homePath: "/portal",
  },
};

export const WORKSPACE_ORDER: WorkspaceKey[] = ["admin", "school", "portal"];

const ADMIN_ROLES = new Set([
  "super_admin",
  "admin",
  "content_editor",
  "course_manager",
  "exam_manager",
  "career_advisor",
]);

const SCHOOL_ROLES = new Set(["school_admin", "mentor"]);

export function resolveAvailableWorkspaces(
  roles: string[] = [],
  menus?: MyMenuItem[],
): WorkspaceKey[] {
  if (roles.includes("super_admin")) {
    return ["admin", "school", "portal"];
  }

  if (menus && menus.length > 0) {
    const present = new Set<WorkspaceKey>();
    for (const m of menus) {
      if (m.workspace === "admin" || m.workspace === "school" || m.workspace === "portal") {
        present.add(m.workspace);
      }
    }
    const ordered = WORKSPACE_ORDER.filter((k) => present.has(k));
    if (ordered.length > 0) return ordered;
  }

  const fallback = new Set<WorkspaceKey>();
  for (const r of roles) {
    if (ADMIN_ROLES.has(r)) fallback.add("admin");
    else if (SCHOOL_ROLES.has(r)) fallback.add("school");
    else fallback.add("portal");
  }
  if (fallback.size === 0) fallback.add("portal");
  return WORKSPACE_ORDER.filter((k) => fallback.has(k));
}

export function resolveDefaultWorkspace(
  roles: string[] = [],
  menus?: MyMenuItem[],
): WorkspaceKey {
  const available = resolveAvailableWorkspaces(roles, menus);
  return available[0] ?? "portal";
}

export function resolveDefaultWorkspacePath(
  roles: string[] = [],
  menus?: MyMenuItem[],
): string {
  const key = resolveDefaultWorkspace(roles, menus);
  return WORKSPACES[key].homePath;
}
