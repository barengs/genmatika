"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useLoginMutation } from "@/store/api/baseApi";
import { useAppDispatch } from "@/store";
import { setCredentials } from "@/store/slices/authSlice";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import { resolveDefaultWorkspacePath } from "@/lib/workspace";
import { ACCESS_TOKEN_STORAGE_KEY } from "@/lib/auth-session";

const loginSchema = z.object({
  email: z.string().email("Masukkan alamat email yang valid"),
  password: z.string().min(6, "Kata sandi minimal 6 karakter"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const SHOW_DEMO_ACCOUNTS =
  process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === "true" ||
  process.env.NODE_ENV !== "production";

const DEMO_ACCOUNTS = [
  { label: "Super Admin", email: "admin@genmatika.id", role: "Global Scope" },
  { label: "School Admin SMAN 1", email: "admin.sman1@genmatika.id", role: "Scope: SMAN 1" },
  { label: "School Admin SMK 2", email: "admin.smk2@genmatika.id", role: "Scope: SMK 2" },
  { label: "Siswa", email: "siswa@genmatika.id", role: "Student" },
];

export default function LoginPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [loginMutation, { isLoading }] = useLoginMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: SHOW_DEMO_ACCOUNTS ? "admin@genmatika.id" : "",
      password: SHOW_DEMO_ACCOUNTS ? "password123" : "",
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const res = await loginMutation(values).unwrap();
      if (res.data?.access_token) {
        localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, res.data.access_token);
        dispatch(
          setCredentials({
            user: res.data.user,
            accessToken: res.data.access_token,
          }),
        );
        notify.success(`Selamat datang kembali, ${res.data.user.full_name}.`);
        router.replace(resolveDefaultWorkspacePath(res.data.user.roles));
      }
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, "Gagal masuk. Periksa kembali email dan kata sandi Anda.");
      setServerError(msg);
      notify.error(msg);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Brand Panel */}
      <div className="relative hidden flex-col justify-between bg-[#0B2857] p-12 text-white lg:flex">
        <Link href="/" className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded bg-white p-1.5">
            <img
              src="/images/logo-genmatika.png"
              alt="Logo GENMATIKA"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <div className="font-[family-name:var(--font-poppins)] text-xl font-bold">
              GEN<span className="text-[#00D4FF]">M</span>
              <span className="text-[#FF9418]">A</span>TIKA
            </div>
            <div className="text-xs text-slate-300">Generasi Terampil AI & TIK</div>
          </div>
        </Link>

        <div className="relative space-y-5">
          <div className="inline-flex rounded-sm border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-slate-100">
            Cakap Digital, Cerdas Ber-AI, Kreatif, dan Berdaya Saing
          </div>
          <h1 className="text-3xl leading-tight font-bold">
            Selamat Datang Kembali di Portal Pembelajaran & Talenta GENMATIKA
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Satu akun portabel untuk mengakses LMS, Ujian CBT, Pemetaan Karier, dan Manajemen
            Sekolah Mitra dengan perlindungan data sesuai UU PDP.
          </p>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="h-4 w-4 text-[#159B79]" />
          Keamanan akun terenkripsi & isolasi data multi-sekolah
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex items-center justify-center bg-[#F4F7FA] p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0B2857]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Beranda
          </Link>

          <div className="velzon-card p-7">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-[#0B2857]">Masuk ke GENMATIKA</h2>
              <p className="mt-1 text-sm text-slate-500">
                {SHOW_DEMO_ACCOUNTS
                  ? "Gunakan akun terdaftar atau pilih akun demo di bawah ini."
                  : "Masuk menggunakan alamat email dan kata sandi yang terdaftar."}
              </p>
            </div>

            {serverError && (
              <div className="mb-4 rounded border border-[var(--border-subtle)] bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0B2857]">
                  Alamat Email
                </label>
                <Input
                  type="email"
                  placeholder="nama@sekolah.sch.id"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0B2857]">
                  Kata Sandi
                </label>
                <Input type="password" placeholder="••••••••" {...register("password")} />
                {errors.password && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" variant="cta" className="w-full" size="lg" disabled={isLoading}>
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memverifikasi...
                  </>
                ) : (
                  <>
                    <KeyRound className="h-4 w-4" />
                    Masuk ke Dashboard
                  </>
                )}
              </Button>
            </form>

            {/* Quick Fill Demo Accounts */}
            {SHOW_DEMO_ACCOUNTS && (
              <div className="mt-6 border-t border-slate-200 pt-5">
                <div className="mb-2.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">Akun Demo</span>
                  <span className="font-mono text-[11px] text-slate-400">pass: password123</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setValue("email", acc.email);
                        setValue("password", "password123");
                        notify.info(`Akun demo ${acc.label} siap digunakan.`);
                      }}
                      className="rounded border border-[var(--border-subtle)] bg-slate-50 p-2 text-left transition-colors hover:bg-slate-100 cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-[#0B2857]">{acc.label}</div>
                      <Badge variant="info" className="mt-1 text-[10px]">
                        {acc.role}
                      </Badge>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="mt-6 text-center text-xs text-slate-500">
              Belum punya akun?{" "}
              <Link href="/register" className="font-semibold text-[#1688D4] hover:underline">
                Daftar Sekarang
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
