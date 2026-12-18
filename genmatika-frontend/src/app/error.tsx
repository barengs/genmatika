"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    notify.error(
      "Terjadi kendala saat menampilkan halaman. Silakan coba muat ulang.",
    );
  }, []);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <div className="velzon-card max-w-md p-6">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded bg-slate-100 text-[#DC2626] dark:bg-slate-800">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h2 className="text-lg font-bold text-[var(--text-primary)]">
          Halaman Mengalami Kendala
        </h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Mohon maaf, tampilan ini tidak dapat dimuat sementara waktu. Silakan coba muat ulang atau kembali ke beranda.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <Button onClick={() => reset()} variant="default">
            <RotateCcw className="h-4 w-4" />
            Muat Ulang
          </Button>
          <Button variant="outline" asChild>
            <Link href="/dashboard">Ke Dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
