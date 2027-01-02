"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  LogOut,
  Menu,
  Moon,
  Sun,
  UserCircle2,
  X,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import {
  useGetMyMenusQuery,
  useGetSchoolsQuery,
  useLogoutMutation,
} from "@/store/api/baseApi";
import { clearCredentials } from "@/store/slices/authSlice";
import { ACCESS_TOKEN_STORAGE_KEY } from "@/lib/auth-session";
import { setActiveSchoolId, setMobileDrawerOpen, toggleTheme } from "@/store/slices/uiSlice";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher";
import { PagePlaceholder } from "@/components/ui/page-placeholder";
import { pickActiveSchool } from "@/components/schools/SchoolClassesAndStudentsView";
import { resolveMenuIcon } from "@/lib/menu-icons";
import { resolveAvailableWorkspaces, resolveDefaultWorkspacePath } from "@/lib/workspace";
import { cn, getInitials } from "@/lib/utils";
import { notify } from "@/lib/notify";

function SchoolSidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const activeSchoolId = useAppSelector((s) => s.ui.activeSchoolId);
  const { data: menusRes, isLoading } = useGetMyMenusQuery(undefined, { skip: !user });
  const { data: schoolsRes } = useGetSchoolsQuery({ per_page: 50 }, { skip: !user });

  const schools = schoolsRes?.data ?? [];
  const primarySchool = pickActiveSchool(schools, activeSchoolId);

  const navGroups = useMemo(() => {
    const schoolMenus = (menusRes?.data ?? []).filter((m) => m.workspace === "school");
    const map = new Map<string, typeof schoolMenus>();
    for (const item of schoolMenus) {
      const key = item.group_name || "OPERASIONAL SEKOLAH";
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return Array.from(map.entries()).map(([title, items]) => ({ title, items }));
  }, [menusRes?.data]);

  return (
    <div className="flex h-full flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[var(--text-primary)]">
      <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
        <Link href="/school" onClick={onNavigate} className="flex items-center gap-2.5 overflow-hidden">
          <img src="/images/logo-genmatika.png" alt="Logo GENMATIKA" className="h-8 w-8 object-contain" />
          <div className="min-w-0">
            <div className="font-[family-name:var(--font-poppins)] text-sm font-bold text-[var(--text-primary)]">
              GENMATIKA <span className="text-[#159B79]">SEKOLAH</span>
            </div>
            <div className="truncate text-[10px] text-[var(--text-muted)]">
              Operasional & Akademik
            </div>
          </div>
        </Link>
        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Tutup navigasi"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Active School Scope Indicator */}
      <div className="border-b border-[var(--border-subtle)] bg-slate-50 px-4 py-3 dark:bg-slate-900/50">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <Building2 className="h-3.5 w-3.5 text-[#159B79]" />
          Lingkup Sekolah Aktif
        </div>
        {schools.length > 1 ? (
          <select
            value={primarySchool?.id ?? ""}
            onChange={(e) => dispatch(setActiveSchoolId(e.target.value))}
            aria-label="Pilih lingkup sekolah aktif"
            className="mt-1.5 h-8 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-xs font-bold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#159B79]"
          >
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="mt-1 truncate text-xs font-bold text-[var(--text-primary)]">
            {primarySchool?.name || "Sekolah Mitra GENMATIKA"}
          </div>
        )}
        {primarySchool && (
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            NPSN {primarySchool.npsn} · {primarySchool.city}
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto py-4" aria-label="Navigasi Sekolah">
        {isLoading && navGroups.length === 0 ? (
          <div className="space-y-2 px-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-9 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
        ) : (
          navGroups.map((group) => (
            <div key={group.title}>
              <div className="mb-2 px-4 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                {group.title}
              </div>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = resolveMenuIcon(item.icon);
                  const active =
                    item.href === "/school"
                      ? pathname === "/school"
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <li key={item.code}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-none px-4 py-2.5 text-sm font-medium transition-colors",
                          active
                            ? "bg-[#0B2857] text-white dark:bg-[#1688D4]"
                            : "text-[var(--text-secondary)] hover:bg-slate-100 hover:text-[var(--text-primary)] dark:hover:bg-slate-800",
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.badge && (
                          <Badge variant={active ? "orange" : "outline"} className="text-[10px]">
                            {item.badge}
                          </Badge>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </nav>
    </div>
  );
}

export function SchoolShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isAuthenticated, hydrated, user } = useAppSelector((s) => s.auth);
  const mobileOpen = useAppSelector((s) => s.ui.mobileDrawerOpen);
  const theme = useAppSelector((s) => s.ui.theme);
  const { data: menusRes } = useGetMyMenusQuery(undefined, { skip: !user });
  const [logoutMutation] = useLogoutMutation();

  const canAccessSchool =
    hydrated && isAuthenticated && user
      ? resolveAvailableWorkspaces(user.roles, menusRes?.data).includes("school")
      : false;

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [hydrated, isAuthenticated, router]);

  useEffect(() => {
    if (!hydrated || !isAuthenticated || !user) return;
    if (!canAccessSchool) {
      router.replace(resolveDefaultWorkspacePath(user.roles, menusRes?.data));
    }
  }, [hydrated, isAuthenticated, user, canAccessSchool, menusRes?.data, router]);

  const handleLogout = async () => {
    try {
      await logoutMutation().unwrap();
    } catch {
      // ignore
    }
    localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    dispatch(clearCredentials());
    notify.info("Anda telah keluar dari akun.");
    router.replace("/login");
  };

  return (
    <div className="flex min-h-screen bg-[var(--bg-page)]">
      <aside className="hidden w-[256px] shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SchoolSidebarContent />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => dispatch(setMobileDrawerOpen(false))}
          />
          <aside className="relative z-10 h-full w-[260px]">
            <SchoolSidebarContent onNavigate={() => dispatch(setMobileDrawerOpen(false))} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-topbar)] px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => dispatch(setMobileDrawerOpen(true))}
              className="cursor-pointer rounded p-2 text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Badge variant="success">WORKSPACE SEKOLAH</Badge>
          </div>

          <div className="flex items-center gap-2">
            <WorkspaceSwitcher current="school" />

            <button
              type="button"
              onClick={() => dispatch(toggleTheme())}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Ubah tema"
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-[#FF9418]" /> : <Moon className="h-4 w-4" />}
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex cursor-pointer items-center gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-2.5 py-1.5 text-left hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded bg-[#159B79] text-[11px] font-bold text-white">
                    {user ? getInitials(user.full_name) : "SK"}
                  </div>
                  <div className="hidden sm:block">
                    <div className="max-w-[130px] truncate text-xs font-semibold text-[var(--text-primary)]">
                      {user?.full_name || "Admin Sekolah"}
                    </div>
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">
                      {user?.roles?.[0]?.replace("_", " ") || "Sekolah"}
                    </div>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-2.5 py-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{user?.full_name}</p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">{user?.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/school">
                    <UserCircle2 className="h-4 w-4 text-[#159B79]" />
                    Dashboard Sekolah
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-[#DC2626]">
                  <LogOut className="h-4 w-4" />
                  Keluar Sesi
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6">
          {!hydrated ? (
            <PagePlaceholder variant="dashboard" title="Memverifikasi sesi pengguna..." />
          ) : !isAuthenticated ? (
            <PagePlaceholder variant="dashboard" title="Mengalihkan ke halaman masuk..." />
          ) : !canAccessSchool ? (
            <PagePlaceholder variant="dashboard" title="Mengalihkan ke workspace Anda..." />
          ) : (
            children
          )}
        </main>

        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-3 text-xs text-[var(--text-muted)]">
          <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-2 sm:flex-row">
            <span>© 2026 GENMATIKA — Workspace Operasional Sekolah Mitra</span>
            <span>Isolasi Data Sekolah Aktif (UU PDP)</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
