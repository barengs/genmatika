"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppSelector } from "@/store";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { label: "Program", href: "/#program", isNews: false },
  { label: "Fitur", href: "/#fitur", isNews: false },
  { label: "Berita", href: "/news", isNews: true },
  { label: "Arsitektur", href: "/#showcase", isNews: false },
  { label: "Alur Belajar", href: "/#alur", isNews: false },
  { label: "FAQ", href: "/#faq", isNews: false },
];

interface PublicHeaderProps {
  forceLight?: boolean;
}

export function PublicHeader({ forceLight = false }: PublicHeaderProps) {
  const pathname = usePathname();
  const { isAuthenticated, hydrated } = useAppSelector((s) => s.auth);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isNewsActive = pathname === "/news" || pathname.startsWith("/news/");

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b backdrop-blur-md",
        forceLight
          ? "border-slate-200/80 bg-white/90 text-[#0B2857]"
          : "border-[var(--border-subtle)] bg-[var(--bg-topbar)]/95 text-[var(--text-primary)]",
      )}
    >
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3">
          <img
            src="/images/logo-genmatika.png"
            alt="Logo GENMATIKA"
            className="h-10 w-10 object-contain"
          />
          <div>
            <span
              className={cn(
                "font-[family-name:var(--font-poppins)] text-lg font-extrabold tracking-tight",
                forceLight ? "text-[#0B2857]" : "text-[var(--text-primary)]",
              )}
            >
              GEN<span className="text-[#1688D4]">M</span>
              <span className="text-[#FF9418]">A</span>TIKA
            </span>
            <span
              className={cn(
                "block text-[10px] font-medium",
                forceLight ? "text-slate-500" : "text-[var(--text-muted)]",
              )}
            >
              Generasi Terampil AI & TIK
            </span>
          </div>
        </Link>

        <nav
          aria-label="Navigasi Publik"
          className={cn(
            "hidden items-center gap-7 text-sm font-medium md:flex",
            forceLight ? "text-slate-600" : "text-[var(--text-secondary)]",
          )}
        >
          {NAV_ITEMS.map((item) => {
            const active = item.isNews && isNewsActive;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "transition-colors hover:text-[#1688D4]",
                  active && "font-semibold text-[#1688D4]",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2.5 sm:flex">
            {hydrated && isAuthenticated ? (
              <Button variant="cta" size="sm" asChild>
                <Link href="/dashboard">Buka Dashboard</Link>
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className={
                    forceLight
                      ? "text-slate-700 hover:bg-slate-100 hover:text-[#0B2857]"
                      : undefined
                  }
                  asChild
                >
                  <Link href="/login">Masuk</Link>
                </Button>
                <Button variant="cta" size="sm" asChild>
                  <Link href="/register">Daftar Gratis</Link>
                </Button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className={cn(
              "inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border md:hidden",
              forceLight
                ? "border-slate-200 text-[#0B2857] hover:bg-slate-100"
                : "border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-slate-100 dark:hover:bg-slate-800",
            )}
            aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div
          className={cn(
            "border-t px-4 py-4 md:hidden",
            forceLight
              ? "border-slate-200 bg-white text-[#0B2857]"
              : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]",
          )}
        >
          <nav aria-label="Navigasi Publik Mobile" className="flex flex-col space-y-1">
            {NAV_ITEMS.map((item) => {
              const active = item.isNews && isNewsActive;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "rounded px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-[#1688D4]/10 font-semibold text-[#1688D4]"
                      : forceLight
                        ? "text-slate-700 hover:bg-slate-100"
                        : "text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div
            className={cn(
              "mt-3 flex flex-col gap-2 border-t pt-3 sm:hidden",
              forceLight ? "border-slate-200" : "border-[var(--border-subtle)]",
            )}
          >
            {hydrated && isAuthenticated ? (
              <Button variant="cta" size="sm" asChild className="w-full">
                <Link href="/dashboard" onClick={() => setMobileMenuOpen(false)}>
                  Buka Dashboard
                </Link>
              </Button>
            ) : (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "w-full",
                    forceLight && "border-slate-300 bg-white text-[#0B2857] hover:bg-slate-50",
                  )}
                  asChild
                >
                  <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                    Masuk
                  </Link>
                </Button>
                <Button variant="cta" size="sm" asChild className="w-full">
                  <Link href="/register" onClick={() => setMobileMenuOpen(false)}>
                    Daftar Gratis
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
