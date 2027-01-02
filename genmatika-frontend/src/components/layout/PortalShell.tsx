"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut,
  Menu,
  Moon,
  Sun,
  UserCircle2,
  X,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { useGetMyMenusQuery, useLogoutMutation } from "@/store/api/baseApi";
import { clearCredentials } from "@/store/slices/authSlice";
import { ACCESS_TOKEN_STORAGE_KEY } from "@/lib/auth-session";
import { toggleTheme } from "@/store/slices/uiSlice";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { WorkspaceSwitcher } from "@/components/layout/WorkspaceSwitcher";
import { PagePlaceholder } from "@/components/ui/page-placeholder";
import { resolveMenuIcon } from "@/lib/menu-icons";
import { cn, getInitials } from "@/lib/utils";
import { notify } from "@/lib/notify";

export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isAuthenticated, hydrated, user } = useAppSelector((s) => s.auth);
  const theme = useAppSelector((s) => s.ui.theme);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { data: menusRes, isLoading: menusLoading } = useGetMyMenusQuery(undefined, {
    skip: !user,
  });
  const [logoutMutation] = useLogoutMutation();

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [hydrated, isAuthenticated, router]);

  const portalMenus = useMemo(() => {
    return (menusRes?.data ?? []).filter(
      (m) => m.workspace === "portal" && m.code !== "landing",
    );
  }, [menusRes?.data]);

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
    <div className="flex min-h-screen flex-col bg-[var(--bg-page)]">
      {/* Top Horizontal Navigation — Clean Participant Portal (no admin sidebar) */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-topbar)]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-5">
            <Link href="/portal" className="flex items-center gap-2.5">
              <img src="/images/logo-genmatika.png" alt="Logo GENMATIKA" className="h-8 w-8 object-contain" />
              <div className="leading-tight">
                <div className="font-[family-name:var(--font-poppins)] text-sm font-bold text-[var(--text-primary)]">
                  GEN<span className="text-[#1688D4]">M</span>
                  <span className="text-[#FF9418]">A</span>TIKA
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Portal Peserta</div>
              </div>
            </Link>

            <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigasi Portal">
              {menusLoading && portalMenus.length === 0
                ? Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-7 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800"
                    />
                  ))
                : portalMenus.map((item) => {
                    const Icon = resolveMenuIcon(item.icon);
                    const active =
                      item.href === "/portal"
                        ? pathname === "/portal"
                        : pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <Link
                        key={item.code}
                        href={item.href}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-semibold transition-colors",
                          active
                            ? "bg-[#0B2857] text-white"
                            : "text-[var(--text-secondary)] hover:bg-slate-100 hover:text-[var(--text-primary)] dark:hover:bg-slate-800",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <WorkspaceSwitcher current="portal" />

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
                  <div className="flex h-7 w-7 items-center justify-center rounded bg-[#1688D4] text-[11px] font-bold text-white">
                    {user ? getInitials(user.full_name) : "PS"}
                  </div>
                  <span className="hidden max-w-[120px] truncate text-xs font-semibold text-[var(--text-primary)] sm:inline">
                    {user?.full_name || "Peserta"}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-2.5 py-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{user?.full_name}</p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">{user?.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/portal">
                    <UserCircle2 className="h-4 w-4 text-[#1688D4]" />
                    Beranda Belajar
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-[#DC2626]">
                  <LogOut className="h-4 w-4" />
                  Keluar Sesi
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Menu portal"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Bar */}
        {mobileMenuOpen && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3 lg:hidden">
            <div className="grid grid-cols-2 gap-1.5">
              {portalMenus.map((item) => {
                const Icon = resolveMenuIcon(item.icon);
                const active =
                  item.href === "/portal"
                    ? pathname === "/portal"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.code}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-2 rounded border px-3 py-2 text-xs font-semibold",
                      active
                        ? "border-[#0B2857] bg-[#0B2857] text-white"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {!hydrated || !isAuthenticated ? (
          <PagePlaceholder
            variant="portal"
            title={
              !hydrated ? "Memverifikasi sesi pengguna..." : "Mengalihkan ke halaman masuk..."
            }
          />
        ) : (
          children
        )}
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-4 text-xs text-[var(--text-muted)]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row sm:px-2">
          <span>© 2026 GENMATIKA — Generasi Terampil AI & TIK</span>
          <span>Cakap Digital, Cerdas Ber-AI, Kreatif, dan Berdaya Saing</span>
        </div>
      </footer>
    </div>
  );
}
