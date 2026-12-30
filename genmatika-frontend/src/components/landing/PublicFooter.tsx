import Link from "next/link";

export function PublicFooter() {
  return (
    <footer className="bg-[#0B2857] py-12 text-slate-300">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:px-6 md:flex-row lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded bg-white p-1">
            <img
              src="/images/logo-genmatika.png"
              alt="Logo GENMATIKA"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <div className="font-[family-name:var(--font-poppins)] text-base font-bold text-white">
              GENMATIKA
            </div>
            <div className="text-xs text-slate-400">
              Generasi Terampil AI & TIK — Cakap Digital, Cerdas Ber-AI
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-5 text-xs">
          <Link href="/news" className="hover:text-white">
            Berita
          </Link>
          <Link href="/login" className="hover:text-white">
            Masuk
          </Link>
          <Link href="/register" className="hover:text-white">
            Daftar
          </Link>
          <Link href="/dashboard" className="hover:text-white">
            Dashboard
          </Link>
          <a href="/swagger-ui/" target="_blank" rel="noreferrer" className="hover:text-white">
            API Docs
          </a>
        </div>
      </div>
    </footer>
  );
}
