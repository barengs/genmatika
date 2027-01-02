"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Loader2, ShieldCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRegisterMutation } from "@/store/api/baseApi";
import { useAppDispatch } from "@/store";
import { setCredentials } from "@/store/slices/authSlice";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import { resolveDefaultWorkspacePath } from "@/lib/workspace";
import { ACCESS_TOKEN_STORAGE_KEY } from "@/lib/auth-session";

const registerSchema = z.object({
  full_name: z.string().min(2, "Nama lengkap minimal 2 karakter"),
  email: z.string().email("Masukkan alamat email yang valid"),
  password: z.string().min(8, "Kata sandi minimal 8 karakter"),
  phone: z.string().optional(),
  role: z.enum(["student", "alumni"]),
  accept_privacy_policy: z.boolean().refine((v) => v === true, {
    message: "Anda wajib menyetujui Kebijakan Privasi (UU PDP)",
  }),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [registerMutation, { isLoading }] = useRegisterMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: "student",
      accept_privacy_policy: false,
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const res = await registerMutation(values).unwrap();
      if (res.data?.access_token) {
        localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, res.data.access_token);
        dispatch(
          setCredentials({
            user: res.data.user,
            accessToken: res.data.access_token,
          }),
        );
        notify.success("Pendaftaran berhasil. Selamat datang di GENMATIKA!");
        router.replace(resolveDefaultWorkspacePath(res.data.user.roles));
      }
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, "Pendaftaran gagal. Silakan periksa kembali data Anda.");
      setServerError(msg);
      notify.error(msg);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FA] p-6">
      <div className="w-full max-w-lg space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0B2857]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke Beranda
        </Link>

        <div className="velzon-card p-7">
          <div className="mb-6 flex items-center gap-3">
            <img
              src="/images/logo-genmatika.png"
              alt="Logo GENMATIKA"
              className="h-11 w-11 object-contain"
            />
            <div>
              <h1 className="text-xl font-bold text-[#0B2857]">Daftar Akun GENMATIKA</h1>
              <p className="text-xs text-slate-500">
                Bergabung sebagai Siswa/Pelajar atau Alumni dengan identitas portabel
              </p>
            </div>
          </div>

          {serverError && (
            <div className="mb-4 rounded border border-[var(--border-subtle)] bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#0B2857]">
                Nama Lengkap
              </label>
              <Input placeholder="Contoh: Nadia Kusuma" {...register("full_name")} />
              {errors.full_name && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.full_name.message}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0B2857]">Email</label>
                <Input type="email" placeholder="nama@email.com" {...register("email")} />
                {errors.email && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.email.message}</p>
                )}
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0B2857]">
                  No. HP (Opsional)
                </label>
                <Input placeholder="0812xxxxxxxx" {...register("phone")} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0B2857]">
                  Kata Sandi
                </label>
                <Input type="password" placeholder="Min. 8 karakter" {...register("password")} />
                {errors.password && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.password.message}</p>
                )}
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0B2857]">
                  Status Peserta
                </label>
                <select
                  {...register("role")}
                  className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-white px-3 text-sm text-[#0B2857] focus:outline-none focus:ring-2 focus:ring-[#1688D4]"
                >
                  <option value="student">Siswa / Pelajar</option>
                  <option value="alumni">Alumni</option>
                </select>
              </div>
            </div>

            <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3.5">
              <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  {...register("accept_privacy_policy")}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#0B2857]"
                />
                <span>
                  Saya menyetujui <strong>Kebijakan Privasi GENMATIKA (UU PDP No. 27/2022)</strong>.
                  Data pembelajaran & hasil asesmen karier saya dijaga privat secara default.
                </span>
              </label>
              {errors.accept_privacy_policy && (
                <p className="mt-1.5 text-xs text-[#DC2626]">
                  {errors.accept_privacy_policy.message}
                </p>
              )}
            </div>

            <Button type="submit" variant="cta" className="w-full" size="lg" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Membuat Akun...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Buat Akun GENMATIKA
                </>
              )}
            </Button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 text-[#159B79]">
              <ShieldCheck className="h-3.5 w-3.5" /> Privasi dilindungi UU PDP
            </span>
            <span>
              Sudah terdaftar?{" "}
              <Link href="/login" className="font-semibold text-[#1688D4] hover:underline">
                Masuk
              </Link>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
