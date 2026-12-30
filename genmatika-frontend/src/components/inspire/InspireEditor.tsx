"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Flag,
  Loader2,
  MessageSquareQuote,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Swords,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionPlaceholder } from "@/components/ui/page-placeholder";
import {
  useAssistContentWithAiMutation,
  useCreateChallengeMutation,
  useCreateQuoteMutation,
  useCreateStoryMutation,
  useGetChallengesQuery,
  useGetQuotesQuery,
  useGetReportsQuery,
  useGetStoriesQuery,
  useResolveReportMutation,
  useUpdateChallengeMutation,
} from "@/store/api/baseApi";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";
import { formatShortDate } from "@/lib/utils";

type Section = "quotes" | "stories" | "challenges" | "reports";

export function InspireEditor() {
  const [section, setSection] = useState<Section>("reports");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [quote, setQuote] = useState({ content: "", author_name: "", theme_category: "motivasi", is_featured: false, status: "published" });
  const [story, setStory] = useState({ title: "", content: "", author_name: "", theme_category: "kisah_sukses", video_embed_url: "", status: "published" });
  const [challenge, setChallenge] = useState({
    title: "",
    description: "",
    start_date: "",
    end_date: "",
    points_reward: 25,
    status: "active",
  });
  const [aiSource, setAiSource] = useState("");
  const [aiKind, setAiKind] = useState("summarize");
  const [aiOutput, setAiOutput] = useState<string | null>(null);
  const [assistContent, { isLoading: assisting }] = useAssistContentWithAiMutation();
  const [resolveNotes, setResolveNotes] = useState<Record<string, string>>({});
  const [takeDown, setTakeDown] = useState<Record<string, boolean>>({});

  const { data: quotesRes, isLoading: quotesLoading } = useGetQuotesQuery({
    page: 1,
    per_page: 20,
    status: "published",
  });
  const { data: storiesRes, isLoading: storiesLoading } = useGetStoriesQuery({
    page: 1,
    per_page: 20,
    status: "published",
  });
  const { data: challengesRes, isLoading: challengesLoading } = useGetChallengesQuery({
    page: 1,
    per_page: 20,
  });
  const { data: reportsRes, isLoading: reportsLoading } = useGetReportsQuery({
    page: 1,
    per_page: 30,
  });
  const [createQuote, { isLoading: savingQuote }] = useCreateQuoteMutation();
  const [createStory, { isLoading: savingStory }] = useCreateStoryMutation();
  const [createChallenge, { isLoading: savingChallenge }] = useCreateChallengeMutation();
  const [updateChallenge] = useUpdateChallengeMutation();
  const [resolveReport, { isLoading: resolving }] = useResolveReportMutation();

  const flash = (message: string | null, err: boolean) => {
    setNotice(err ? null : message);
    setError(err ? message : null);
  };

  const handleQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quote.content.trim()) {
      notify.warning("Isi kutipan wajib diisi sebelum disimpan.");
      return;
    }
    try {
      await createQuote({
        content: quote.content.trim(),
        author_name: quote.author_name.trim() || undefined,
        theme_category: quote.theme_category.trim() || undefined,
        is_featured: quote.is_featured,
        status: quote.status,
      }).unwrap();
      setQuote({ content: "", author_name: "", theme_category: "motivasi", is_featured: false, status: "published" });
      const msg = "Kutipan berhasil dibuat.";
      flash(msg, false);
      notify.success(msg);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal membuat kutipan. Silakan coba lagi.");
      flash(msg, true);
      notify.error(msg);
    }
  };

  const handleStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!story.title.trim() || !story.content.trim()) {
      notify.warning("Judul dan isi kisah wajib diisi sebelum disimpan.");
      return;
    }
    try {
      await createStory({
        title: story.title.trim(),
        content: story.content.trim(),
        author_name: story.author_name.trim() || undefined,
        theme_category: story.theme_category.trim() || undefined,
        video_embed_url: story.video_embed_url.trim() || undefined,
        status: story.status,
      }).unwrap();
      setStory({ title: "", content: "", author_name: "", theme_category: "kisah_sukses", video_embed_url: "", status: "published" });
      const msg = "Kisah sukses berhasil dibuat.";
      flash(msg, false);
      notify.success(msg);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal membuat kisah sukses. Periksa kembali isian atau tautan YouTube Anda.");
      flash(msg, true);
      notify.error(msg);
    }
  };

  const handleChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge.title.trim() || !challenge.description.trim()) {
      notify.warning("Judul dan deskripsi tantangan wajib diisi.");
      return;
    }
    if (challenge.start_date && challenge.end_date && new Date(challenge.end_date) < new Date(challenge.start_date)) {
      notify.warning("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    if (!Number.isFinite(Number(challenge.points_reward)) || Number(challenge.points_reward) < 1) {
      notify.warning("Poin hadiah tantangan minimal 1.");
      return;
    }
    try {
      await createChallenge({
        title: challenge.title.trim(),
        description: challenge.description.trim(),
        start_date: challenge.start_date ? new Date(challenge.start_date).toISOString() : undefined,
        end_date: challenge.end_date ? new Date(challenge.end_date).toISOString() : undefined,
        points_reward: Number(challenge.points_reward),
        status: challenge.status,
      }).unwrap();
      setChallenge({ title: "", description: "", start_date: "", end_date: "", points_reward: 25, status: "active" });
      const msg = "Tantangan berhasil dibuat.";
      flash(msg, false);
      notify.success(msg);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal membuat tantangan. Silakan coba lagi.");
      flash(msg, true);
      notify.error(msg);
    }
  };

  const handleResolve = async (id: string, status: string) => {
    try {
      await resolveReport({
        id,
        body: {
          status,
          resolution_note: resolveNotes[id] || undefined,
          take_down: takeDown[id] || false,
        },
      }).unwrap();
      const label = status === "dismissed" ? "ditolak" : "diselesaikan";
      const msg = `Laporan berhasil ${label}.`;
      flash(msg, false);
      notify.success(msg);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal memperbarui laporan. Silakan coba lagi.");
      flash(msg, true);
      notify.error(msg);
    }
  };

  return (
    <div className="space-y-5">
      {(notice || error) && (
        <div
          className={`rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm dark:bg-slate-900/50 ${
            error ? "text-[#DC2626]" : "text-[#118265]"
          }`}
        >
          {error || notice}
        </div>
      )}

      <Card className="border-[var(--border-subtle)]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Sparkles className="h-4 w-4 text-[#7546B8]" /> AI Content Assistant
          </CardTitle>
          <Badge variant="purple">Bukan Keputusan Final</Badge>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-4">
            <textarea
              rows={2}
              value={aiSource}
              onChange={(e) => setAiSource(e.target.value)}
              placeholder="Teks sumber (berita, materi, atau ide konten)..."
              className="md:col-span-3 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
            />
            <div className="flex flex-col gap-2">
              <select
                value={aiKind}
                onChange={(e) => setAiKind(e.target.value)}
                className="h-9 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-xs"
              >
                <option value="summarize">Ringkas</option>
                <option value="idea">Ide Konten</option>
              </select>
              <Button
                variant="electric"
                size="sm"
                disabled={assisting}
                onClick={async () => {
                  if (!aiSource.trim()) {
                    notify.warning("Masukkan teks sumber terlebih dahulu agar AI dapat membantu menyusun draf.");
                    return;
                  }
                  setError(null);
                  try {
                    const res = await assistContent({ kind: aiKind, source_text: aiSource.trim() }).unwrap();
                    setAiOutput(res.data.output);
                    const msg = "Draf AI siap ditinjau dan disunting sebelum publish.";
                    setNotice(msg);
                    notify.success(msg);
                  } catch (err) {
                    const msg = getApiErrorMessage(err, "Gagal membuat draf konten AI. Silakan coba lagi.");
                    setError(msg);
                    notify.error(msg);
                  }
                }}
              >
                {assisting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Bantu Tulis
              </Button>
            </div>
          </div>
          {aiOutput && (
            <div className="rounded border border-[var(--border-subtle)] bg-slate-50 p-3 text-xs leading-relaxed text-[var(--text-secondary)] dark:bg-slate-900/50">
              {aiOutput}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {[
          { key: "reports" as const, label: `Antrean Laporan (${(reportsRes?.data ?? []).filter((r) => r.status === "open").length})`, icon: Flag },
          { key: "quotes" as const, label: "Kutipan", icon: MessageSquareQuote },
          { key: "stories" as const, label: "Kisah Sukses", icon: Plus },
          { key: "challenges" as const, label: "Tantangan", icon: Swords },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setSection(item.key)}
            className={`inline-flex items-center gap-2 rounded px-4 py-2 text-xs font-semibold cursor-pointer ${
              section === item.key ? "bg-[#0B2857] text-white" : "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            <item.icon className="h-4 w-4" /> {item.label}
          </button>
        ))}
      </div>

      {section === "reports" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#DC2626]" /> Moderasi Konten
            </CardTitle>
            <Badge variant="warning">{(reportsRes?.data ?? []).filter((r) => r.status === "open").length} menunggu</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            {reportsLoading ? (
              <SectionPlaceholder layout="list" rows={3} label="Memuat antrean laporan..." />
            ) : (reportsRes?.data ?? []).length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">Antrean laporan kosong.</p>
            ) : null}
            {!reportsLoading && reportsRes?.data?.map((report) => (
              <div key={report.id} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{report.reporter_name}</span>
                      <Badge variant="outline">{report.target_type}</Badge>
                      <Badge variant={report.status === "open" ? "warning" : "success"}>{report.status}</Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{report.reason}</p>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">Preview: {report.target_preview || "-"}</p>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">{formatShortDate(report.created_at)}</span>
                </div>
                {report.resolution_note && (
                  <p className="mt-2 rounded border border-[var(--border-subtle)] bg-slate-50 p-2 text-xs text-[var(--text-secondary)] dark:bg-slate-900/50">
                    <span className="font-semibold text-[#159B79]">{report.resolver_name || "Moderator"}:</span> {report.resolution_note}
                  </p>
                )}
                {report.status === "open" && (
                  <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                    <Input
                      value={resolveNotes[report.id] ?? ""}
                      onChange={(e) => setResolveNotes((prev) => ({ ...prev, [report.id]: e.target.value }))}
                      placeholder="Catatan penanganan moderator..."
                    />
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={takeDown[report.id] ?? false}
                        onChange={(e) => setTakeDown((prev) => ({ ...prev, [report.id]: e.target.checked }))}
                        className="h-4 w-4 accent-[#DC2626]"
                      />
                      Turunkan konten (take down)
                    </label>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => handleResolve(report.id, "dismissed")} disabled={resolving}>
                        Tolak Laporan
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => handleResolve(report.id, "resolved")} disabled={resolving}>
                        {resolving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                        Selesaikan
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {section === "quotes" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader><CardTitle>Buat Kutipan Baru</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleQuote} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Isi Kutipan</label>
                  <textarea rows={4} value={quote.content} onChange={(e) => setQuote({ ...quote, content: e.target.value })} className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm" required />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Penulis</label>
                    <Input value={quote.author_name} onChange={(e) => setQuote({ ...quote, author_name: e.target.value })} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Status</label>
                    <select value={quote.status} onChange={(e) => setQuote({ ...quote, status: e.target.value })} className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm">
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                    </select>
                  </div>
                </div>
                <Input value={quote.theme_category} onChange={(e) => setQuote({ ...quote, theme_category: e.target.value })} placeholder="Tema" />
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={quote.is_featured} onChange={(e) => setQuote({ ...quote, is_featured: e.target.checked })} className="h-4 w-4 accent-[#1688D4]" />
                  Jadikan kutipan unggulan
                </label>
                <Button type="submit" variant="electric" size="sm" disabled={savingQuote}>
                  {savingQuote ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Simpan Kutipan
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card className="lg:col-span-7">
            <CardHeader><CardTitle>Kutipan Terpublikasi</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {quotesLoading ? (
                <SectionPlaceholder layout="list" rows={3} label="Memuat daftar kutipan..." />
              ) : (quotesRes?.data ?? []).length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">Belum ada kutipan terpublikasi.</p>
              ) : (quotesRes?.data ?? []).map((q) => (
                <div key={q.id} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
                  <p className="text-sm text-[var(--text-primary)]">“{q.content}”</p>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <Badge variant="outline">{q.theme_category}</Badge>
                    {q.is_featured && <Badge variant="orange">Unggulan</Badge>}
                    <span className="ml-auto">{q.author_name}</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {section === "stories" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader><CardTitle>Buat Kisah Sukses</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleStory} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Judul</label>
                  <Input value={story.title} onChange={(e) => setStory({ ...story, title: e.target.value })} required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Cerita</label>
                  <textarea rows={5} value={story.content} onChange={(e) => setStory({ ...story, content: e.target.value })} className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm" required />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input value={story.author_name} onChange={(e) => setStory({ ...story, author_name: e.target.value })} placeholder="Penulis" />
                  <Input value={story.theme_category} onChange={(e) => setStory({ ...story, theme_category: e.target.value })} placeholder="Tema" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Tautan YouTube</label>
                  <Input value={story.video_embed_url} onChange={(e) => setStory({ ...story, video_embed_url: e.target.value })} placeholder="https://youtu.be/..." />
                </div>
                <select value={story.status} onChange={(e) => setStory({ ...story, status: e.target.value })} className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm">
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
                <Button type="submit" variant="electric" size="sm" disabled={savingStory}>
                  {savingStory ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Simpan Kisah
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card className="lg:col-span-7">
            <CardHeader><CardTitle>Kisah Terpublikasi</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {storiesLoading ? (
                <SectionPlaceholder layout="list" rows={3} label="Memuat daftar kisah..." />
              ) : (storiesRes?.data ?? []).length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">Belum ada kisah terpublikasi.</p>
              ) : (storiesRes?.data ?? []).map((s) => (
                <div key={s.id} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{s.title}</span>
                    {s.youtube_video_id && <Badge variant="danger">YouTube: {s.youtube_video_id}</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">{s.content}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {section === "challenges" && (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader><CardTitle>Buat Tantangan Mingguan</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleChallenge} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Judul</label>
                  <Input value={challenge.title} onChange={(e) => setChallenge({ ...challenge, title: e.target.value })} required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Deskripsi</label>
                  <textarea rows={3} value={challenge.description} onChange={(e) => setChallenge({ ...challenge, description: e.target.value })} className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm" required />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Mulai</label>
                    <Input type="datetime-local" value={challenge.start_date} onChange={(e) => setChallenge({ ...challenge, start_date: e.target.value })} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Selesai</label>
                    <Input type="datetime-local" value={challenge.end_date} onChange={(e) => setChallenge({ ...challenge, end_date: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Poin</label>
                    <Input type="number" min={1} value={challenge.points_reward} onChange={(e) => setChallenge({ ...challenge, points_reward: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Status</label>
                    <select value={challenge.status} onChange={(e) => setChallenge({ ...challenge, status: e.target.value })} className="h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm">
                      <option value="active">Active</option>
                      <option value="draft">Draft</option>
                    </select>
                  </div>
                </div>
                <Button type="submit" variant="electric" size="sm" disabled={savingChallenge}>
                  {savingChallenge ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Simpan Tantangan
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card className="lg:col-span-7">
            <CardHeader><CardTitle>Daftar Tantangan</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {challengesLoading ? (
                <SectionPlaceholder layout="list" rows={3} label="Memuat daftar tantangan..." />
              ) : (challengesRes?.data ?? []).length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">Belum ada tantangan.</p>
              ) : (challengesRes?.data ?? []).map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
                  <div>
                    <span className="text-sm font-semibold">{c.title}</span>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">{c.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="orange">+{c.points_reward}</Badge>
                    <select
                      value={c.status}
                      onChange={async (e) => {
                        try {
                          await updateChallenge({ id: c.id, body: { status: e.target.value } }).unwrap();
                          const msg = "Status tantangan berhasil diperbarui.";
                          flash(msg, false);
                          notify.success(msg);
                        } catch (err) {
                          const msg = getApiErrorMessage(err, "Gagal memperbarui status tantangan. Silakan coba lagi.");
                          flash(msg, true);
                          notify.error(msg);
                        }
                      }}
                      className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-xs"
                    >
                      <option value="active">Active</option>
                      <option value="completed">Completed</option>
                      <option value="draft">Draft</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
