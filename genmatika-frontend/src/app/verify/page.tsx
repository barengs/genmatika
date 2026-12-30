"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BadgeCheck, Loader2, QrCode, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAppDispatch } from "@/store";
import { setPendingSubmitLabel } from "@/store/slices/uiSlice";
import { notify } from "@/lib/notify";

export default function PublicCertificateVerifyIndexPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      dispatch(setPendingSubmitLabel(null));
    };
  }, [dispatch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = code.trim();
    if (!trimmed) {
      const msg = "Masukkan kode verifikasi yang tertera pada sertifikat.";
      setError(msg);
      notify.warning(msg);
      return;
    }
    setError(null);
    setSubmitting(true);
    dispatch(setPendingSubmitLabel("Memeriksa keaslian e-sertifikat..."));
    router.push(`/verify/${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F7FA]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/images/logo-genmatika.png"
              alt="Logo GENMATIKA"
              className="h-8 w-8 object-contain"
            />
            <span className="font-[family-name:var(--font-poppins)] text-base font-bold text-[#0B2857]">
              GENMATIKA <span className="text-[#1688D4]">VERIFY</span>
            </span>
          </Link>
          <Button variant="cta" size="sm" asChild>
            <Link href="/">Beranda</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-4 py-10 sm:px-6">
        <Card className="w-full overflow-hidden">
          <CardContent className="p-8 sm:p-10">
            <div className="mx-auto flex max-w-xl flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded bg-slate-100 text-[#0B2857]">
                <BadgeCheck className="h-8 w-8" />
              </div>
              <h1 className="mt-4 text-2xl font-extrabold text-[#0B2857] sm:text-3xl">
                Verifikasi E-Sertifikat GENMATIKA
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Masukkan kode verifikasi yang tercantum pada e-sertifikat atau pindai QR Code untuk
                memeriksa keaslian dan status berlaku dokumen.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 flex w-full max-w-lg flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <QrCode className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value);
                      setError(null);
                    }}
                    placeholder="Contoh: GM-CERT-XXXXXX"
                    aria-label="Kode verifikasi sertifikat"
                    disabled={submitting}
                    className="h-11 w-full rounded border border-slate-200 bg-white pr-3 pl-9 font-mono text-sm text-slate-800 placeholder:font-sans placeholder:text-slate-400 focus:ring-2 focus:ring-[#1688D4] focus:outline-none disabled:opacity-60"
                  />
                </div>
                <Button type="submit" variant="cta" className="h-11 px-5" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Memeriksa...
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" /> Verifikasi
                    </>
                  )}
                </Button>
              </form>
              {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}

              <div className="mt-7 flex items-start gap-2 rounded border border-slate-200 bg-slate-50 px-4 py-3 text-left text-xs leading-relaxed text-slate-600">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#159B79]" />
                <span>
                  Kode verifikasi bersifat unik dan tercantum di bagian bawah sertifikat bersama QR
                  Code. Jangan gunakan tautan verifikasi dari sumber yang tidak resmi.
                </span>
              </div>

              <Button variant="ghost" size="sm" className="mt-5" asChild>
                <Link href="/">
                  <ArrowLeft className="h-4 w-4" /> Kembali ke Beranda
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="mx-auto max-w-4xl px-4 text-center text-xs text-slate-500 sm:px-6">
          Halaman verifikasi publik resmi GENMATIKA — Generasi Terampil AI &amp; TIK.
        </div>
      </footer>
    </div>
  );
}
