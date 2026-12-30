"use client";

import { useState } from "react";
import { CheckCircle2, FileCheck2, Library, Loader2, Save, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionPlaceholder } from "@/components/ui/page-placeholder";
import { CareerRadarChart } from "@/components/career/CareerRadarChart";
import {
  useGetCareerReferencesQuery,
  useGetCareerResultsQuery,
  useReviewCareerResultMutation,
  useUpsertCareerReferenceMutation,
} from "@/store/api/baseApi";
import type { CareerResult } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import { formatShortDate } from "@/lib/utils";

export function CareerAdvisorPanel() {
  const [search, setSearch] = useState("");
  const [reviewStatus, setReviewStatus] = useState("pending");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Reference form
  const [refType, setRefType] = useState("career_field");
  const [refTitle, setRefTitle] = useState("");
  const [refDescription, setRefDescription] = useState("");
  const [refSkills, setRefSkills] = useState("");
  const [refCodes, setRefCodes] = useState("");
  const [refCitation, setRefCitation] = useState("");

  const { data: queueRes, isLoading } = useGetCareerResultsQuery({
    page: 1,
    per_page: 30,
    search,
    review_status: reviewStatus === "all" ? undefined : reviewStatus,
  });
  const { data: refsRes } = useGetCareerReferencesQuery();
  const [reviewResult, { isLoading: reviewing }] = useReviewCareerResultMutation();
  const [upsertRef, { isLoading: savingRef }] = useUpsertCareerReferenceMutation();

  const results = queueRes?.data ?? [];
  const selected = results.find((r) => r.id === selectedId) ?? null;

  const handleReview = async (result: CareerResult) => {
    if (notes.trim().length < 10) {
      const warnMsg = "Catatan tinjauan minimal 10 karakter.";
      setError(warnMsg);
      notify.warning(warnMsg);
      return;
    }
    setError(null);
    try {
      await reviewResult({
        id: result.id,
        body: { advisor_notes: notes, review_status: "reviewed" },
      }).unwrap();
      notify.success("Tinjauan hasil asesmen berhasil disimpan.");
      setNotes("");
      setSelectedId(null);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan tinjauan hasil asesmen. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  const handleReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refTitle.trim() || !refDescription.trim() || !refCitation.trim()) {
      const warnMsg = "Judul, deskripsi, dan sumber rujukan wajib diisi.";
      setError(warnMsg);
      notify.warning(warnMsg);
      return;
    }
    setError(null);
    try {
      await upsertRef({
        ref_type: refType,
        title: refTitle,
        description: refDescription,
        required_skills: refSkills.split(",").map((s) => s.trim()).filter(Boolean),
        dimension_codes: refCodes.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
        source_citation: refCitation,
      }).unwrap();
      notify.success("Rujukan karier berhasil disimpan.");
      setRefTitle("");
      setRefDescription("");
      setRefSkills("");
      setRefCodes("");
      setRefCitation("");
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menyimpan rujukan karier. Silakan coba lagi.");
      setError(msg);
      notify.error(msg);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-[#DC2626] dark:bg-slate-900/50">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-[#1688D4]" />
                Antrean Tinjauan Hasil Asesmen
              </CardTitle>
              <Badge variant="warning">{results.length} hasil</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama siswa atau ringkasan..."
                />
                <select
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value)}
                  className="h-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                >
                  <option value="pending">Menunggu Tinjauan</option>
                  <option value="reviewed">Sudah Ditinjau</option>
                  <option value="all">Semua</option>
                </select>
              </div>
              {isLoading ? (
                <SectionPlaceholder
                  layout="list"
                  rows={4}
                  label="Memuat antrean review karier..."
                />
              ) : results.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  Tidak ada hasil asesmen pada filter ini.
                </p>
              ) : null}
              {!isLoading && results.map((item) => (
                <div key={item.id} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.student_name}
                        </span>
                        <Badge variant="outline">{item.assessment_type_code}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {item.assessment_type_name} · {item.instrument_version} · {formatShortDate(item.generated_at)}
                      </p>
                    </div>
                    <Badge variant={item.review_status === "reviewed" ? "success" : "warning"}>
                      {item.review_status}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.summary_text}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.dimension_scores.slice(0, 4).map((d) => (
                      <span key={d.dimension_code} className="rounded-sm bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-[#1688D4] dark:bg-slate-800">
                        {d.dimension_code}: {Math.round(d.percentage)}%
                      </span>
                    ))}
                  </div>
                  {item.advisor_notes && (
                    <p className="mt-2 rounded border border-[var(--border-subtle)] bg-slate-50 p-2 text-xs text-[var(--text-secondary)] dark:bg-slate-900/50">
                      <span className="font-semibold text-[#159B79]">Catatan:</span> {item.advisor_notes}
                    </p>
                  )}
                  <div className="mt-3 flex justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectedId(item.id);
                        setNotes(item.advisor_notes ?? "");
                      }}
                    >
                      Lihat Detail
                    </Button>
                    {item.review_status !== "reviewed" && (
                      <Button variant="electric" size="sm" onClick={() => {
                        setSelectedId(item.id);
                        setNotes(item.advisor_notes ?? "");
                      }}>
                        <ShieldCheck className="h-3.5 w-3.5" /> Tinjau
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {selected && (
            <Card>
              <CardHeader>
                <CardTitle>Tinjauan — {selected.student_name}</CardTitle>
                <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}>Tutup</Button>
              </CardHeader>
              <CardContent className="space-y-4">
                <CareerRadarChart scores={selected.dimension_scores} />
                <div>
                  <label className="mb-1 block text-xs font-semibold">Catatan untuk Siswa</label>
                  <textarea
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Berikan interpretasi, kekuatan, dan saran pengembangan..."
                    className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setSelectedId(null)}>Batal</Button>
                  <Button
                    variant="success"
                    size="sm"
                    onClick={() => handleReview(selected)}
                    disabled={reviewing}
                  >
                    {reviewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    Simpan Tinjauan
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Library className="h-4 w-4 text-[#7546B8]" />
                Basis Rujukan Karier
              </CardTitle>
              <Badge variant="outline">{refsRes?.data?.length ?? 0} entri</Badge>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleReference} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Tipe</label>
                    <select
                      value={refType}
                      onChange={(e) => setRefType(e.target.value)}
                      className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-sm"
                    >
                      <option value="career_field">Bidang Karier</option>
                      <option value="major">Jurusan</option>
                      <option value="occupation">Profesi</option>
                      <option value="education_pathway">Jalur Pendidikan</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Judul</label>
                    <Input value={refTitle} onChange={(e) => setRefTitle(e.target.value)} required />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Deskripsi</label>
                  <textarea
                    rows={2}
                    value={refDescription}
                    onChange={(e) => setRefDescription(e.target.value)}
                    className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 text-sm"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Keahlian (koma)</label>
                    <Input value={refSkills} onChange={(e) => setRefSkills(e.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Dimensi (koma)</label>
                    <Input value={refCodes} onChange={(e) => setRefCodes(e.target.value)} placeholder="R, I, C" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Sumber Rujukan</label>
                  <Input value={refCitation} onChange={(e) => setRefCitation(e.target.value)} required />
                </div>
                <Button type="submit" variant="electric" size="sm" disabled={savingRef}>
                  {savingRef ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Simpan Rujukan
                </Button>
              </form>
              <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                {(refsRes?.data ?? []).slice(0, 6).map((ref) => (
                  <div key={ref.id} className="rounded border border-[var(--border-subtle)] bg-slate-50 p-2.5 text-xs dark:bg-slate-900/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">{ref.title}</span>
                      <Badge variant="outline">{ref.ref_type.replace("_", " ")}</Badge>
                    </div>
                    <p className="mt-1 text-[var(--text-muted)]">{ref.source_citation}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
