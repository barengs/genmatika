import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-page)] px-4 text-center">
      <img
        src="/images/logo-genmatika.png"
        alt="Logo GENMATIKA"
        className="mb-4 h-16 w-16 object-contain"
      />
      <h1 className="text-2xl font-bold text-[var(--text-primary)]">Halaman Tidak Ditemukan</h1>
      <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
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
