"use client";

import { useEffect, useState } from "react";
import {
  Award,
  BriefcaseBusiness,
  ExternalLink,
  Github,
  Globe,
  Linkedin,
  Loader2,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Trash2,
  UnlockKeyhole,
  UserRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionPlaceholder } from "@/components/ui/page-placeholder";
import {
  useCreatePortfolioMutation,
  useDeletePortfolioMutation,
  useGetMyAlumniProfileQuery,
  useGetMyPortfoliosQuery,
  useRecordConsentMutation,
  useSetAlumniVisibilityMutation,
  useUpsertMyAlumniProfileMutation,
  useUpdatePortfolioMutation,
} from "@/store/api/baseApi";
import type { AlumniPortfolio, UpsertPortfolioRequest } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import { formatShortDate } from "@/lib/utils";

const EMPTY_PORTFOLIO: UpsertPortfolioRequest = {
  title: "",
  summary: "",
  category: "project",
  tech_stack: [],
  project_url: "",
  repo_url: "",
  youtube_demo_url: "",
  thumbnail_url: "",
  is_featured: false,
};

interface Props {
  isAlumni: boolean;
  canBePublic: boolean;
}

export function AlumniProfilePanel({ isAlumni, canBePublic }: Props) {
  const [form, setForm] = useState({
    graduation_batch: "",
    headline: "",
    current_role: "",
    company_or_campus: "",
    city: "",
    bio: "",
    skills: "",
    linkedin_url: "",
    github_url: "",
    website_url: "",
    avatar_url: "",
    is_open_to_work: false,
  });
  const [initialized, setInitialized] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [portfolio, setPortfolio] = useState<UpsertPortfolioRequest>(EMPTY_PORTFOLIO);

  const { data: profileRes, isLoading: profileLoading, refetch } = useGetMyAlumniProfileQuery();
  const { data: portfoliosRes, isLoading: portfoliosLoading } = useGetMyPortfoliosQuery();
  const [saveProfile, { isLoading: saving }] = useUpsertMyAlumniProfileMutation();
  const [setVisibility, { isLoading: toggling }] = useSetAlumniVisibilityMutation();
  const [recordConsent, { isLoading: consenting }] = useRecordConsentMutation();
  const [createPortfolio, { isLoading: creatingPortfolio }] = useCreatePortfolioMutation();
  const [updatePortfolio, { isLoading: updatingPortfolio }] = useUpdatePortfolioMutation();
  const [deletePortfolio, { isLoading: deletingPortfolio }] = useDeletePortfolioMutation();

  const profile = profileRes?.data;

  useEffect(() => {
    if (profile && !initialized) {
      setForm({
        graduation_batch: profile.graduation_batch ? String(profile.graduation_batch) : "",
        headline: profile.headline ?? "",
        current_role: profile.current_role ?? "",
        company_or_campus: profile.company_or_campus ?? "",
        city: profile.city ?? "",
        bio: profile.bio ?? "",
        skills: (profile.skills ?? []).join(", "),
        linkedin_url: profile.linkedin_url ?? "",
        github_url: profile.github_url ?? "",
        website_url: profile.website_url ?? "",
        avatar_url: profile.avatar_url ?? "",
        is_open_to_work: profile.is_open_to_work ?? false,
      });
      setInitialized(true);
    }
  }, [profile, initialized]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!isAlumni) {
      const warnMsg = "Hanya akun dengan peran alumni yang dapat menyimpan perubahan profil.";
      setError(warnMsg);
      notify.warning(warnMsg);
      return;
    }
    if (form.graduation_batch) {
      const batchYear = Number(form.graduation_batch);
      if (Number.isNaN(batchYear) || batchYear < 1980 || batchYear > 2100) {
        const warnMsg = "Tahun wisuda harus berada di antara 1980 dan 2100.";
        setError(warnMsg);
        notify.warning(warnMsg);
        return;
      }
    }
    try {
      await saveProfile({
        graduation_batch: form.graduation_batch ? Number(form.graduation_batch) : undefined,
        headline: form.headline,
        current_role: form.current_role,
        company_or_campus: form.company_or_campus,
        city: form.city,
        bio: form.bio,
        skills: form.skills.split(",").map((s) => s.trim()).filter(Boolean),
        linkedin_url: form.linkedin_url || undefined,
        github_url: form.github_url || undefined,
        website_url: form.website_url || undefined,
        avatar_url: form.avatar_url || undefined,
        is_open_to_work: form.is_open_to_work,
      }).unwrap();
      const successMsg = "Profil alumni berhasil disimpan.";
      setNotice(successMsg);
      notify.success(successMsg);
      refetch();
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan profil alumni. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  const handleEnablePublic = async () => {
    setError(null);
    setNotice(null);
    try {
      if (!profile?.public_consent_granted) {
        await recordConsent({
          consent_type: "alumni_public_showcase",
          is_granted: true,
        }).unwrap();
        notify.success("Persetujuan Alumni Showcase berhasil dicatat.");
      }
      await setVisibility({ is_public: true }).unwrap();
      const successMsg = "Persetujuan publik aktif. Profil Anda kini dapat dilihat publik dan recruiter.";
      setNotice(successMsg);
      notify.success(successMsg);
      refetch();
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal mengaktifkan visibilitas publik. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  const handleDisablePublic = async () => {
    setError(null);
    setNotice(null);
    try {
      await setVisibility({ is_public: false }).unwrap();
      const successMsg = "Visibilitas publik dimatikan dan persetujuan dicabut. Data Anda tidak lagi tampil.";
      setNotice(successMsg);
      notify.success(successMsg);
      refetch();
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal mematikan visibilitas publik. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  const openPortfolioForm = (item?: AlumniPortfolio) => {
    setError(null);
    setEditingId(item?.id ?? null);
    setPortfolio(
      item
        ? {
            title: item.title,
            summary: item.summary,
            category: item.category,
            tech_stack: item.tech_stack,
            project_url: item.project_url ?? "",
            repo_url: item.repo_url ?? "",
            youtube_demo_url: item.youtube_demo_url ?? "",
            thumbnail_url: item.thumbnail_url ?? "",
            is_featured: item.is_featured,
          }
        : EMPTY_PORTFOLIO,
    );
    setPortfolioOpen(true);
  };

  const handlePortfolioSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!portfolio.title.trim()) {
      const warnMsg = "Judul proyek wajib diisi.";
      setError(warnMsg);
      notify.warning(warnMsg);
      return;
    }
    try {
      const payload: UpsertPortfolioRequest = {
        ...portfolio,
        tech_stack: Array.isArray(portfolio.tech_stack)
          ? portfolio.tech_stack
          : String(portfolio.tech_stack).split(",").map((s) => s.trim()).filter(Boolean),
      };
      if (editingId) {
        await updatePortfolio({ id: editingId, body: payload }).unwrap();
        const successMsg = "Portofolio berhasil diperbarui.";
        setNotice(successMsg);
        notify.success(successMsg);
      } else {
        await createPortfolio(payload).unwrap();
        const successMsg = "Portofolio berhasil ditambahkan.";
        setNotice(successMsg);
        notify.success(successMsg);
      }
      setPortfolioOpen(false);
      setEditingId(null);
      setPortfolio(EMPTY_PORTFOLIO);
      refetch();
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan portofolio. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await deletePortfolio(id).unwrap();
      const successMsg = "Portofolio berhasil dihapus.";
      setNotice(successMsg);
      notify.success(successMsg);
      refetch();
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menghapus portofolio. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  return (
    <div className="space-y-5">
      {(error || notice) && (
        <div
          className={`rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm dark:bg-slate-900/50 ${
            error ? "text-[#DC2626]" : "text-[#118265]"
          }`}
        >
          {error || notice}
        </div>
      )}

      {!canBePublic && (
        <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs text-[var(--text-secondary)] dark:bg-slate-900/50">
          <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          Direktori publik hanya untuk alumni atau pengguna berusia minimal 18 tahun. Akun siswa aktif tidak dapat mempublikasikan profil.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-[#1688D4]" />
                Profil Alumni Saya
              </CardTitle>
              <Badge variant={profile?.is_public_profile ? "success" : "outline"}>
                {profile?.is_public_profile ? "Publik" : "Privat"}
              </Badge>
            </CardHeader>
            <CardContent>
              {profileLoading && !profile ? (
                <SectionPlaceholder layout="form" rows={5} label="Memuat profil alumni..." />
              ) : (
                <>
                  {!isAlumni && (
                    <p className="mb-3 text-xs text-[var(--text-muted)]">
                      Anda tidak memiliki peran alumni. Profil dapat dilihat tetapi tidak dapat disimpan.
                    </p>
                  )}
                  <form onSubmit={handleSave} className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Tahun Wisuda</label>
                        <Input
                          type="number"
                          min={1980}
                          max={2100}
                          value={form.graduation_batch}
                          onChange={(e) => setForm({ ...form, graduation_batch: e.target.value })}
                          placeholder="2025"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Headline</label>
                        <Input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} placeholder="Junior Backend Engineer" />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Pekerjaan Saat Ini</label>
                        <Input value={form.current_role} onChange={(e) => setForm({ ...form, current_role: e.target.value })} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Perusahaan / Kampus</label>
                        <Input value={form.company_or_campus} onChange={(e) => setForm({ ...form, company_or_campus: e.target.value })} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Domisili</label>
                        <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Bandung" />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">URL Foto Profil</label>
                        <Input value={form.avatar_url} onChange={(e) => setForm({ ...form, avatar_url: e.target.value })} placeholder="https://..." />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Tentang Saya</label>
                      <textarea
                        rows={3}
                        value={form.bio}
                        onChange={(e) => setForm({ ...form, bio: e.target.value })}
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Keahlian (pisah koma)</label>
                      <Input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="Rust, PostgreSQL, Desain UI" />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">LinkedIn</label>
                        <Input value={form.linkedin_url} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">GitHub</label>
                        <Input value={form.github_url} onChange={(e) => setForm({ ...form, github_url: e.target.value })} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Website</label>
                        <Input value={form.website_url} onChange={(e) => setForm({ ...form, website_url: e.target.value })} />
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={form.is_open_to_work}
                        onChange={(e) => setForm({ ...form, is_open_to_work: e.target.checked })}
                        className="h-4 w-4 accent-[#1688D4]"
                      />
                      Open to Work / Internship
                    </label>
                    {isAlumni && (
                      <div className="flex justify-end border-t border-[var(--border-subtle)] pt-3">
                        <Button type="submit" variant="electric" size="sm" disabled={saving}>
                          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                          Simpan Profil
                        </Button>
                      </div>
                    )}
                  </form>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {profile?.is_public_profile ? (
                  <UnlockKeyhole className="h-4 w-4 text-[#159B79]" />
                ) : (
                  <LockKeyhole className="h-4 w-4 text-[#FF9418]" />
                )}
                Gerbang Privasi UU PDP
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="space-y-2 rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs dark:bg-slate-900/50">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Eligible (alumni / usia ≥18)</span>
                  <Badge variant={profile?.eligible_for_public ? "success" : "danger"}>
                    {profile?.eligible_for_public ? "Ya" : "Tidak"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Persetujuan alumni_public_showcase</span>
                  <Badge variant={profile?.public_consent_granted ? "success" : "warning"}>
                    {profile?.public_consent_granted ? "Diberikan" : "Belum"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Visibilitas profil publik</span>
                  <Badge variant={profile?.is_public_profile ? "success" : "outline"}>
                    {profile?.is_public_profile ? "Aktif" : "Nonaktif"}
                  </Badge>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Profil Anda default privat. Aktifkan hanya jika Anda setuju menampilkan nama, kota, keahlian,
                E-Sertifikat terverifikasi, dan portofolio kepada publik serta recruiter. Persetujuan dapat dicabut kapan saja.
              </p>
              {canBePublic && (
                <div className="flex flex-col gap-2">
                  {!profile?.is_public_profile ? (
                    <Button variant="success" size="sm" onClick={handleEnablePublic} disabled={toggling || consenting}>
                      {(toggling || consenting) ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                      Saya Setuju & Aktifkan Showcase
                    </Button>
                  ) : (
                    <Button variant="destructive" size="sm" onClick={handleDisablePublic} disabled={toggling}>
                      <LockKeyhole className="h-4 w-4" /> Cabut Persetujuan & Sembunyikan
                    </Button>
                  )}
                </div>
              )}
              {profile?.verified_certificates?.length ? (
                <div className="border-t border-[var(--border-subtle)] pt-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold">
                    <Award className="h-3.5 w-3.5 text-[#FF9418]" /> E-Sertifikat Terverifikasi
                  </div>
                  {profile.verified_certificates.map((cert) => (
                    <div key={cert.id} className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                      <span className="truncate">{cert.title}</span>
                      <a href={cert.verification_path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#1688D4]">
                        {cert.certificate_number} <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BriefcaseBusiness className="h-4 w-4 text-[#7546B8]" />
            Portofolio Karya
          </CardTitle>
          {isAlumni && (
            <Button variant="electric" size="sm" onClick={() => openPortfolioForm()}>
              <Plus className="h-4 w-4" /> Tambah Portofolio
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {portfolioOpen && (
            <form onSubmit={handlePortfolioSubmit} className="space-y-3 rounded border border-[var(--border-subtle)] bg-slate-50 p-4 dark:bg-slate-900/50">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Judul Proyek</label>
                  <Input value={portfolio.title} onChange={(e) => setPortfolio({ ...portfolio, title: e.target.value })} required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Kategori</label>
                  <select
                    value={portfolio.category}
                    onChange={(e) => setPortfolio({ ...portfolio, category: e.target.value })}
                    className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                  >
                    <option value="project">Proyek</option>
                    <option value="design">Desain</option>
                    <option value="ai_product">Produk AI</option>
                    <option value="video">Video Demo</option>
                    <option value="other">Lainnya</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Ringkasan</label>
                <textarea
                  rows={2}
                  value={portfolio.summary}
                  onChange={(e) => setPortfolio({ ...portfolio, summary: e.target.value })}
                  className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Teknologi (koma)</label>
                  <Input
                    value={Array.isArray(portfolio.tech_stack) ? portfolio.tech_stack.join(", ") : ""}
                    onChange={(e) => setPortfolio({ ...portfolio, tech_stack: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                    placeholder="Rust, PostgreSQL"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Tautan Demo (https)</label>
                  <Input value={portfolio.project_url ?? ""} onChange={(e) => setPortfolio({ ...portfolio, project_url: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Repositori GitHub</label>
                  <Input value={portfolio.repo_url ?? ""} onChange={(e) => setPortfolio({ ...portfolio, repo_url: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Video Demo YouTube</label>
                  <Input value={portfolio.youtube_demo_url ?? ""} onChange={(e) => setPortfolio({ ...portfolio, youtube_demo_url: e.target.value })} />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={portfolio.is_featured ?? false}
                  onChange={(e) => setPortfolio({ ...portfolio, is_featured: e.target.checked })}
                  className="h-4 w-4 accent-[#1688D4]"
                />
                Tampilkan sebagai karya unggulan
              </label>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setPortfolioOpen(false)}>Batal</Button>
                <Button type="submit" variant="electric" size="sm" disabled={creatingPortfolio || updatingPortfolio}>
                  {(creatingPortfolio || updatingPortfolio) ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Simpan
                </Button>
              </div>
            </form>
          )}

          {portfoliosLoading ? (
            <SectionPlaceholder layout="cards" rows={3} label="Memuat portofolio..." />
          ) : (portfoliosRes?.data ?? []).length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">Belum ada portofolio. Tambahkan proyek, desain, atau produk AI Anda.</p>
          ) : null}
          {!portfoliosLoading && (portfoliosRes?.data ?? []).map((item) => (
            <div key={item.id} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</h4>
                    {item.is_featured && <Badge variant="orange">Unggulan</Badge>}
                    <Badge variant="outline">{item.category}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{item.summary}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.tech_stack.map((tech) => (
                      <span key={tech} className="rounded-sm bg-slate-100 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">{tech}</span>
                    ))}
                  </div>
                </div>
                {isAlumni && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openPortfolioForm(item)}>Ubah</Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(item.id)} disabled={deletingPortfolio}>
                      <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                    </Button>
                  </div>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-xs">
                {item.project_url && <a href={item.project_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#1688D4]"><Globe className="h-3 w-3" /> Demo</a>}
                {item.repo_url && <a href={item.repo_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#1688D4]"><Github className="h-3 w-3" /> Repo</a>}
                {item.youtube_demo_url && <a href={item.youtube_demo_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#1688D4]"><ExternalLink className="h-3 w-3" /> Video</a>}
                <span className="ml-auto text-[var(--text-muted)]">{formatShortDate(item.created_at)}</span>
              </div>
              {profile?.public_consent_granted && item.is_featured && (
                <div className="mt-2 flex items-center gap-1 text-[10px] text-[#159B79]">
                  <Linkedin className="h-3 w-3" /> Terlihat di Alumni Showcase
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
