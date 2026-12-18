"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { AppTopbar } from "@/components/layout/AppTopbar";
import { useAppSelector } from "@/store";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isAuthenticated, hydrated } = useAppSelector((s) => s.auth);

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [hydrated, isAuthenticated, router]);

  return (
    <div className="flex min-h-screen bg-[var(--bg-page)]">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopbar />
        <main className="mx-auto w-full max-w-[1480px] flex-1 p-4 sm:p-6">{children}</main>
        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-3.5 text-xs text-[var(--text-muted)]">
          <div className="mx-auto flex max-w-[1480px] flex-col items-center justify-between gap-2 sm:flex-row">
            <span>© 2026 GENMATIKA — Generasi Terampil AI & TIK.</span>
            <span>Arsitektur v2.1 • Next.js + Redux Toolkit + TanStack + Rust Loco.rs</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
