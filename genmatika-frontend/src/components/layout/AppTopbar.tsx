"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  UserCircle2,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { useLogoutMutation } from "@/store/api/baseApi";
import { clearCredentials } from "@/store/slices/authSlice";
import { ACCESS_TOKEN_STORAGE_KEY } from "@/lib/auth-session";
import {
  setGlobalSearch,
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
import { getInitials } from "@/lib/utils";
import { notify } from "@/lib/notify";

export function AppTopbar() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed);
  const theme = useAppSelector((s) => s.ui.theme);
  const globalSearch = useAppSelector((s) => s.ui.globalSearch);
  const user = useAppSelector((s) => s.auth.user);
  const notifications = useAppSelector((s) => s.notification.items);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const [logoutMutation] = useLogoutMutation();

  const handleLogout = async () => {
    try {
      await logoutMutation().unwrap();
    } catch {
      // Clear local session regardless
    }
    localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    dispatch(clearCredentials());
    notify.info("Anda telah keluar dari akun.");
    router.push("/login");
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-topbar)] px-4 sm:px-6">
      {/* Left: Sidebar Toggle & Global Search */}
      <div className="flex flex-1 items-center gap-3">
        <button
          type="button"
          onClick={() => dispatch(setMobileDrawerOpen(true))}
          className="rounded p-2 text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
          aria-label="Buka menu navigasi"
        >
          <Menu className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => dispatch(toggleSidebarCollapsed())}
          className="hidden rounded p-2 text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 lg:inline-flex cursor-pointer"
          aria-label="Toggle lebar sidebar"
        >
          {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
        </button>

        <div className="relative hidden w-full max-w-sm sm:block">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={globalSearch}
            onChange={(e) => dispatch(setGlobalSearch(e.target.value))}
            placeholder="Cari sekolah, siswa, course, atau ujian..."
            className="h-9 w-full rounded border border-[var(--border-subtle)] bg-slate-50 pr-3 pl-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#1688D4] focus:bg-[var(--bg-card)] focus:outline-none dark:bg-slate-800/80"
          />
        </div>
      </div>

      {/* Right: Actions, Theme, Notifications, User Profile */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => dispatch(toggleTheme())}
          className="flex h-9 w-9 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Ubah tema terang/gelap"
        >
          {theme === "dark" ? <Sun className="h-4 w-4 text-[#FF9418]" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Notifications */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="relative flex h-9 w-9 items-center justify-center rounded text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
                className="text-xs font-medium text-[#1688D4] hover:underline cursor-pointer"
              >
                Tandai dibaca
              </button>
            </div>
            <div className="max-h-72 divide-y divide-[var(--border-subtle)] overflow-y-auto">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`px-4 py-3 text-xs ${n.read ? "opacity-75" : "bg-[#1688D4]/5"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">{n.title}</span>
                    <Badge variant="info" className="text-[10px]">
                      {n.module}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[var(--text-muted)]">{n.message}</p>
                  <span className="mt-1 block text-[10px] text-[var(--text-muted)]">{n.createdAt}</span>
                </div>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Profile Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-2.5 py-1.5 text-left transition-colors hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded bg-[#0B2857] text-xs font-bold text-white">
                {user ? getInitials(user.full_name) : "GM"}
              </div>
              <div className="hidden sm:block">
                <div className="max-w-[140px] truncate text-xs font-semibold text-[var(--text-primary)]">
                  {user?.full_name || "Tamu GENMATIKA"}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {user?.roles?.[0]?.replace("_", " ") || "Belum Login"}
                </div>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {user ? (
              <>
                <div className="px-2.5 py-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{user.full_name}</p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">{user.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/dashboard">
                    <UserCircle2 className="h-4 w-4 text-[#1688D4]" />
                    Dashboard Utama
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-[#DC2626]">
                  <LogOut className="h-4 w-4" />
                  Keluar Sesi
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem asChild>
                <Link href="/login">
                  <UserCircle2 className="h-4 w-4 text-[#1688D4]" />
                  Masuk ke Akun
                </Link>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
