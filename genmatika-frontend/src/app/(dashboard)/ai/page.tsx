"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Database,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { EssayGraderPanel } from "@/components/ai/EssayGraderPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionPlaceholder } from "@/components/ui/page-placeholder";
import {
  useGetAiQuotaQuery,
  useGetAiUsageQuery,
  useGetCoursesQuery,
  useReindexKnowledgeMutation,
} from "@/store/api/baseApi";
import { useAppDispatch, useAppSelector } from "@/store";
import { ACCESS_TOKEN_STORAGE_KEY, refreshAuthSession } from "@/lib/auth-session";
import type { AiChatResponse, AiSource } from "@/lib/types";
import { formatShortDate } from "@/lib/utils";
import { getApiErrorMessage } from "@/lib/api-error";
import { notify } from "@/lib/notify";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: AiSource[];
  meta?: AiChatResponse;
}

export default function AiAssistantPage() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.accessToken);
  const roles = useAppSelector((s) => s.auth.user?.roles ?? []);
  const canReindex =
    roles.includes("super_admin") || roles.some((r) => ["admin", "course_manager"].includes(r));
  const canReview = canReindex || roles.includes("mentor");

  const [tab, setTab] = useState<"chat" | "grader">("chat");
  const [courseId, setCourseId] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Halo! Saya GEN-Bot. Tanyakan materi dari kursus GENMATIKA yang sedang Anda ikuti. Jawaban saya disusun dari materi kursus dan selalu bersifat saran, bukan keputusan final.",
    },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const { data: coursesRes } = useGetCoursesQuery();
  const { data: quotaRes, isLoading: quotaLoading } = useGetAiQuotaQuery();
  const { data: usageRes, isLoading: usageLoading } = useGetAiUsageQuery({ limit: 10 });
  const [reindex, { isLoading: reindexing }] = useReindexKnowledgeMutation();

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setError(null);
    setBusy(true);
    setMessages((prev) => [...prev, { role: "user", content: text }, { role: "assistant", content: "" }]);
    setInput("");

    try {
      const makeStreamRequest = (bearer?: string | null) =>
        fetch("/api/v1/ai/chat/stream", {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
          },
          body: JSON.stringify({ message: text, course_id: courseId || undefined }),
        });

      const currentToken =
        token ||
        (typeof window !== "undefined" ? localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) : null);
      let response = await makeStreamRequest(currentToken);

      if (response.status === 401) {
        const refreshed = await refreshAuthSession(dispatch);
        if (refreshed.ok) {
          response = await makeStreamRequest(refreshed.payload.access_token);
        }
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        const friendly = getApiErrorMessage(
          { status: response.status, data: payload },
          "Gagal menghubungi GEN-Bot. Silakan coba lagi.",
        );
        throw new Error(friendly);
      }
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let sources: AiSource[] = [];
      let meta: AiChatResponse | undefined;

      const handleEvent = (block: string) => {
        const event = block.split("\n").find((l) => l.startsWith("event:"))?.slice(6).trim();
        const dataLine = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
        if (!event || !dataLine) return;
        if (event === "token") {
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last?.role === "assistant") copy[copy.length - 1] = { ...last, content: last.content + dataLine };
            return copy;
          });
        } else if (event === "sources") {
          try {
            sources = JSON.parse(dataLine);
          } catch {
            sources = [];
          }
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last?.role === "assistant") copy[copy.length - 1] = { ...last, sources };
            return copy;
          });
        } else if (event === "done") {
          try {
            meta = JSON.parse(dataLine);
          } catch {
            meta = undefined;
          }
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last?.role === "assistant") copy[copy.length - 1] = { ...last, sources, meta };
            return copy;
          });
        }
      };

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";
          blocks.forEach(handleEvent);
        }
        if (buffer.trim()) handleEvent(buffer);
      }
    } catch (err) {
      const msg = getApiErrorMessage(err, "Gagal menghubungi GEN-Bot. Silakan coba beberapa saat lagi.");
      setError(msg);
      notify.error(msg);
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setBusy(false);
    }
  };

  const quota = quotaRes?.data;
  const usage = usageRes?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="GEN-Bot — AI Learning Assistant"
        subtitle="Asisten belajar RAG dari materi GENMATIKA. Seluruh teks disaring PII dan kuota dijaga di AI Gateway."
        breadcrumbs={[{ label: "GENMATIKA", href: "/dashboard" }, { label: "GEN-Bot" }]}
        actions={<Badge variant="orange">Fase 4</Badge>}
      />

      {error && (
        <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        <button
          type="button"
          onClick={() => setTab("chat")}
          className={`inline-flex items-center gap-2 rounded border px-4 py-2 text-xs font-semibold cursor-pointer ${
            tab === "chat"
              ? "border-[#0B2857] bg-[#0B2857] text-white"
              : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Bot className="h-4 w-4" /> GEN-Bot Chat
        </button>
        {canReview && (
          <button
            type="button"
            onClick={() => setTab("grader")}
            className={`inline-flex items-center gap-2 rounded border px-4 py-2 text-xs font-semibold cursor-pointer ${
              tab === "grader"
                ? "border-[#0B2857] bg-[#0B2857] text-white"
                : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Sparkles className="h-4 w-4" /> Penilaian Esai AI (Mentor)
          </button>
        )}
      </div>

      {tab === "chat" && (
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[#1688D4]" /> Percakapan GEN-Bot
              </CardTitle>
              <div className="flex items-center gap-2">
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="h-9 max-w-[260px] rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 text-xs"
                >
                  <option value="">Semua kursus saya</option>
                  {(coursesRes?.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <Badge variant="outline">{quota?.provider ?? "..."}</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-[420px] space-y-4 overflow-y-auto rounded border border-[var(--border-subtle)] bg-slate-50 p-4 dark:bg-slate-900/40">
                {messages.map((message, idx) => (
                  <div
                    key={idx}
                    className={`flex gap-3 ${message.role === "user" ? "flex-row-reverse" : ""}`}
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded text-white ${
                        message.role === "user" ? "bg-[#0B2857]" : "bg-[#1688D4]"
                      }`}
                    >
                      {message.role === "user" ? (
                        <UserRound className="h-4 w-4" />
                      ) : (
                        <Bot className="h-4 w-4" />
                      )}
                    </div>
                    <div
                      className={`max-w-[80%] rounded border px-4 py-2.5 text-sm whitespace-pre-wrap ${
                        message.role === "user"
                          ? "border-[#0B2857] bg-[#0B2857] text-white"
                          : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {message.content ||
                        (busy ? (
                          <div className="space-y-2 py-0.5">
                            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1688D4]" />
                              <span>GEN-Bot sedang menyusun jawaban...</span>
                            </div>
                            <Skeleton className="h-3 w-48" />
                            <Skeleton className="h-3 w-32" />
                          </div>
                        ) : null)}
                      {message.sources && message.sources.length > 0 && (
                        <div className="mt-3 border-t border-[var(--border-subtle)] pt-2">
                          <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-[#1688D4]">
                            <Database className="h-3 w-3" /> Sumber materi (RAG)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {message.sources
                              .filter((s) => s.relevance > 0)
                              .map((s) => (
                                <span
                                  key={s.chunk_id}
                                  title={s.excerpt}
                                  className="rounded bg-[#1688D4]/10 px-2 py-0.5 text-[10px] text-[#1688D4]"
                                >
                                  {s.title}
                                </span>
                              ))}
                          </div>
                        </div>
                      )}
                      {message.meta && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-muted)]">
                          <Badge variant="success">PII disamarkan: {message.meta.pii_redactions}</Badge>
                          {message.meta.injection_blocked && <Badge variant="danger">Injection diblokir</Badge>}
                          <span>Kuota {message.meta.quota.used}/{message.meta.quota.limit}</span>
                          <span>{message.meta.disclaimer}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>

              <div className="mt-4 flex gap-2">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder="Tanyakan materi kursus, misal: jelaskan perbedaan AI prediktif dan generatif..."
                  className="h-10 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                  disabled={busy}
                />
                <Button variant="cta" onClick={send} disabled={busy || !input.trim()}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Kirim
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <ShieldCheck className="h-4 w-4 text-[#159B79]" /> Kuota & Privasi
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {quotaLoading ? (
                <div className="space-y-2" role="status" aria-live="polite">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between rounded bg-slate-50 p-2.5 dark:bg-slate-800/50">
                    <span className="text-[var(--text-secondary)]">Batas harian</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {quota?.daily_limit_per_user ?? "-"} interaksi
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded bg-slate-50 p-2.5 dark:bg-slate-800/50">
                    <span className="text-[var(--text-secondary)]">Anggaran bulanan</span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      ${quota?.monthly_budget_usd?.toFixed(2) ?? "-"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded bg-slate-50 p-2.5 dark:bg-slate-800/50">
                    <span className="text-[var(--text-secondary)]">Backend kuota</span>
                    <Badge variant="info">{quota?.provider ?? "-"}</Badge>
                  </div>
                </>
              )}
              <p className="rounded border border-[var(--border-subtle)] bg-slate-50 p-2.5 leading-relaxed text-[var(--text-secondary)] dark:bg-slate-800/50">
                Nama, email, telepon, NISN, dan nama sekolah disamarkan otomatis sebelum dikirim ke penyedia AI.
              </p>
              {canReindex && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  disabled={!courseId || reindexing}
                  onClick={async () => {
                    try {
                      await reindex({ course_id: courseId }).unwrap();
                      notify.success("Indeks materi kursus berhasil diperbarui.");
                    } catch (err) {
                      const msg = getApiErrorMessage(err, "Gagal memperbarui basis pengetahuan materi.");
                      setError(msg);
                      notify.error(msg);
                    }
                  }}
                >
                  {reindexing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  Indeks Ulang Materi Kursus
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Sparkles className="h-4 w-4 text-[#7546B8]" /> Audit Pemakaian AI
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {usageLoading ? (
                <SectionPlaceholder layout="list" rows={3} label="Memuat audit pemakaian AI..." />
              ) : usage.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Belum ada aktivitas AI.</p>
              ) : null}
              {!usageLoading && usage.map((log) => (
                <div key={log.id} className="rounded border border-[var(--border-subtle)] p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={log.status === "success" ? "success" : "warning"}>{log.status}</Badge>
                    <span className="text-[var(--text-muted)]">{formatShortDate(log.created_at)}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[var(--text-secondary)]">{log.redacted_prompt}</p>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
                    <span>{log.provider}</span>
                    <span>• {log.total_tokens} token</span>
                    <span>• {log.pii_redactions} PII</span>
                    <span>• {log.latency_ms} ms</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
      )}
      {tab === "grader" && canReview && <EssayGraderPanel />}
    </div>
  );
}
