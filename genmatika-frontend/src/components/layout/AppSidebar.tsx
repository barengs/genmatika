"use client";

import { useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { setMobileDrawerOpen } from "@/store/slices/uiSlice";
import { useGetMyMenusQuery } from "@/store/api/baseApi";
import { resolveMenuIcon } from "@/lib/menu-icons";
import { cn } from "@/lib/utils";
import type { MyMenuItem } from "@/lib/types";

const PUBLIC_FALLBACK_MENUS: Pick<
  MyMenuItem,
  "code" | "label" | "href" | "icon" | "group_name" | "badge" | "is_external"
>[] = [
  { code: "dashboard", label: "Dashboard", href: "/dashboard", icon: "LayoutDashboard", group_name: "MENU UTAMA", badge: null, is_external: false },
  { code: "news", label: "GM-NEWS", href: "/news", icon: "Newspaper", group_name: "MENU UTAMA", badge: null, is_external: false },
  { code: "learning", label: "GM-LEARN (LMS)", href: "/learning", icon: "BookOpen", group_name: "MENU UTAMA", badge: null, is_external: false },
  { code: "landing", label: "Landing Page", href: "/", icon: "Globe", group_name: "PORTAL & API", badge: null, is_external: false },
];

function SidebarContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const user = useAppSelector((s) => s.auth.user);
  const { data: myMenusRes, isLoading } = useGetMyMenusQuery(undefined, { skip: !user });

  const navGroups = useMemo(() => {
    const source = user
      ? (myMenusRes?.data ?? [])
      : PUBLIC_FALLBACK_MENUS;

    const map = new Map<string, typeof source>();
    for (const item of source) {
      const key = item.group_name || "MENU UTAMA";
      const list = map.get(key);
      if (list) {
        list.push(item);
      } else {
        map.set(key, [item]);
      }
    }
    return Array.from(map.entries()).map(([title, items]) => ({ title, items }));
  }, [myMenusRes?.data, user]);

  return (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-[var(--text-primary)]">
      {/* Brand Logo */}
      <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          <img
            src="/images/logo-genmatika.png"
            alt="Logo GENMATIKA"
            className="h-8 w-8 shrink-0 object-contain"
          />
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-[family-name:var(--font-poppins)] text-base font-bold tracking-wide text-[var(--text-primary)]">
                GEN<span className="text-[#1688D4]">M</span>
                <span className="text-[#FF9418]">A</span>TIKA
              </div>
              <div className="truncate text-[10px] tracking-wider text-[var(--text-muted)]">
                Generasi Terampil AI & TIK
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

      {/* Dynamic Database-Driven Navigation Groups */}
      <nav className="flex-1 space-y-5 overflow-y-auto py-4" aria-label="Navigasi Dashboard">
        {user && isLoading && navGroups.length === 0 ? (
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
                    item.href !== "/" &&
                    !item.is_external &&
                    (pathname === item.href || pathname.startsWith(`${item.href}/`));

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
                        <Icon className={cn("h-4 w-4 shrink-0", active && "text-white")} />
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

      {/* Bottom Tagline */}
      {!collapsed && (
        <div className="border-t border-[var(--border-subtle)] p-3">
          <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-center text-[11px] font-medium text-[var(--text-muted)]">
            Cakap Digital, Cerdas Ber-AI
          </div>
        </div>
      )}
    </div>
  );
}

export function AppSidebar() {
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed);
  const mobileOpen = useAppSelector((s) => s.ui.mobileDrawerOpen);

  return (
    <>
      <aside
        className={cn(
          "hidden shrink-0 border-r border-[var(--border-subtle)] transition-all duration-200 lg:block",
          collapsed ? "w-[76px]" : "w-[260px]",
        )}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent collapsed={collapsed} />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => dispatch(setMobileDrawerOpen(false))}
          />
          <aside className="relative z-10 h-full w-[264px] border-r border-[var(--border-subtle)] shadow-xl">
            <SidebarContent
              collapsed={false}
              onNavigate={() => dispatch(setMobileDrawerOpen(false))}
            />
          </aside>
        </div>
      )}
    </>
  );
}
