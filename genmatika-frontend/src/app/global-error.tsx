"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body className="flex min-h-screen items-center justify-center bg-[#F4F7FA] px-4 text-center text-[#0B2857]">
        <div className="max-w-md rounded border border-slate-200 bg-white p-6 shadow-xs">
          <h1 className="text-lg font-bold">Layanan Sedang Mengalami Kendala</h1>
          <p className="mt-2 text-sm text-slate-600">
            Mohon maaf atas ketidaknyamanan ini. Silakan muat ulang halaman untuk melanjutkan.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-5 inline-flex h-10 cursor-pointer items-center justify-center rounded bg-[#0B2857] px-4 text-sm font-medium text-white hover:bg-[#133975]"
          >
            Muat Ulang Halaman
          </button>
        </div>
      </body>
    </html>
  );
}
