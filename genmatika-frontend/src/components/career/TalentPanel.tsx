"use client";

import { useEffect, useState } from "react";
import {
  Award,
  BriefcaseBusiness,
  ExternalLink,
  Github,
  Globe,
  Loader2,
  MapPin,
  Search,
  UserRoundSearch,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  useGetPublicAlumniDetailQuery,
  useGetPublicAlumniQuery,
  useGetTalentDetailQuery,
  useSearchTalentQuery,
} from "@/store/api/baseApi";
import type { TableQueryParams } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import { formatShortDate, getInitials } from "@/lib/utils";

interface Props {
  isRecruiter: boolean;
}

export function TalentPanel({ isRecruiter }: Props) {
  const [search, setSearch] = useState("");
  const [skill, setSkill] = useState("");
  const [city, setCity] = useState("");
  const [batch, setBatch] = useState("");
  const [certificate, setCertificate] = useState("");
  const [openToWork, setOpenToWork] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const params: TableQueryParams = {
    page: 1,
    per_page: 20,
    search: search || undefined,
    skill: skill || undefined,
    city: city || undefined,
    batch: batch ? Number(batch) : undefined,
    certificate: certificate || undefined,
    open_to_work: openToWork || undefined,
  };

  const recruiterList = useSearchTalentQuery(params, { skip: !isRecruiter });
  const publicList = useGetPublicAlumniQuery(params, { skip: isRecruiter });
  const listRes = isRecruiter ? recruiterList.data : publicList.data;
  const isLoading = isRecruiter ? recruiterList.isLoading : publicList.isLoading;
  const listError = isRecruiter ? recruiterList.error : publicList.error;

  const recruiterDetail = useGetTalentDetailQuery(selectedId ?? "", { skip: !isRecruiter || !selectedId });
  const publicDetail = useGetPublicAlumniDetailQuery(selectedId ?? "", { skip: isRecruiter || !selectedId });
  const detail = isRecruiter ? recruiterDetail.data : publicDetail.data;
  const detailError = isRecruiter ? recruiterDetail.error : publicDetail.error;

  useEffect(() => {
    if (listError) {
      const msg = getApiErrorMessage(listError, "Gagal memuat daftar profil alumni. Silakan coba lagi.");
      notify.error(msg);
    }
  }, [listError]);

  useEffect(() => {
    if (detailError) {
      const msg = getApiErrorMessage(detailError, "Gagal memuat detail profil alumni. Silakan coba lagi.");
      notify.error(msg);
    }
  }, [detailError]);

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRoundSearch className="h-4 w-4 text-[#1688D4]" />
            {isRecruiter ? "Pencarian Talenta (Recruiter)" : "Alumni Showcase — Direktori Publik"}
          </CardTitle>
          <Badge variant="outline">{listRes?.meta?.total ?? 0} profil opt-in</Badge>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="absolute left-3 top-3 h-4 w-4 text-[var(--text-muted)]" />
              <Input
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau headline..."
              />
            </div>
            <Input value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="Keahlian, cth. Rust" />
            <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Domisili" />
            <Input value={batch} onChange={(e) => setBatch(e.target.value)} placeholder="Tahun wisuda" type="number" />
            <Input value={certificate} onChange={(e) => setCertificate(e.target.value)} placeholder="Nomor E-Sertifikat" />
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={openToWork}
                onChange={(e) => setOpenToWork(e.target.checked)}
                className="h-4 w-4 accent-[#1688D4]"
              />
              Open to Work / Internship
            </label>
          </div>
          <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs text-[var(--text-secondary)] dark:bg-slate-900/50">
            <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#159B79]" />
            Hanya profil dengan persetujuan <strong>alumni_public_showcase</strong> yang tampil. Mahasiswa aktif dan hasil asesmen privat tidak pernah diekspos.
          </div>
          {listError ? (
            <div className="rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-[#DC2626] dark:bg-slate-900/50">
              {getApiErrorMessage(listError, "Gagal memuat daftar profil alumni. Silakan coba lagi.")}
            </div>
          ) : null}
          {isLoading && (
            <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" /> Mencari profil...
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {(listRes?.data ?? []).map((alumni) => (
              <button
                key={alumni.id}
                type="button"
                onClick={() => setSelectedId(alumni.id)}
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded bg-[#0B2857] text-sm font-bold text-white">
                    {alumni.avatar_url ? (
                      <img src={alumni.avatar_url} alt="" className="h-11 w-11 rounded object-cover" />
                    ) : (
                      getInitials(alumni.full_name)
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-[var(--text-primary)]">{alumni.full_name}</span>
                      {alumni.verified_alumni_at && <Badge variant="success">Terverifikasi</Badge>}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{alumni.headline}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <MapPin className="h-3 w-3" /> {alumni.city || "-"}{" "}
                      {alumni.graduation_batch ? `• Batch ${alumni.graduation_batch}` : ""}
                    </p>
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-[var(--text-muted)]">{alumni.bio}</p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {alumni.skills.slice(0, 4).map((s) => (
                    <span key={s} className="rounded-sm bg-slate-100 px-1.5 py-0.5 text-[10px] text-[#1688D4] dark:bg-slate-800">{s}</span>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                  {alumni.is_open_to_work && <Badge variant="orange">Open to Work</Badge>}
                  <Badge variant="info">{alumni.verified_certificates.length} sertifikat</Badge>
                  <span className="ml-auto text-[11px] font-semibold text-[#1688D4]">Lihat Detail →</span>
                </div>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {selectedId && detail?.data && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BriefcaseBusiness className="h-4 w-4 text-[#1688D4]" />
              Detail Profil — {detail.data.full_name}
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}>Tutup</Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded bg-[#0B2857] text-lg font-bold text-white">
                {detail.data.avatar_url ? (
                  <img src={detail.data.avatar_url} alt="" className="h-14 w-14 rounded object-cover" />
                ) : (
                  getInitials(detail.data.full_name)
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">{detail.data.full_name}</h3>
                  {detail.data.verified_alumni_at && <Badge variant="success">Alumni Terverifikasi</Badge>}
                </div>
                <p className="text-sm text-[var(--text-secondary)]">{detail.data.headline}</p>
                <p className="text-xs text-[var(--text-muted)]">
                  {detail.data.current_role} · {detail.data.company_or_campus} · {detail.data.city}
                  {detail.data.graduation_batch ? ` · Batch ${detail.data.graduation_batch}` : ""}
                </p>
              </div>
              <div className="ml-auto flex flex-wrap gap-2">
                {detail.data.linkedin_url && <Button variant="outline" size="sm" asChild><a href={detail.data.linkedin_url} target="_blank" rel="noreferrer">LinkedIn</a></Button>}
                {detail.data.github_url && <Button variant="outline" size="sm" asChild><a href={detail.data.github_url} target="_blank" rel="noreferrer"><Github className="h-3.5 w-3.5" /> GitHub</a></Button>}
                {detail.data.website_url && <Button variant="outline" size="sm" asChild><a href={detail.data.website_url} target="_blank" rel="noreferrer"><Globe className="h-3.5 w-3.5" /> Website</a></Button>}
              </div>
            </div>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{detail.data.bio}</p>
            <div className="flex flex-wrap gap-1.5">
              {detail.data.skills.map((s) => (
                <span key={s} className="rounded-sm bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">{s}</span>
              ))}
            </div>
            {detail.data.verified_certificates.length > 0 && (
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
                  <Award className="h-3.5 w-3.5 text-[#FF9418]" /> E-Sertifikat Terverifikasi
                </h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {detail.data.verified_certificates.map((c) => (
                    <a
                      key={c.id}
                      href={c.verification_path}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
                    >
                      <span className="truncate">{c.title}</span>
                      <span className="ml-2 inline-flex items-center gap-1 text-[#1688D4]">
                        {c.certificate_number} <ExternalLink className="h-3 w-3" />
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            )}
            {detail.data.portfolios.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-semibold">Portofolio</h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  {detail.data.portfolios.map((p) => (
                    <div key={p.id} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{p.title}</span>
                        <Badge variant="outline">{p.category}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">{p.summary}</p>
                      <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
                        {p.project_url && <a href={p.project_url} target="_blank" rel="noreferrer" className="text-[#1688D4]">Demo</a>}
                        {p.repo_url && <a href={p.repo_url} target="_blank" rel="noreferrer" className="text-[#1688D4]">Repo</a>}
                        {p.youtube_demo_url && <a href={p.youtube_demo_url} target="_blank" rel="noreferrer" className="text-[#1688D4]">Video</a>}
                        <span className="ml-auto text-[var(--text-muted)]">{formatShortDate(p.created_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
