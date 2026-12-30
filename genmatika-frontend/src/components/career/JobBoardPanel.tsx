"use client";

import { useState } from "react";
import {
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  MapPin,
  Plus,
  Send,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionPlaceholder } from "@/components/ui/page-placeholder";
import {
  useApplyToJobMutation,
  useCreateJobMutation,
  useGetJobApplicationsQuery,
  useGetJobQuery,
  useGetJobsQuery,
  useGetMyAlumniProfileQuery,
  useUpdateApplicationStatusMutation,
  useUpdateJobMutation,
} from "@/store/api/baseApi";
import { useAppSelector } from "@/store";
import type { TableQueryParams } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import { formatShortDate } from "@/lib/utils";

interface Props {
  isRecruiter: boolean;
  canApply: boolean;
  isAdminManage?: boolean;
}

const JOB_TYPES: Record<string, string> = {
  internship: "Magang",
  full_time: "Penuh Waktu",
  part_time: "Paruh Waktu",
  freelance: "Freelance",
};
const WORK_MODES: Record<string, string> = {
  onsite: "Onsite",
  hybrid: "Hybrid",
  remote: "Remote",
};
const APP_STATUS: Record<string, { label: string; variant: "warning" | "info" | "success" | "danger" | "outline" | "purple" }> = {
  applied: { label: "Dikirim", variant: "warning" },
  shortlisted: { label: "Lolos Seleksi", variant: "info" },
  interview: { label: "Wawancara", variant: "purple" },
  accepted: { label: "Diterima", variant: "success" },
  rejected: { label: "Ditolak", variant: "danger" },
};

export function JobBoardPanel({ isRecruiter, canApply, isAdminManage = false }: Props) {
  const currentUserId = useAppSelector((s) => s.auth.user?.id);
  const canManageJobs = isRecruiter || isAdminManage;
  const [tab, setTab] = useState<"jobs" | "applications" | "manage">(
    isAdminManage ? "manage" : "jobs",
  );
  const [search, setSearch] = useState("");
  const [jobType, setJobType] = useState("");
  const [workMode, setWorkMode] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [coverNote, setCoverNote] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [jobForm, setJobForm] = useState({
    company_name: "",
    industry_sector: "Teknologi",
    company_city: "",
    title: "",
    job_type: "internship",
    work_mode: "remote",
    location: "",
    description: "",
    required_skills: "",
    deadline_at: "",
  });

  const listParams: TableQueryParams = {
    page: 1,
    per_page: 50,
    search: search || undefined,
    job_type: jobType || undefined,
    work_mode: workMode || undefined,
  };
  const { data: jobsRes, isLoading } = useGetJobsQuery(listParams);
  const myJobsRes = useGetJobsQuery(
    { page: 1, per_page: 50, mine: true },
    { skip: !isRecruiter || isAdminManage },
  );
  const { data: jobDetailRes } = useGetJobQuery(selectedId ?? "", { skip: !selectedId });
  const { data: applicationsRes } = useGetJobApplicationsQuery({ page: 1, per_page: 50 });
  const { data: myAlumniProfile } = useGetMyAlumniProfileQuery(undefined, { skip: !canApply });
  const [applyToJob, { isLoading: applying }] = useApplyToJobMutation();
  const [createJob, { isLoading: creating }] = useCreateJobMutation();
  const [updateJob] = useUpdateJobMutation();
  const [updateStatus] = useUpdateApplicationStatusMutation();

  const jobs = jobsRes?.data ?? [];
  const managedJobs = isAdminManage ? jobs : (myJobsRes.data?.data ?? []);
  const detail = jobDetailRes?.data;
  const applications = applicationsRes?.data ?? [];
  const ownApplications = currentUserId
    ? applications.filter((a) => a.applicant_id === currentUserId)
    : applications;

  const handleApply = async () => {
    if (!selectedId) return;
    setError(null);
    setNotice(null);
    try {
      await applyToJob({ id: selectedId, body: { cover_note: coverNote } }).unwrap();
      const successMsg = "Lamaran berhasil dikirim menggunakan profil GENMATIKA Anda.";
      setNotice(successMsg);
      notify.success(successMsg);
      setCoverNote("");
      setSelectedId(null);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal mengirim lamaran. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobForm.company_name.trim() || !jobForm.title.trim() || !jobForm.location.trim()) {
      const warnMsg = "Nama perusahaan, judul lowongan, dan lokasi wajib diisi.";
      setError(warnMsg);
      notify.warning(warnMsg);
      return;
    }
    setError(null);
    try {
      await createJob({
        company_name: jobForm.company_name,
        industry_sector: jobForm.industry_sector,
        company_city: jobForm.company_city,
        title: jobForm.title,
        job_type: jobForm.job_type,
        work_mode: jobForm.work_mode,
        location: jobForm.location,
        description: jobForm.description,
        required_skills: jobForm.required_skills.split(",").map((s) => s.trim()).filter(Boolean),
        deadline_at: jobForm.deadline_at ? new Date(jobForm.deadline_at).toISOString() : undefined,
      }).unwrap();
      setCreateOpen(false);
      const successMsg = "Lowongan berhasil dipublikasikan.";
      setNotice(successMsg);
      notify.success(successMsg);
      setJobForm({
        company_name: "",
        industry_sector: "Teknologi",
        company_city: "",
        title: "",
        job_type: "internship",
        work_mode: "remote",
        location: "",
        description: "",
        required_skills: "",
        deadline_at: "",
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal mempublikasikan lowongan. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  return (
    <div className="space-y-5">
      {(error || notice) && (
        <div className={`rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm dark:bg-slate-900/50 ${error ? "text-[#DC2626]" : "text-[#118265]"}`}>
          {error || notice}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {[
          { key: "jobs" as const, label: `Papan Lowongan (${jobsRes?.meta?.total ?? 0})`, icon: BriefcaseBusiness },
          ...(canApply ? [{ key: "applications" as const, label: `Lamaran Saya (${ownApplications.length})`, icon: ClipboardCheck }] : []),
          ...(canManageJobs ? [{ key: "manage" as const, label: `${isAdminManage ? "Kelola Lowongan & Pelamar" : "Lowongan Saya"} (${managedJobs.length})`, icon: Building2 }] : []),
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex cursor-pointer items-center gap-2 rounded px-4 py-2 text-xs font-semibold transition-colors ${
              tab === item.key
                ? "bg-[#0B2857] text-white"
                : "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800/60"
            }`}
          >
            <item.icon className="h-4 w-4" /> {item.label}
          </button>
        ))}
        {canManageJobs && (
          <Button variant="cta" size="sm" className="ml-auto" onClick={() => setCreateOpen((v) => !v)}>
            <Plus className="h-4 w-4" /> Pasang Lowongan
          </Button>
        )}
      </div>

      {createOpen && canManageJobs && (
        <Card>
          <CardHeader><CardTitle>Pasang Lowongan Baru</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCreateJob} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Nama Perusahaan</label>
                  <Input value={jobForm.company_name} onChange={(e) => setJobForm({ ...jobForm, company_name: e.target.value })} required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Sektor Industri</label>
                  <Input value={jobForm.industry_sector} onChange={(e) => setJobForm({ ...jobForm, industry_sector: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Kota Perusahaan</label>
                  <Input value={jobForm.company_city} onChange={(e) => setJobForm({ ...jobForm, company_city: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Judul Lowongan</label>
                  <Input value={jobForm.title} onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })} required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Tipe Pekerjaan</label>
                  <select value={jobForm.job_type} onChange={(e) => setJobForm({ ...jobForm, job_type: e.target.value })} className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm">
                    {Object.entries(JOB_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Mode Kerja</label>
                  <select value={jobForm.work_mode} onChange={(e) => setJobForm({ ...jobForm, work_mode: e.target.value })} className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm">
                    {Object.entries(WORK_MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Lokasi</label>
                  <Input value={jobForm.location} onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })} required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Tenggat (opsional)</label>
                  <Input type="datetime-local" value={jobForm.deadline_at} onChange={(e) => setJobForm({ ...jobForm, deadline_at: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Deskripsi</label>
                <textarea rows={3} value={jobForm.description} onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })} className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Keahlian Diminta (pisah koma)</label>
                <Input value={jobForm.required_skills} onChange={(e) => setJobForm({ ...jobForm, required_skills: e.target.value })} placeholder="Rust, SQL, Desain UI" />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Batal</Button>
                <Button type="submit" variant="cta" size="sm" disabled={creating}>
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Publikasikan
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === "jobs" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <div className="grid gap-2 sm:grid-cols-3">
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari posisi atau perusahaan..." />
              <select value={jobType} onChange={(e) => setJobType(e.target.value)} className="h-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm">
                <option value="">Semua Tipe</option>
                {Object.entries(JOB_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select value={workMode} onChange={(e) => setWorkMode(e.target.value)} className="h-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm">
                <option value="">Semua Mode</option>
                {Object.entries(WORK_MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            {isLoading && (
              <SectionPlaceholder layout="list" rows={4} label="Memuat daftar lowongan..." />
            )}
            {jobs.map((job) => (
              <button
                key={job.id}
                type="button"
                onClick={() => setSelectedId(job.id)}
                className={`w-full cursor-pointer rounded border border-[var(--border-subtle)] p-4 text-left transition-colors ${
                  selectedId === job.id
                    ? "bg-slate-100 dark:bg-slate-800/70"
                    : "bg-[var(--bg-card)] hover:bg-slate-50 dark:hover:bg-slate-900/50"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">{job.title}</span>
                      {job.has_applied && <Badge variant="success">Sudah Melamar</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {job.company_name} · {job.industry_sector}
                    </p>
                  </div>
                  <Badge variant="orange">{JOB_TYPES[job.job_type] ?? job.job_type}</Badge>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {job.location}</span>
                  <span className="inline-flex items-center gap-1"><BriefcaseBusiness className="h-3 w-3" /> {WORK_MODES[job.work_mode] ?? job.work_mode}</span>
                  {job.deadline_at && <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {formatShortDate(job.deadline_at)}</span>}
                  <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" /> {job.applications_count} pelamar</span>
                </div>
              </button>
            ))}
          </div>
          <div className="lg:col-span-5">
            <Card>
              <CardHeader><CardTitle>Detail Lowongan</CardTitle></CardHeader>
              <CardContent>
                {!detail && <p className="text-sm text-[var(--text-muted)]">Pilih lowongan untuk melihat detail dan melamar.</p>}
                {detail && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[var(--text-primary)]">{detail.title}</h3>
                      <Badge variant="info">{WORK_MODES[detail.work_mode] ?? detail.work_mode}</Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{detail.company_name} · {detail.location}</p>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{detail.description}</p>
                    <div>
                      <h4 className="text-xs font-semibold">Keahlian yang dibutuhkan</h4>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {detail.required_skills.map((s) => <span key={s} className="rounded-sm bg-slate-100 px-2 py-0.5 text-[11px] text-[#1688D4] dark:bg-slate-800">{s}</span>)}
                      </div>
                    </div>
                    {canApply && !detail.has_applied && (
                      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                        <label className="block text-xs font-semibold">Catatan Lamaran</label>
                        <textarea rows={3} value={coverNote} onChange={(e) => setCoverNote(e.target.value)} placeholder="Ceritakan mengapa Anda cocok..." className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm" />
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Lamaran menggunakan profil & portofolio GENMATIKA Anda
                          {myAlumniProfile?.data ? ` (${myAlumniProfile.data.headline}).` : ". Lengkapi profil alumni untuk hasil terbaik."}
                        </p>
                        <Button variant="cta" size="sm" className="w-full" onClick={handleApply} disabled={applying}>
                          {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                          Kirim Lamaran
                        </Button>
                      </div>
                    )}
                    {detail.has_applied && (
                      <div className="flex items-center gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs text-[#118265] dark:bg-slate-900/50">
                        <CheckCircle2 className="h-4 w-4" /> Anda sudah melamar lowongan ini.
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === "applications" && canApply && (
        <Card>
          <CardHeader><CardTitle>Riwayat Lamaran Saya</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {ownApplications.length === 0 && <p className="text-sm text-[var(--text-muted)]">Belum ada lamaran.</p>}
            {ownApplications.map((app) => {
              const status = APP_STATUS[app.status] ?? { label: app.status, variant: "outline" as const };
              return (
                <div key={app.id} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-semibold text-[var(--text-primary)]">{app.job_title}</span>
                      <p className="text-xs text-[var(--text-muted)]">{app.company_name} · {formatShortDate(app.applied_at)}</p>
                    </div>
                    <Badge variant={status.variant}>{status.label}</Badge>
                  </div>
                  <p className="mt-2 text-xs text-[var(--text-secondary)]">{app.cover_note}</p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {tab === "manage" && canManageJobs && (
        <div className="space-y-3">
          {managedJobs.map((job) => (
            <Card key={job.id}>
              <CardHeader>
                <CardTitle className="text-sm">{job.title}</CardTitle>
                <div className="flex items-center gap-2">
                  <Badge variant={job.status === "open" ? "success" : "warning"}>{job.status}</Badge>
                  <select
                    value={job.status}
                    onChange={async (e) => {
                      setError(null);
                      try {
                        await updateJob({ id: job.id, body: { status: e.target.value } }).unwrap();
                        notify.success("Status lowongan berhasil diperbarui.");
                      } catch (err) {
                        const msg = getApiErrorMessage(err, "Gagal memperbarui status lowongan. Silakan coba lagi.");
                        setError(msg);
                        notify.error(msg);
                      }
                    }}
                    className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-xs"
                  >
                    <option value="open">Buka</option>
                    <option value="draft">Draft</option>
                    <option value="closed">Tutup</option>
                  </select>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-[var(--text-muted)]">{job.company_name} · {job.applications_count} pelamar</p>
                <div className="mt-3 space-y-2">
                  {applications.filter((a) => a.job_posting_id === job.id).map((app) => {
                    const st = APP_STATUS[app.status] ?? { label: app.status, variant: "outline" as const };
                    return (
                      <div key={app.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-xs">
                        <div>
                          <span className="font-semibold">{app.applicant_name}</span>
                          {app.applicant_headline && <span className="ml-2 text-[var(--text-muted)]">{app.applicant_headline}</span>}
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {app.applicant_skills.slice(0, 4).map((s) => <span key={s} className="rounded-sm bg-slate-100 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">{s}</span>)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={st.variant}>{st.label}</Badge>
                          <select
                            value={app.status}
                            onChange={async (e) => {
                              setError(null);
                              try {
                                await updateStatus({ id: app.id, body: { status: e.target.value } }).unwrap();
                                notify.success("Status lamaran berhasil diperbarui.");
                              } catch (err) {
                                const msg = getApiErrorMessage(err, "Gagal memperbarui status lamaran. Silakan coba lagi.");
                                setError(msg);
                                notify.error(msg);
                              }
                            }}
                            className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-xs"
                          >
                            {Object.keys(APP_STATUS).map((k) => <option key={k} value={k}>{APP_STATUS[k].label}</option>)}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                  {applications.filter((a) => a.job_posting_id === job.id).length === 0 && (
                    <p className="text-xs text-[var(--text-muted)]">Belum ada pelamar untuk lowongan ini.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          {managedJobs.length === 0 && (
            <Card><CardContent><p className="text-sm text-[var(--text-muted)]">Belum ada lowongan yang tersedia untuk dikelola.</p></CardContent></Card>
          )}
        </div>
      )}
    </div>
  );
}
