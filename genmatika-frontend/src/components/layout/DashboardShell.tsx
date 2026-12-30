"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { AppTopbar } from "@/components/layout/AppTopbar";
import { PagePlaceholder } from "@/components/ui/page-placeholder";
import { useAppSelector } from "@/store";
import { useGetMyMenusQuery } from "@/store/api/baseApi";
import { resolveDefaultWorkspacePath } from "@/lib/workspace";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, hydrated, user } = useAppSelector((s) => s.auth);
  const { data: menusRes } = useGetMyMenusQuery(undefined, { skip: !user });

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [hydrated, isAuthenticated, router]);

  useEffect(() => {
    if (hydrated && isAuthenticated && user && pathname === "/dashboard") {
      router.replace(resolveDefaultWorkspacePath(user.roles, menusRes?.data));
    }
  }, [hydrated, isAuthenticated, user, pathname, menusRes?.data, router]);

  return (
    <div className="flex min-h-screen bg-[var(--bg-page)]">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopbar />
        <main className="mx-auto w-full max-w-[1480px] flex-1 p-4 sm:p-6">
          {!hydrated ? (
            <PagePlaceholder variant="dashboard" title="Memverifikasi sesi pengguna..." />
          ) : !isAuthenticated ? (
            <PagePlaceholder variant="dashboard" title="Mengalihkan ke halaman masuk..." />
          ) : pathname === "/dashboard" ? (
            <PagePlaceholder variant="dashboard" title="Menyiapkan workspace Anda..." />
          ) : (
            children
          )}
        </main>
        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-3.5 text-xs text-[var(--text-muted)]">
          <div className="mx-auto flex max-w-[1480px] flex-col items-center justify-between gap-2 sm:flex-row">
            <span>© 2026 GENMATIKA — Generasi Terampil AI & TIK.</span>
            <span>Ekosistem Digital Pembelajaran & Talenta</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
