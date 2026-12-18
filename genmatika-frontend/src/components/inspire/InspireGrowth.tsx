"use client";

import { useState } from "react";
import {
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Flame,
  Loader2,
  PenLine,
  Sparkles,
  Star,
  Target,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  useCreateReflectionMutation,
  useGetChallengesQuery,
  useGetMyAchievementsQuery,
  useGetReflectionsQuery,
} from "@/store/api/baseApi";
import { formatShortDate } from "@/lib/utils";

const MOODS = ["senang", "bangga", "penasaran", "lelah", "bersyukur"];

export function InspireGrowth() {
  const [challengeFilter, setChallengeFilter] = useState("active");
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const [reflectionChallenge, setReflectionChallenge] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [mood, setMood] = useState("senang");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: achievementsRes, isLoading: pointsLoading } = useGetMyAchievementsQuery();
  const { data: challengesRes } = useGetChallengesQuery({
    page: 1,
    per_page: 30,
    status: challengeFilter === "all" ? undefined : challengeFilter,
  });
  const { data: reflectionsRes } = useGetReflectionsQuery({ page: 1, per_page: 30 });
  const [createReflection, { isLoading: submitting }] = useCreateReflectionMutation();

  const achievements = achievementsRes?.data;
  const challenges = challengesRes?.data ?? [];
  const reflections = reflectionsRes?.data ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await createReflection({
        challenge_id: reflectionChallenge || undefined,
        content,
        mood_tag: mood,
      }).unwrap();
      setNotice(`Refleksi tersimpan. +${res.data.points_awarded} poin untuk Anda!`);
      setContent("");
      setReflectionChallenge(null);
      setReflectionOpen(false);
    } catch (err) {
      const apiErr = err as { data?: { message?: string } };
      setError(apiErr?.data?.message || "Gagal menyimpan refleksi.");
    }
  };

  const progress = achievements
    ? Math.min(100, Math.round((achievements.total_points / Math.max(achievements.next_level_points, 1)) * 100))
    : 0;

  return (
    <div className="space-y-5">
      {(notice || error) && (
        <div className={`rounded-lg px-4 py-3 text-sm ${error ? "bg-red-50 text-[#DC2626] dark:bg-red-950/40" : "bg-[#159B79]/10 text-[#118265]"}`}>
          {error || notice}
        </div>
      )}

      <Card className="border-[#7546B8]/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#FF9418]" />
            Pencapaian Saya — Gamifikasi Sehat
          </CardTitle>
          <Badge variant="purple">Level {achievements?.level ?? 1}</Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {pointsLoading ? (
            <p className="text-sm text-[var(--text-muted)]">Memuat pencapaian...</p>
          ) : achievements ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl bg-[#0B2857] p-4 text-white">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-white/70">Total Poin</span>
                    <Star className="h-4 w-4 text-[#FF9418]" />
                  </div>
                  <div className="mt-2 text-2xl font-bold">{achievements.total_points}</div>
                  <div className="mt-1 text-[11px] text-white/60">{achievements.level_title}</div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[var(--text-secondary)]">Streak Saat Ini</span>
                    <Flame className="h-4 w-4 text-[#FF9418]" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{achievements.current_streak_days} hari</div>
                  <div className="mt-1 text-[11px] text-[var(--text-muted)]">Terpanjang {achievements.longest_streak_days} hari</div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[var(--text-secondary)]">Refleksi</span>
                    <PenLine className="h-4 w-4 text-[#1688D4]" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{achievements.reflection_count}</div>
                  <div className="mt-1 text-[11px] text-[var(--text-muted)]">Jurnal pribadi</div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[var(--text-secondary)]">Tantangan Selesai</span>
                    <Target className="h-4 w-4 text-[#159B79]" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{achievements.challenge_completion_count}</div>
                  <div className="mt-1 text-[11px] text-[var(--text-muted)]">Poin ke level berikutnya {achievements.next_level_points}</div>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">Progres ke Level {achievements.level + 1}</span>
                  <span className="text-[var(--text-muted)]">{progress}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div className="h-full rounded-full bg-gradient-to-r from-[#1688D4] to-[#7546B8]" style={{ width: `${progress}%` }} />
                </div>
              </div>

              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
                  <Award className="h-3.5 w-3.5 text-[#FF9418]" /> Lencana Pencapaian
                </h4>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {achievements.achievements.map((badge) => (
                    <div
                      key={badge.id}
                      className={`flex items-start gap-3 rounded-lg border p-3 ${
                        badge.earned ? "border-[#159B79]/40 bg-[#159B79]/5" : "border-[var(--border-subtle)] opacity-60"
                      }`}
                    >
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${badge.earned ? "bg-[#FF9418]/15" : "bg-slate-200 dark:bg-slate-700"}`}>
                        <Sparkles className={`h-4 w-4 ${badge.earned ? "text-[#FF9418]" : "text-[var(--text-muted)]"}`} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{badge.name}</span>
                          {badge.earned && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#159B79]" />}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{badge.description}</p>
                        <div className="mt-1 flex items-center gap-2 text-[10px]">
                          <Badge variant={badge.earned ? "success" : "outline"}>+{badge.points} poin</Badge>
                          {badge.earned_at && <span className="text-[var(--text-muted)]">{formatShortDate(badge.earned_at)}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-3">
                <h4 className="mb-2 text-xs font-semibold">Riwayat Poin Terbaru</h4>
                <div className="flex flex-wrap gap-2">
                  {achievements.recent_points.slice(0, 8).map((p) => (
                    <span key={p.id} className="rounded-md bg-slate-100 px-2 py-1 text-[11px] dark:bg-slate-800">
                      <strong className="text-[#159B79]">+{p.points}</strong>{" "}
                      <span className="text-[var(--text-muted)]">{p.source_type.replace(/_/g, " ")}</span>
                    </span>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">Data pencapaian tidak tersedia.</p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-4 w-4 text-[#159B79]" />
                Tantangan Mingguan
              </CardTitle>
              <select
                value={challengeFilter}
                onChange={(e) => setChallengeFilter(e.target.value)}
                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-xs"
              >
                <option value="active">Aktif</option>
                <option value="completed">Selesai</option>
                <option value="all">Semua</option>
              </select>
            </CardHeader>
            <CardContent className="space-y-3">
              {challenges.length === 0 && <p className="text-sm text-[var(--text-muted)]">Belum ada tantangan.</p>}
              {challenges.map((challenge) => (
                <div key={challenge.id} className="rounded-xl border border-[var(--border-subtle)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">{challenge.title}</h3>
                        {challenge.has_submitted && <Badge variant="success">Sudah Diikuti</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{challenge.description}</p>
                    </div>
                    <Badge variant="orange">+{challenge.points_reward} poin</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {formatShortDate(challenge.start_date)} — {formatShortDate(challenge.end_date)}</span>
                    <Badge variant="outline">{challenge.status}</Badge>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button
                      variant={challenge.has_submitted ? "outline" : "electric"}
                      size="sm"
                      onClick={() => {
                        setReflectionChallenge(challenge.id);
                        setReflectionOpen(true);
                        setError(null);
                      }}
                    >
                      {challenge.has_submitted ? "Tambah Refleksi Lain" : "Ikuti & Tulis Refleksi"}
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-3 lg:col-span-5">
          {reflectionOpen && (
            <Card className="border-[#1688D4]/50">
              <CardHeader>
                <CardTitle className="text-sm">
                  Tulis Refleksi{reflectionChallenge ? " — Tantangan" : " Baru"}
                </CardTitle>
                <Button variant="ghost" size="sm" onClick={() => setReflectionOpen(false)}>Tutup</Button>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Catatan Refleksi</label>
                    <textarea
                      rows={4}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Apa yang Anda pelajari hari ini?"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Suasana Hati</label>
                    <div className="flex flex-wrap gap-1.5">
                      {MOODS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMood(m)}
                          className={`rounded-md px-2 py-1 text-xs cursor-pointer ${mood === m ? "bg-[#1688D4] text-white" : "bg-slate-100 text-[var(--text-secondary)] dark:bg-slate-800"}`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Button type="submit" variant="cta" size="sm" className="w-full" disabled={submitting}>
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />}
                    Simpan & Dapatkan Poin
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <BookOpen className="h-4 w-4 text-[#7546B8]" /> Jurnal Refleksi Saya
              </CardTitle>
              <Badge variant="outline">{reflections.length} entri</Badge>
            </CardHeader>
            <CardContent className="space-y-2">
              {reflections.length === 0 && <p className="text-sm text-[var(--text-muted)]">Belum ada refleksi. Mulai tulis satu hari ini!</p>}
              {reflections.map((r) => (
                <div key={r.id} className="rounded-lg border border-[var(--border-subtle)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--text-muted)]">{formatShortDate(r.created_at)}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline">{r.mood_tag}</Badge>
                      <Badge variant="success">+{r.points_awarded}</Badge>
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{r.content}</p>
                  {r.challenge_title && (
                    <p className="mt-1 text-[10px] font-medium text-[#1688D4]">Tantangan: {r.challenge_title}</p>
                  )}
                </div>
              ))}
              {!reflectionOpen && (
                <Button
                  variant="electric"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    setReflectionChallenge(null);
                    setReflectionOpen(true);
                  }}
                >
                  <PenLine className="h-4 w-4" /> Tulis Refleksi Baru
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
