"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  ClipboardCheck,
  ExternalLink,
  Globe,
  LayoutDashboard,
  Newspaper,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { setMobileDrawerOpen } from "@/store/slices/uiSlice";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  external?: boolean;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "MENU UTAMA",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "GM-NEWS", href: "/news", icon: Newspaper },
      { label: "GM-LEARN (LMS)", href: "/learning", icon: BookOpen },
      { label: "GM-EXAM (CBT)", href: "/exam", icon: ClipboardCheck, badge: "CBT" },
      { label: "GM-CAREER", href: "/career", icon: Briefcase },
      { label: "GM-INSPIRE", href: "/inspire", icon: Sparkles },
      { label: "GEN-BOT (AI)", href: "/ai", icon: Bot, badge: "AI" },
    ],
  },
  {
    title: "ORGANISASI & DATA",
    items: [
      { label: "Sekolah Mitra", href: "/schools", icon: Building2 },
      { label: "Pengguna & RBAC", href: "/users", icon: Users },
      { label: "E-Sertifikat", href: "/certificates", icon: Award },
    ],
  },
  {
    title: "PORTAL & API",
    items: [
      { label: "Landing Page", href: "/", icon: Globe },
      { label: "OpenAPI Swagger", href: "/swagger-ui/", icon: ExternalLink, external: true },
    ],
  },
];

function SidebarContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-slate-200">
      {/* Brand Logo */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white p-1 shadow-xs">
            <img
              src="/images/logo-genmatika.png"
              alt="Logo GENMATIKA"
              className="h-full w-full object-contain"
            />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-[family-name:var(--font-poppins)] text-base font-bold tracking-wide text-white">
                GEN<span className="text-[#00D4FF]">M</span>
                <span className="text-[#FF9418]">A</span>TIKA
              </div>
              <div className="truncate text-[10px] tracking-wider text-slate-300/80">
                Generasi Terampil AI & TIK
              </div>
            </div>
          )}
        </Link>

        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Tutup navigasi"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Navigasi Dashboard">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            {!collapsed && (
              <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {group.title}
              </div>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href !== "/" &&
                  !item.external &&
                  (pathname === item.href || pathname.startsWith(`${item.href}/`));

                const classes = cn(
                  "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-[#1688D4] text-white shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white",
                  collapsed && "justify-center px-2",
                );

                if (item.external) {
                  return (
                    <li key={item.href}>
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
                  <li key={item.href}>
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
                            <span className="rounded bg-[#FF9418] px-1.5 py-0.5 text-[10px] font-bold text-white">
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
        ))}
      </nav>

      {/* Bottom Tagline Pill */}
      {!collapsed && (
        <div className="border-t border-white/10 p-3">
          <div className="genmatika-gradient rounded-lg px-3 py-2 text-center text-[11px] font-medium text-white shadow-xs">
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
      {/* Desktop persistent sidebar (AdminLTE / Velzon pattern) */}
      <aside
        className={cn(
          "hidden shrink-0 border-r border-white/10 transition-all duration-200 lg:block",
          collapsed ? "w-[76px]" : "w-[260px]",
        )}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent collapsed={collapsed} />
        </div>
      </aside>

      {/* Mobile & tablet off-canvas drawer (< 1024px) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => dispatch(setMobileDrawerOpen(false))}
          />
          <aside className="relative z-10 h-full w-[264px] shadow-2xl">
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
