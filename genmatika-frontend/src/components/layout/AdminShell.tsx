"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  UserCircle2,
  X,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { useGetMyMenusQuery, useLogoutMutation } from "@/store/api/baseApi";
import { clearCredentials } from "@/store/slices/authSlice";
import {
  setMobileDrawerOpen,
  toggleSidebarCollapsed,
  toggleTheme,
} from "@/store/slices/uiSlice";
import { markAllNotificationsRead } from "@/store/slices/notificationSlice";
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
import { resolveMenuIcon } from "@/lib/menu-icons";
import { resolveAvailableWorkspaces, resolveDefaultWorkspacePath } from "@/lib/workspace";
import { ACCESS_TOKEN_STORAGE_KEY } from "@/lib/auth-session";
import { cn, getInitials } from "@/lib/utils";
import { notify } from "@/lib/notify";

function AdminSidebarContent({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const user = useAppSelector((s) => s.auth.user);
  const { data: menusRes, isLoading } = useGetMyMenusQuery(undefined, { skip: !user });

  const navGroups = useMemo(() => {
    const adminMenus = (menusRes?.data ?? []).filter((m) => m.workspace === "admin");
    const map = new Map<string, typeof adminMenus>();
    for (const item of adminMenus) {
      const key = item.group_name || "MANAJEMEN";
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return Array.from(map.entries()).map(([title, items]) => ({ title, items }));
  }, [menusRes?.data]);

  return (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-[var(--text-primary)]">
      <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
        <Link href="/admin" onClick={onNavigate} className="flex items-center gap-2.5 overflow-hidden">
          <img
            src="/images/logo-genmatika.png"
            alt="Logo GENMATIKA"
            className="h-8 w-8 shrink-0 object-contain"
          />
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-[family-name:var(--font-poppins)] text-sm font-bold tracking-wide text-[var(--text-primary)]">
                GENMATIKA <span className="text-[#1688D4]">CMS</span>
              </div>
              <div className="truncate text-[10px] tracking-wider text-[var(--text-muted)]">
                Backoffice Pengelola Sistem
              </div>
            </div>
          )}
        </Link>
        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-slate-100 hover:text-[var(--text-primary)] dark:hover:bg-slate-800 lg:hidden"
            aria-label="Tutup navigasi"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto py-4" aria-label="Navigasi Backoffice">
        {isLoading && navGroups.length === 0 ? (
          <div className="space-y-2 px-4">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-9 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
        ) : (
          navGroups.map((group) => (
            <div key={group.title}>
              {!collapsed && (
                <div className="mb-2 px-4 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                  {group.title}
                </div>
              )}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = resolveMenuIcon(item.icon);
                  const active =
                    !item.is_external &&
                    (item.href === "/admin"
                      ? pathname === "/admin"
                      : pathname === item.href || pathname.startsWith(`${item.href}/`));

                  const classes = cn(
                    "group flex w-full items-center gap-3 rounded-none px-4 py-2.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-[#0B2857] text-white dark:bg-[#1688D4]"
                      : "text-[var(--text-secondary)] hover:bg-slate-100 hover:text-[var(--text-primary)] dark:hover:bg-slate-800",
                    collapsed && "justify-center px-0",
                  );

                  if (item.is_external) {
                    return (
                      <li key={item.code}>
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noreferrer"
                          className={classes}
                          title={collapsed ? item.label : undefined}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </a>
                      </li>
                    );
                  }

                  return (
                    <li key={item.code}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        className={classes}
                        title={collapsed ? item.label : undefined}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {!collapsed && (
                          <>
                            <span className="flex-1 truncate">{item.label}</span>
                            {item.badge && (
                              <span className="rounded-sm bg-[#FF9418] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                {item.badge}
                              </span>
                            )}
                          </>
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

      {!collapsed && (
        <div className="border-t border-[var(--border-subtle)] p-3">
          <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-center text-[11px] font-medium text-[var(--text-muted)]">
            Console Pengelola Sistem
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isAuthenticated, hydrated, user } = useAppSelector((s) => s.auth);
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed);
  const mobileOpen = useAppSelector((s) => s.ui.mobileDrawerOpen);
  const theme = useAppSelector((s) => s.ui.theme);
  const notifications = useAppSelector((s) => s.notification.items);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const { data: menusRes } = useGetMyMenusQuery(undefined, { skip: !user });
  const [logoutMutation] = useLogoutMutation();

  const canAccessAdmin =
    hydrated && isAuthenticated && user
      ? resolveAvailableWorkspaces(user.roles, menusRes?.data).includes("admin")
      : false;

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [hydrated, isAuthenticated, router]);

  useEffect(() => {
    if (!hydrated || !isAuthenticated || !user) return;
    if (!canAccessAdmin) {
      router.replace(resolveDefaultWorkspacePath(user.roles, menusRes?.data));
    }
  }, [hydrated, isAuthenticated, user, canAccessAdmin, menusRes?.data, router]);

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
      <aside
        className={cn(
          "hidden shrink-0 border-r border-[var(--border-subtle)] transition-all duration-200 lg:block",
          collapsed ? "w-[72px]" : "w-[256px]",
        )}
      >
        <div className="sticky top-0 h-screen">
          <AdminSidebarContent collapsed={collapsed} />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => dispatch(setMobileDrawerOpen(false))}
          />
          <aside className="relative z-10 h-full w-[260px] border-r border-[var(--border-subtle)] shadow-xl">
            <AdminSidebarContent
              collapsed={false}
              onNavigate={() => dispatch(setMobileDrawerOpen(false))}
            />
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
            <button
              type="button"
              onClick={() => dispatch(toggleSidebarCollapsed())}
              className="hidden cursor-pointer rounded p-2 text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 lg:inline-flex"
              aria-label="Toggle sidebar"
            >
              {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
            </button>
            <Badge variant="default" className="hidden sm:inline-flex">
              BACKOFFICE PUSAT
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <WorkspaceSwitcher current="admin" />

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
                  className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Notifikasi"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-sm bg-[#FF9418] text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 p-0">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                  <span className="text-sm font-semibold">Notifikasi</span>
                  <button
                    type="button"
                    onClick={() => {
                      dispatch(markAllNotificationsRead());
                      notify.info("Semua notifikasi ditandai sudah dibaca.");
                    }}
                    className="cursor-pointer text-xs font-medium text-[#1688D4] hover:underline"
                  >
                    Tandai dibaca
                  </button>
                </div>
                <div className="max-h-72 divide-y divide-[var(--border-subtle)] overflow-y-auto">
                  {notifications.map((n) => (
                    <div key={n.id} className={`px-4 py-3 text-xs ${n.read ? "opacity-75" : "bg-slate-50 dark:bg-slate-800/50"}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">{n.title}</span>
                        <Badge variant="outline" className="text-[10px]">{n.module}</Badge>
                      </div>
                      <p className="mt-1 text-[var(--text-muted)]">{n.message}</p>
                    </div>
                  ))}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex cursor-pointer items-center gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-2.5 py-1.5 text-left hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded bg-[#0B2857] text-[11px] font-bold text-white">
                    {user ? getInitials(user.full_name) : "AD"}
                  </div>
                  <div className="hidden sm:block">
                    <div className="max-w-[130px] truncate text-xs font-semibold text-[var(--text-primary)]">
                      {user?.full_name || "Pengelola"}
                    </div>
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">
                      {user?.roles?.[0]?.replace("_", " ") || "Admin"}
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
                  <Link href="/admin">
                    <UserCircle2 className="h-4 w-4 text-[#1688D4]" />
                    Dashboard Sistem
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

        <main className="mx-auto w-full max-w-[1480px] flex-1 p-4 sm:p-6">
          {!hydrated ? (
            <PagePlaceholder variant="dashboard" title="Memverifikasi sesi pengguna..." />
          ) : !isAuthenticated ? (
            <PagePlaceholder variant="dashboard" title="Mengalihkan ke halaman masuk..." />
          ) : !canAccessAdmin ? (
            <PagePlaceholder variant="dashboard" title="Mengalihkan ke workspace Anda..." />
          ) : (
            children
          )}
        </main>

        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-3 text-xs text-[var(--text-muted)]">
          <div className="mx-auto flex max-w-[1480px] flex-col items-center justify-between gap-2 sm:flex-row">
            <span>© 2026 GENMATIKA — Backoffice Pengelola Sistem</span>
            <span>Kontrol Akses Terpusat (RBAC Matrix)</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
