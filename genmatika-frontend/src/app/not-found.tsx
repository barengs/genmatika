import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F7FA] px-4 text-center">
      <img
        src="/images/logo-genmatika.png"
        alt="Logo GENMATIKA"
        className="mb-4 h-16 w-16 object-contain"
      />
      <h1 className="text-3xl font-extrabold text-[#0B2857]">404 — Halaman Tidak Ditemukan</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        Halaman yang Anda tuju tidak tersedia atau telah dipindahkan.
      </p>
      <div className="mt-6 flex gap-3">
        <Button variant="cta" asChild>
          <Link href="/">Ke Beranda</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/dashboard">Ke Dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
