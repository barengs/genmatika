"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  ListChecks,
  Loader2,
  Lock,
  Maximize,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { sanitizeArticleHtml } from "@/lib/html-content";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  isTokenExpiringSoon,
  refreshAuthSession,
} from "@/lib/auth-session";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  exitDocumentFullscreen,
  getFullscreenElement,
  isFullscreenSupported,
  requestDocumentFullscreen,
} from "@/lib/fullscreen";
import { notify } from "@/lib/notify";
import {
  useGetExamResultQuery,
  useGetExamSessionQuery,
  usePostCheatEventMutation,
  useSaveExamAnswerMutation,
  useSubmitExamSessionMutation,
} from "@/store/api/baseApi";
import { useAppDispatch, useAppSelector } from "@/store";
import {
  bufferExamAnswer,
  hydrateExamSession,
  markAnswerSynced,
  resetExamSession,
  setCheatWarnings,
  setExamSessionStatus,
  setRemainingSeconds,
  type ExamAnswerDraft,
  type ExamHydratedAnswer,
} from "@/store/slices/examSlice";
import type {
  CheatEventRequest,
  ExamOptionPublic,
  ExamQuestionPublic,
  ExamResult,
  ExamSessionStart,
} from "@/lib/types";
import {
  formatScore,
  formatSecondsClock,
  QUESTION_TYPE_LABELS,
  SESSION_STATUS_LABELS,
  EXAM_TYPE_LABELS,
} from "./examUtils";
import { ExamResultView } from "./ExamResultView";

const AUTO_SAVE_DEBOUNCE_MS = 700;
const RETRY_INTERVAL_MS = 4000;
const AUTO_SUBMIT_FLUSH_MS = 1500;
const DEDUPE_FOCUS_WINDOW_MS = 1500;

type CheatEventType = CheatEventRequest["event_type"];
type WsStatus = "connecting" | "open" | "closed" | "replaced";

interface LocalBufferEntry {
  payload: Record<string, unknown>;
  updatedAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asIsoMs(value: unknown): number | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function bufferStorageKey(sessionId: string): string {
  return `genmatika_exam_buffer_${sessionId}`;
}

function readLocalBuffer(sessionId: string): Record<string, LocalBufferEntry> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(bufferStorageKey(sessionId));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const answers = parsed.answers;
    if (!isRecord(answers)) return {};
    const result: Record<string, LocalBufferEntry> = {};
    for (const [questionId, entry] of Object.entries(answers)) {
      if (!isRecord(entry) || !isRecord(entry.payload)) continue;
      const updatedAt =
        typeof entry.updatedAt === "string" && Number.isFinite(Date.parse(entry.updatedAt))
          ? entry.updatedAt
          : new Date(0).toISOString();
      result[questionId] = { payload: entry.payload, updatedAt };
    }
    return result;
  } catch {
    return {};
  }
}

function writeLocalBuffer(sessionId: string, answers: Record<string, ExamAnswerDraft>): void {
  if (typeof window === "undefined") return;
  try {
    const serialized: Record<string, { payload: unknown; updatedAt: string }> = {};
    for (const [questionId, draft] of Object.entries(answers)) {
      serialized[questionId] = { payload: draft.payload, updatedAt: draft.updatedAt };
    }
    window.localStorage.setItem(
      bufferStorageKey(sessionId),
      JSON.stringify({ savedAt: new Date().toISOString(), answers: serialized }),
    );
  } catch {
    // Storage might be unavailable / full; server autosave still protects answers.
  }
}

function clearLocalBuffer(sessionId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(bufferStorageKey(sessionId));
  } catch {
    // Ignore storage cleanup failures.
  }
}

function sortOptions(options: ExamOptionPublic[]): ExamOptionPublic[] {
  return [...options].sort(
    (a, b) => a.order_index - b.order_index || a.option_label.localeCompare(b.option_label),
  );
}

function seededShuffle<T>(items: T[], seedText: string): T[] {
  if (items.length <= 1) return [...items];
  let seed = 0x9e3779b9;
  for (let i = 0; i < seedText.length; i += 1) {
    seed = Math.imul(seed ^ seedText.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  seed = (seed ^ (seed >>> 13)) >>> 0;
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function isLeftOption(option: ExamOptionPublic): boolean {
  return option.option_label.trim().toLowerCase().startsWith("l");
}

function isRightOption(option: ExamOptionPublic): boolean {
  return option.option_label.trim().toLowerCase().startsWith("r");
}

function hasAnswerPayload(question: ExamQuestionPublic, payload: unknown): boolean {
  if (!isRecord(payload)) return false;
  switch (question.question_type) {
    case "multiple_choice":
    case "true_false":
      return (
        (typeof payload.selected_option_id === "string" &&
          payload.selected_option_id.length > 0) ||
        (typeof payload.selected_option_label === "string" &&
          payload.selected_option_label.trim().length > 0)
      );
    case "complex_multiple_choice":
      return Array.isArray(payload.selected_option_ids) && payload.selected_option_ids.length > 0;
    case "short_answer":
    case "essay":
      return typeof payload.text === "string" && payload.text.trim().length > 0;
    case "matching":
      return (
        Array.isArray(payload.matches) &&
        payload.matches.some(
          (item) =>
            isRecord(item) &&
            typeof item.left_option_id === "string" &&
            typeof item.right_option_id === "string",
        )
      );
    default:
      return false;
  }
}

function buildExamWsUrl(session: ExamSessionStart, token: string | null): string | null {
  if (!token) return null;
  const configured = (process.env.NEXT_PUBLIC_API_ORIGIN || "http://127.0.0.1:5150").replace(
    /\/+$/,
    "",
  );
  const wsBase = configured.replace(/^http/i, "ws");
  const raw = session.ws_url || `/ws/exam/${session.session_id}`;
  const base = /^wss?:\/\//i.test(raw)
    ? raw
    : `${wsBase}${raw.startsWith("/") ? raw : `/${raw}`}`;
  return `${base}${base.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}`;
}

export function CbtRunner({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawFrom = searchParams.get("from");
  const backHref =
    rawFrom && rawFrom.startsWith("/") && !rawFrom.startsWith("//")
      ? rawFrom
      : "/portal/exam";
  const workspacePrefix = backHref.startsWith("/admin")
    ? "/admin"
    : backHref.startsWith("/school")
      ? "/school"
      : "/portal";

  const dispatch = useAppDispatch();
  const hydrated = useAppSelector((s) => s.auth.hydrated);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [forceEnded, setForceEnded] = useState(false);

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [hydrated, isAuthenticated, router]);

  const { data, isLoading, isError, error, refetch, isFetching } = useGetExamSessionQuery(
    sessionId,
    {
      skip: !hydrated || !isAuthenticated || !sessionId || Boolean(result) || forceEnded,
      refetchOnMountOrArgChange: true,
    },
  );

  const session = data?.data;

  useEffect(() => {
    if (session && session.status !== "in_progress") {
      clearLocalBuffer(sessionId);
      dispatch(resetExamSession());
    }
  }, [dispatch, session, sessionId]);

  if (!hydrated) {
    return <CbtLoadingScreen label="Memeriksa sesi autentikasi..." />;
  }

  if (!isAuthenticated) {
    return <CbtLoadingScreen label="Mengalihkan ke halaman masuk..." />;
  }

  if (result) {
    return (
      <CbtResultScreen
        result={result}
        backHref={backHref}
        workspacePrefix={workspacePrefix}
      />
    );
  }

  if (forceEnded) {
    return (
      <CbtEndedLoader
        sessionId={sessionId}
        backHref={backHref}
        workspacePrefix={workspacePrefix}
      />
    );
  }

  if (isLoading) {
    return (
      <CbtLoadingScreen
        label="Memuat sesi ujian..."
        detail="Menyiapkan soal, jawaban tersimpan, dan timer server."
      />
    );
  }

  if (isError || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B2857] px-4 py-10">
        <Card className="w-full max-w-md">
          <CardContent className="p-6 text-center sm:p-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded border border-[var(--border-subtle)] bg-slate-50 text-[#DC2626] dark:bg-slate-900/50">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
              Sesi Ujian Tidak Dapat Dimuat
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
              {getApiErrorMessage(
                error,
                "Sesi ujian tidak ditemukan, bukan milik akun Anda, atau koneksi sedang bermasalah.",
              )}
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}>
                <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} /> Coba Lagi
              </Button>
              <Button variant="cta" asChild>
                <Link href={backHref}>
                  <ArrowLeft className="h-4 w-4" /> Kembali ke Katalog
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (session.status !== "in_progress") {
    return (
      <CbtEndedLoader
        sessionId={sessionId}
        backHref={backHref}
        workspacePrefix={workspacePrefix}
      />
    );
  }

  return (
    <CbtExamScreen
      session={session}
      backHref={backHref}
      onFinished={(finished) => {
        dispatch(resetExamSession());
        setResult(finished);
      }}
      onSessionEnded={() => setForceEnded(true)}
    />
  );
}

function CbtLoadingScreen({ label, detail }: { label: string; detail?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0B2857] px-4 text-center text-white">
      <div className="flex h-14 w-14 items-center justify-center rounded bg-white/10">
        <Loader2 className="h-7 w-7 animate-spin text-[#00D4FF]" />
      </div>
      <div className="text-sm font-semibold">{label}</div>
      {detail && <p className="max-w-sm text-xs text-blue-200">{detail}</p>}
    </div>
  );
}

function CbtEndedLoader({
  sessionId,
  backHref,
  workspacePrefix,
}: {
  sessionId: string;
  backHref: string;
  workspacePrefix: string;
}) {
  const { data, isLoading, isError, error, isFetching, refetch } = useGetExamResultQuery(sessionId, {
    refetchOnMountOrArgChange: true,
  });

  if (isLoading) {
    return (
      <CbtLoadingScreen
        label="Memuat hasil ujian..."
        detail="Menghitung skor, kompetensi, rekomendasi remedial, dan sertifikat."
      />
    );
  }

  if (isError || !data?.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B2857] px-4 py-10">
        <Card className="w-full max-w-md">
          <CardContent className="p-6 text-center sm:p-8">
            <AlertTriangle className="mx-auto h-10 w-10 text-[#DC2626]" />
            <h1 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
              Hasil Ujian Belum Dapat Dimuat
            </h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              {getApiErrorMessage(
                error,
                "Sesi telah berakhir. Pastikan koneksi internet stabil lalu muat ulang hasil ujian.",
              )}
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}>
                <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} /> Muat Ulang Hasil
              </Button>
              <Button variant="cta" asChild>
                <Link href={backHref}>
                  <ArrowLeft className="h-4 w-4" /> Kembali ke GM-EXAM
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <CbtResultScreen
      result={data.data}
      backHref={backHref}
      workspacePrefix={workspacePrefix}
    />
  );
}

function CbtResultScreen({
  result,
  backHref,
  workspacePrefix,
}: {
  result: ExamResult;
  backHref: string;
  workspacePrefix: string;
}) {
  const router = useRouter();
  return (
    <div className="min-h-screen bg-[var(--bg-page)]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B2857] text-white shadow">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/images/logo-genmatika.png"
              alt="GENMATIKA"
              className="h-8 w-8 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">GM-EXAM — Hasil Ujian</div>
              <div className="truncate text-[11px] text-blue-200">
                Sesi {result.session_id.slice(0, 8)} •{" "}
                {SESSION_STATUS_LABELS[result.status] ?? result.status}
              </div>
            </div>
          </div>
          <Button variant="outline" size="sm" className="border-white/20 bg-white/10 text-white hover:bg-white/20" asChild>
            <Link href={backHref}>
              <ArrowLeft className="h-3.5 w-3.5" /> Katalog CBT
            </Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
        <ExamResultView
          result={result}
          variant="cbt"
          workspacePrefix={workspacePrefix}
          onBack={() => router.push(backHref)}
        />
      </main>
    </div>
  );
}

interface CbtExamScreenProps {
  session: ExamSessionStart;
  backHref: string;
  onFinished: (result: ExamResult) => void;
  onSessionEnded: () => void;
}

function CbtExamScreen({ session, backHref, onFinished, onSessionEnded }: CbtExamScreenProps) {
  const dispatch = useAppDispatch();
  const answers = useAppSelector((s) => s.exam.answers);
  const cheatWarnings = useAppSelector((s) => s.exam.cheatWarnings);
  const accessToken = useAppSelector((s) => s.auth.accessToken);

  const [saveAnswer] = useSaveExamAnswerMutation();
  const [submitExam] = useSubmitExamSessionMutation();
  const [postCheatEvent] = usePostCheatEventMutation();

  const [ready, setReady] = useState(false);
  const [remainingSeconds, setRemainingSecondsState] = useState(
    Math.max(0, session.remaining_seconds),
  );
  const [selectedQuestionId, setSelectedQuestionId] = useState("");
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [endingOverlay, setEndingOverlay] = useState<string | null>(null);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [violationModal, setViolationModal] = useState<{
    title: string;
    message: string;
    warnings: number;
    max: number;
  } | null>(null);
  const [maxWarnings, setMaxWarnings] = useState(session.max_cheat_warnings || 3);
  const [wsStatus, setWsStatus] = useState<WsStatus>("connecting");
  const [replaced, setReplaced] = useState(false);
  const [wsNonce, setWsNonce] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);

  const tokenRef = useRef<string | null>(accessToken);
  tokenRef.current = accessToken;

  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;
  const onSessionEndedRef = useRef(onSessionEnded);
  onSessionEndedRef.current = onSessionEnded;

  const saveAnswerRef = useRef(saveAnswer);
  saveAnswerRef.current = saveAnswer;
  const submitExamRef = useRef(submitExam);
  submitExamRef.current = submitExam;
  const postCheatEventRef = useRef(postCheatEvent);
  postCheatEventRef.current = postCheatEvent;

  const answersRef = useRef<Record<string, ExamAnswerDraft>>({});
  const inFlightRef = useRef<Set<string>>(new Set());
  const syncWarnedRef = useRef(false);
  const hydrateRef = useRef(false);
  const endingRef = useRef(false);
  const endedRef = useRef(false);
  const autoTriggeredRef = useRef(false);
  const replacedRef = useRef(false);
  const hasEnteredFullscreenRef = useRef(false);
  const enteringFullscreenRef = useRef(false);
  const pendingTabWarningRef = useRef<{ eventType: CheatEventType; message: string } | null>(null);
  const remainingRef = useRef(Math.max(0, session.remaining_seconds));
  const anchorRef = useRef<{ deadlineMs: number; offsetMs: number } | null>(null);
  const lastViolationRef = useRef<{ at: number; type: CheatEventType } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const finalizeFromServerRef = useRef<(forcedStatus?: string) => Promise<void>>(
    async () => {},
  );
  const autoSubmitRef = useRef<() => Promise<void>>(async () => {});
  const reportViolationRef = useRef<
    (eventType: CheatEventType, metadata?: Record<string, unknown>) => void
  >(() => {});
  const handleWsMessageRef = useRef<(msg: Record<string, unknown>) => void>(() => {});

  const orderedQuestions = useMemo(
    () => [...session.questions].sort((a, b) => a.order_index - b.order_index),
    [session.questions],
  );

  const applyTimerSnapshot = useCallback(
    (
      remainingFromServer: number,
      serverTimeIso?: string | null,
      deadlineIso?: string | null,
    ) => {
      const nowLocal = Date.now();
      const serverMs = asIsoMs(serverTimeIso);
      const deadlineMs = asIsoMs(deadlineIso);
      const offsetMs = serverMs !== null ? serverMs - nowLocal : 0;
      const effectiveDeadline =
        deadlineMs !== null
          ? deadlineMs
          : (serverMs ?? nowLocal) + Math.max(0, remainingFromServer) * 1000;
      anchorRef.current = { deadlineMs: effectiveDeadline, offsetMs };
      const nextRemaining = Math.max(
        0,
        Math.floor(
          (effectiveDeadline - (Date.now() + offsetMs)) / 1000,
        ),
      );
      if (nextRemaining !== remainingRef.current) {
        remainingRef.current = nextRemaining;
        setRemainingSecondsState(nextRemaining);
        dispatch(setRemainingSeconds(nextRemaining));
      }
    },
    [dispatch],
  );

  const setAnswer = (questionId: string, payload: Record<string, unknown>) => {
    if (endingRef.current || endedRef.current) return;
    const updatedAt = new Date().toISOString();
    dispatch(bufferExamAnswer({ questionId, payload, updatedAt }));
    answersRef.current[questionId] = { questionId, payload, updatedAt, synced: false };
  };

  const flushAnswer = async (questionId: string, ignoreEnded = false) => {
    if (endedRef.current && !ignoreEnded) return;
    const entry = answersRef.current[questionId];
    if (!entry || entry.synced || inFlightRef.current.has(questionId)) return;
    inFlightRef.current.add(questionId);
    try {
      const res = await saveAnswerRef.current({
        sessionId: session.session_id,
        question_id: questionId,
        answer_payload: isRecord(entry.payload) ? entry.payload : {},
      }).unwrap();
      if (answersRef.current[questionId]?.updatedAt === entry.updatedAt) {
        answersRef.current[questionId] = { ...entry, synced: true };
        dispatch(markAnswerSynced(questionId));
      }
      if (res?.data?.remaining_seconds !== undefined && !endedRef.current) {
        const remaining = Math.max(0, res.data.remaining_seconds);
        anchorRef.current = { deadlineMs: Date.now() + remaining * 1000, offsetMs: 0 };
      }
      if (syncWarnedRef.current) {
        syncWarnedRef.current = false;
        notify.info("Sinkronisasi jawaban dengan server kembali normal.");
      }
      setLastSyncError(null);
    } catch (err) {
      const status = isRecord(err) ? err.status : undefined;
      if (status === 409) {
        setLastSyncError(null);
        void finalizeFromServerRef.current("auto_submitted");
        return;
      }
      const msg = getApiErrorMessage(err, "Gagal menyimpan jawaban ke server.");
      setLastSyncError(msg);
      if (!syncWarnedRef.current) {
        syncWarnedRef.current = true;
        notify.warning(
          "Koneksi ke server terkendala. Jawaban Anda tetap disimpan sementara di perangkat.",
        );
      }
    } finally {
      inFlightRef.current.delete(questionId);
    }
  };

  const flushAnswerRef = useRef(flushAnswer);
  flushAnswerRef.current = flushAnswer;

  const flushAllAnswers = async (): Promise<void> => {
    const dirtyIds = Object.values(answersRef.current)
      .filter((draft) => !draft.synced)
      .map((draft) => draft.questionId);
    await Promise.allSettled(dirtyIds.map((id) => flushAnswerRef.current(id, true)));
  };

  const finishSuccess = (resultData: ExamResult) => {
    endingRef.current = false;
    endedRef.current = true;
    clearLocalBuffer(session.session_id);
    dispatch(setExamSessionStatus(resultData.status));
    void exitDocumentFullscreen();
    onFinishedRef.current(resultData);
  };

  const submitAndFinish = async (
    mode: "manual" | "auto" | "server",
    forcedStatus?: string,
  ) => {
    endingRef.current = true;
    endedRef.current = true;
    dispatch(setExamSessionStatus(forcedStatus ?? "submitted"));
    if (mode === "server") {
      clearLocalBuffer(session.session_id);
    }
    try {
      const res = await submitExamRef.current(session.session_id).unwrap();
      if (mode === "manual") {
        notify.success("Ujian berhasil dikumpulkan. Menampilkan hasil ujian Anda.");
      } else if (mode === "auto") {
        notify.info("Waktu ujian telah habis. Jawaban Anda otomatis dikumpulkan.");
      } else if (forcedStatus === "disqualified") {
        notify.warning("Sesi ujian dihentikan oleh Anti-Cheat Engine.");
      } else {
        notify.info("Sesi ujian telah berakhir.");
      }
      finishSuccess(res.data);
    } catch (err) {
      if (mode === "manual") {
        endingRef.current = false;
        endedRef.current = false;
        dispatch(setExamSessionStatus("in_progress"));
        setSubmitting(false);
        setEndingOverlay(null);
        setSubmitDialogOpen(true);
        const msg = getApiErrorMessage(
          err,
          "Gagal mengumpulkan ujian. Periksa koneksi Anda lalu coba lagi.",
        );
        setSubmitError(msg);
        notify.error(msg);
        return;
      }
      clearLocalBuffer(session.session_id);
      void exitDocumentFullscreen();
      onSessionEndedRef.current();
    }
  };

  const handleManualSubmit = async () => {
    if (endingRef.current || endedRef.current) return;
    endingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    setSubmitDialogOpen(false);
    setEndingOverlay("Menyimpan jawaban dan mengumpulkan ujian...");
    await Promise.race([flushAllAnswers(), delay(AUTO_SUBMIT_FLUSH_MS)]);
    await submitAndFinish("manual");
  };

  const finalizeFromServer = async (forcedStatus?: string) => {
    if (endingRef.current || endedRef.current) return;
    endingRef.current = true;
    setSubmitting(true);
    setSubmitDialogOpen(false);
    setEndingOverlay(
      forcedStatus === "disqualified"
        ? "Sesi didiskualifikasi oleh Anti-Cheat Engine. Memuat hasil..."
        : "Sesi ujian berakhir. Memuat hasil ujian...",
    );
    await submitAndFinish("server", forcedStatus);
  };
  finalizeFromServerRef.current = finalizeFromServer;

  const autoSubmit = async () => {
    if (autoTriggeredRef.current || endingRef.current || endedRef.current) return;
    autoTriggeredRef.current = true;
    endingRef.current = true;
    setSubmitting(true);
    setSubmitDialogOpen(false);
    setSubmitError(null);
    setEndingOverlay("Waktu ujian habis. Menyimpan jawaban terakhir dan mengumpulkan...");
    await Promise.race([flushAllAnswers(), delay(AUTO_SUBMIT_FLUSH_MS)]);
    await submitAndFinish("auto", "auto_submitted");
  };
  autoSubmitRef.current = autoSubmit;

  const reportViolation = (
    eventType: CheatEventType,
    metadata?: Record<string, unknown>,
  ) => {
    if (endedRef.current || endingRef.current || replacedRef.current) return;
    const now = Date.now();
    const last = lastViolationRef.current;
    const focusCluster: CheatEventType[] = ["tab_switch", "window_blur", "fullscreen_exit"];
    if (enteringFullscreenRef.current && focusCluster.includes(eventType)) {
      return;
    }
    if (last) {
      const delta = now - last.at;
      if (
        delta < DEDUPE_FOCUS_WINDOW_MS &&
        focusCluster.includes(eventType) &&
        focusCluster.includes(last.type)
      ) {
        return;
      }
      if (delta < 700 && eventType === last.type) {
        return;
      }
    }
    lastViolationRef.current = { at: now, type: eventType };

    if (eventType === "tab_switch" || eventType === "window_blur") {
      pendingTabWarningRef.current = {
        eventType,
        message:
          eventType === "tab_switch"
            ? "Sistem mendeteksi Anda berpindah tab atau meminimalkan jendela ujian."
            : "Sistem mendeteksi Anda meninggalkan fokus jendela ujian.",
      };
    }

    const socket = wsRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(
          JSON.stringify({
            type: "cheat_event",
            event_type: eventType,
            metadata: metadata ?? {},
          }),
        );
        return;
      } catch {
        // Fall back to HTTP below.
      }
    }

    void postCheatEventRef
      .current({ sessionId: session.session_id, event_type: eventType, metadata })
      .unwrap()
      .then((res) => {
        const ack = res?.data;
        if (!ack) return;
        pendingTabWarningRef.current = null;
        dispatch(setCheatWarnings(ack.warnings_count));
        const nextMax =
          typeof ack.max_cheat_warnings === "number" && ack.max_cheat_warnings > 0
            ? ack.max_cheat_warnings
            : maxWarnings;
        if (typeof ack.max_cheat_warnings === "number" && ack.max_cheat_warnings > 0) {
          setMaxWarnings(ack.max_cheat_warnings);
        }
        const warnText =
          ack.message || "Peringatan Anti-Cheat tercatat. Harap tetap fokus pada layar ujian.";
        setWarningMessage(warnText);
        if (ack.action === "disqualified" || ack.session_status !== "in_progress") {
          setViolationModal(null);
          notify.warning(warnText);
          void finalizeFromServerRef.current(ack.session_status || "disqualified");
          return;
        }
        notify.warning(warnText);
        setViolationModal({
          title:
            ack.event_type === "tab_switch"
              ? "Peringatan: Pindah Tab Terdeteksi!"
              : ack.event_type === "fullscreen_exit"
                ? "Peringatan: Keluar Layar Penuh!"
                : ack.event_type === "window_blur"
                  ? "Peringatan: Fokus Jendela Terlepas!"
                  : "Peringatan: Aktivitas Tidak Diizinkan!",
          message: warnText,
          warnings: ack.warnings_count,
          max: nextMax,
        });
      })
      .catch(() => {
        // Network down; fallback modal will still alert on tab return.
      });
  };
  reportViolationRef.current = reportViolation;

  const handleWsMessage = (msg: Record<string, unknown>) => {
    const type = typeof msg.type === "string" ? msg.type : "";
    switch (type) {
      case "connected":
      case "timer_tick": {
        const remaining =
          typeof msg.remaining_seconds === "number"
            ? msg.remaining_seconds
            : remainingRef.current;
        applyTimerSnapshot(
          remaining,
          typeof msg.server_time === "string" ? msg.server_time : null,
          typeof msg.server_deadline_at === "string" ? msg.server_deadline_at : null,
        );
        if (typeof msg.cheat_warnings_count === "number") {
          dispatch(setCheatWarnings(msg.cheat_warnings_count));
        }
        if (typeof msg.max_cheat_warnings === "number") {
          setMaxWarnings(msg.max_cheat_warnings);
        }
        const status = typeof msg.status === "string" ? msg.status : "";
        if (status && status !== "in_progress") {
          void finalizeFromServerRef.current(status);
          return;
        }
        if (
          type === "timer_tick" &&
          typeof msg.remaining_seconds === "number" &&
          msg.remaining_seconds <= 0
        ) {
          void autoSubmitRef.current();
        }
        break;
      }
      case "cheat_ack": {
        pendingTabWarningRef.current = null;
        const nextWarnings =
          typeof msg.warnings_count === "number" ? msg.warnings_count : cheatWarnings;
        const nextMax =
          typeof msg.max_cheat_warnings === "number" && msg.max_cheat_warnings > 0
            ? msg.max_cheat_warnings
            : maxWarnings;
        if (typeof msg.warnings_count === "number") {
          dispatch(setCheatWarnings(msg.warnings_count));
        }
        if (typeof msg.max_cheat_warnings === "number" && msg.max_cheat_warnings > 0) {
          setMaxWarnings(msg.max_cheat_warnings);
        }
        const warnText =
          typeof msg.message === "string" && msg.message.trim()
            ? msg.message
            : "Peringatan Anti-Cheat tercatat. Harap tetap fokus pada layar ujian.";
        setWarningMessage(warnText);
        const action = typeof msg.action === "string" ? msg.action : "";
        const status = typeof msg.session_status === "string" ? msg.session_status : "";
        const evtType = typeof msg.event_type === "string" ? msg.event_type : "";
        if (action === "disqualified" || (status && status !== "in_progress")) {
          setViolationModal(null);
          notify.warning(warnText);
          void finalizeFromServerRef.current(status || "disqualified");
          return;
        }
        notify.warning(warnText);
        if (action === "warned" || nextWarnings > 0) {
          setViolationModal({
            title:
              evtType === "tab_switch"
                ? "Peringatan: Pindah Tab Terdeteksi!"
                : evtType === "fullscreen_exit"
                  ? "Peringatan: Keluar Layar Penuh!"
                  : evtType === "window_blur"
                    ? "Peringatan: Fokus Jendela Terlepas!"
                    : "Peringatan: Aktivitas Tidak Diizinkan!",
            message: warnText,
            warnings: nextWarnings,
            max: nextMax,
          });
        }
        break;
      }
      case "session_ended": {
        const status =
          typeof msg.status === "string" && msg.status !== "in_progress"
            ? msg.status
            : "submitted";
        void finalizeFromServerRef.current(status);
        break;
      }
      case "session_replaced": {
        replacedRef.current = true;
        setReplaced(true);
        setWsStatus("replaced");
        notify.warning("Sesi ujian aktif di tab atau perangkat lain. Koneksi ini dijeda.");
        break;
      }
      default:
        break;
    }
  };
  handleWsMessageRef.current = handleWsMessage;

  // 1. Hydrate session state, merging server answers with the local offline buffer.
  useEffect(() => {
    if (hydrateRef.current) return;
    hydrateRef.current = true;

    const serverAnswers: Record<string, ExamHydratedAnswer> = {};
    for (const answer of session.answers) {
      if (isRecord(answer.answer_payload)) {
        serverAnswers[answer.question_id] = {
          payload: answer.answer_payload,
          updatedAt: answer.saved_at,
          synced: true,
        };
      }
    }

    const localBuffer = readLocalBuffer(session.session_id);
    const merged: Record<string, ExamHydratedAnswer> = { ...serverAnswers };
    for (const [questionId, localEntry] of Object.entries(localBuffer)) {
      if (!session.questions.some((q) => q.id === questionId)) continue;
      const serverEntry = merged[questionId];
      const localAt = Date.parse(localEntry.updatedAt);
      const serverAt = serverEntry ? Date.parse(serverEntry.updatedAt) : NaN;
      if (
        !serverEntry ||
        (Number.isFinite(localAt) && (!Number.isFinite(serverAt) || localAt > serverAt))
      ) {
        merged[questionId] = {
          payload: localEntry.payload,
          updatedAt: localEntry.updatedAt,
          synced: false,
        };
      }
    }

    const nextDrafts: Record<string, ExamAnswerDraft> = {};
    for (const [questionId, entry] of Object.entries(merged)) {
      nextDrafts[questionId] = {
        questionId,
        payload: entry.payload,
        updatedAt: entry.updatedAt,
        synced: entry.synced,
      };
    }
    answersRef.current = nextDrafts;

    const initialRemaining = Math.max(0, session.remaining_seconds);
    remainingRef.current = initialRemaining;
    setRemainingSecondsState(initialRemaining);

    dispatch(
      hydrateExamSession({
        sessionId: session.session_id,
        remainingSeconds: initialRemaining,
        cheatWarnings: session.cheat_warnings_count,
        sessionStatus: session.status,
        answers: merged,
      }),
    );
    applyTimerSnapshot(initialRemaining, session.server_time, session.server_deadline_at);
    setMaxWarnings(session.max_cheat_warnings);
    setIsOnline(typeof navigator === "undefined" ? true : navigator.onLine);

    const firstUnanswered = session.questions.find(
      (q) => !hasAnswerPayload(q, merged[q.id]?.payload),
    );
    setSelectedQuestionId((firstUnanswered ?? session.questions[0])?.id ?? "");
    const recoveredCount = Object.values(merged).filter((entry) => !entry.synced).length;
    if (recoveredCount > 0) {
      notify.info(
        `Sesi dilanjutkan. ${recoveredCount} jawaban lokal yang belum tersinkron berhasil dipulihkan.`,
      );
    } else if (Object.keys(serverAnswers).length > 0) {
      notify.info("Sesi ujian dilanjutkan dengan jawaban tersimpan Anda.");
    }
    setReady(true);
  }, [applyTimerSnapshot, dispatch, session]);

  useEffect(() => {
    if (ready) answersRef.current = answers;
  }, [answers, ready]);

  // Persist latest drafts to localStorage for offline auto-save recovery.
  useEffect(() => {
    if (!ready || endedRef.current) return;
    writeLocalBuffer(session.session_id, answers);
  }, [answers, ready, session.session_id]);

  useEffect(() => {
    const supported = isFullscreenSupported();
    const active = Boolean(getFullscreenElement());
    setFullscreenSupported(supported);
    setIsFullscreen(active);
    if (active) {
      hasEnteredFullscreenRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (endedRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [ready]);

  useEffect(() => {
    return () => {
      void exitDocumentFullscreen();
    };
  }, []);

  // Timer anchored to server time / deadline.
  useEffect(() => {
    if (!ready) return;
    const tick = () => {
      const anchor = anchorRef.current;
      if (!anchor || endedRef.current) return;
      const nowServer = Date.now() + anchor.offsetMs;
      const nextRemaining = Math.max(
        0,
        Math.floor((anchor.deadlineMs - nowServer) / 1000),
      );
      if (nextRemaining !== remainingRef.current) {
        remainingRef.current = nextRemaining;
        setRemainingSecondsState(nextRemaining);
        dispatch(setRemainingSeconds(nextRemaining));
      }
      if (nextRemaining <= 0) {
        void autoSubmitRef.current();
      }
    };
    const interval = setInterval(tick, 250);
    tick();
    return () => clearInterval(interval);
  }, [dispatch, ready]);

  // Debounced save per changed answer.
  useEffect(() => {
    if (!ready || endedRef.current) return;
    const dirtyIds = Object.values(answers)
      .filter((draft) => !draft.synced)
      .map((draft) => draft.questionId);
    if (dirtyIds.length === 0) return;
    const timer = setTimeout(() => {
      for (const id of dirtyIds) {
        void flushAnswerRef.current(id);
      }
    }, AUTO_SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [answers, ready]);

  // Retry dirty answers and detect online/offline changes.
  useEffect(() => {
    if (!ready) return;
    setIsOnline(navigator.onLine);
    const retryDirty = () => {
      if (endedRef.current || endingRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      for (const draft of Object.values(answersRef.current)) {
        if (!draft.synced) {
          void flushAnswerRef.current(draft.questionId);
        }
      }
    };
    const handleOnline = () => {
      setIsOnline(true);
      notify.info("Koneksi internet kembali terhubung. Menyinkronkan jawaban tersimpan...");
      retryDirty();
    };
    const handleOffline = () => {
      setIsOnline(false);
      notify.warning("Koneksi internet terputus. Jawaban tetap disimpan sementara di perangkat Anda.");
    };
    const interval = setInterval(retryDirty, RETRY_INTERVAL_MS);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [ready]);

  // WebSocket for authoritative timer ticks, anti-cheat ACK, and single-session lock.
  useEffect(() => {
    if (!ready || replaced) return;
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let attempt = 0;

    const clearPing = () => {
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (disposed || endedRef.current || replacedRef.current) return;
      const wait = Math.min(10000, 1000 * 2 ** Math.min(attempt, 4));
      attempt += 1;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        void connect();
      }, wait);
    };

    const connect = async () => {
      if (disposed || endedRef.current || replacedRef.current) return;
      let token =
        tokenRef.current ||
        (typeof window !== "undefined"
          ? window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)
          : null);
      if (token && isTokenExpiringSoon(token, 60_000)) {
        const refreshed = await refreshAuthSession(dispatch);
        if (disposed || endedRef.current || replacedRef.current) return;
        if (refreshed.ok) {
          token = refreshed.payload.access_token;
          tokenRef.current = token;
        }
      }
      const url = buildExamWsUrl(session, token);
      if (!url) {
        setWsStatus("closed");
        scheduleReconnect();
        return;
      }
      setWsStatus("connecting");
      let socket: WebSocket;
      try {
        socket = new WebSocket(url);
      } catch {
        setWsStatus("closed");
        scheduleReconnect();
        return;
      }
      wsRef.current = socket;
      socket.onopen = () => {
        if (disposed) return;
        attempt = 0;
        setWsStatus("open");
        clearPing();
        pingTimer = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "ping" }));
          }
        }, 20000);
      };
      socket.onmessage = (event: MessageEvent) => {
        if (disposed || typeof event.data !== "string") return;
        try {
          const parsed: unknown = JSON.parse(event.data);
          if (isRecord(parsed)) {
            handleWsMessageRef.current(parsed);
          }
        } catch {
          // Ignore malformed frames.
        }
      };
      socket.onerror = () => {
        if (!disposed) setWsStatus("closed");
      };
      socket.onclose = () => {
        clearPing();
        if (wsRef.current === socket) wsRef.current = null;
        if (disposed || endedRef.current || replacedRef.current) return;
        setWsStatus("closed");
        scheduleReconnect();
      };
    };

    void connect();

    return () => {
      disposed = true;
      clearPing();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      const socket = wsRef.current;
      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        try {
          socket.close();
        } catch {
          // Ignore close errors.
        }
        if (wsRef.current === socket) wsRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, replaced, wsNonce, session.session_id]);

  // Anti-cheat listeners: visibility, focus, fullscreen exit, copy/paste, shortcuts & context menu.
  useEffect(() => {
    if (!ready) return;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const handleVisibility = () => {
      if (document.hidden) {
        if (!enteringFullscreenRef.current) {
          reportViolationRef.current("tab_switch", { reason: "visibility_hidden" });
        }
      } else if (pendingTabWarningRef.current && !endedRef.current && !endingRef.current) {
        const snapshot = pendingTabWarningRef.current;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        fallbackTimer = setTimeout(() => {
          if (pendingTabWarningRef.current && !endedRef.current && !endingRef.current) {
            setWarningMessage(snapshot.message);
            setViolationModal((prev) =>
              prev ?? {
                title:
                  snapshot.eventType === "tab_switch"
                    ? "Peringatan: Pindah Tab Terdeteksi!"
                    : "Peringatan: Fokus Jendela Terlepas!",
                message: `${snapshot.message} Harap tetap berada pada layar ujian.`,
                warnings: Math.max(1, cheatWarnings + 1),
                max: maxWarnings,
              },
            );
            pendingTabWarningRef.current = null;
          }
        }, 250);
      }
    };
    const handleBlur = () => {
      if (!document.hidden && !enteringFullscreenRef.current) {
        reportViolationRef.current("window_blur", { reason: "window_blur" });
      }
    };
    const handleFullscreenChange = () => {
      const active = Boolean(getFullscreenElement());
      setIsFullscreen(active);
      if (active) {
        hasEnteredFullscreenRef.current = true;
        setFullscreenError(null);
      } else if (hasEnteredFullscreenRef.current && !endedRef.current && !endingRef.current) {
        reportViolationRef.current("fullscreen_exit", { reason: "fullscreen_exit" });
      }
    };
    const handleClipboard = (event: ClipboardEvent) => {
      event.preventDefault();
      reportViolationRef.current("copy_paste_attempt", { action: event.type });
    };
    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      reportViolationRef.current("copy_paste_attempt", { action: "contextmenu" });
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (endedRef.current || endingRef.current) return;
      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;
      const isDevTools =
        event.key === "F12" || (mod && event.shiftKey && ["i", "j", "c", "k"].includes(key));
      const isRestrictedMod = mod && ["u", "s", "p", "t", "n", "w"].includes(key);
      const isClipboardKey = mod && ["c", "v", "x"].includes(key);
      const isPrintScreen = event.key === "PrintScreen";
      if (isDevTools || isRestrictedMod || isClipboardKey || isPrintScreen) {
        event.preventDefault();
        reportViolationRef.current("copy_paste_attempt", {
          action: "blocked_shortcut",
          key: event.key,
        });
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    document.addEventListener("copy", handleClipboard);
    document.addEventListener("cut", handleClipboard);
    document.addEventListener("paste", handleClipboard);
    document.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      document.removeEventListener("copy", handleClipboard);
      document.removeEventListener("cut", handleClipboard);
      document.removeEventListener("paste", handleClipboard);
      document.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [ready, cheatWarnings, maxWarnings]);

  const enterFullscreen = async () => {
    setFullscreenError(null);
    if (typeof document === "undefined") return;
    if (!isFullscreenSupported()) {
      const msg = "Browser ini tidak mendukung mode layar penuh.";
      setFullscreenError(msg);
      notify.warning(msg);
      return;
    }
    enteringFullscreenRef.current = true;
    const ok = await requestDocumentFullscreen();
    window.setTimeout(() => {
      enteringFullscreenRef.current = false;
    }, 1000);
    if (ok) {
      hasEnteredFullscreenRef.current = true;
      setIsFullscreen(true);
      setFullscreenError(null);
    } else {
      const msg =
        "Gagal masuk mode layar penuh. Pastikan izin layar penuh diizinkan, lalu klik tombol sekali lagi.";
      setFullscreenError(msg);
      notify.error(msg);
    }
  };

  const takeOverSession = () => {
    replacedRef.current = false;
    setReplaced(false);
    setWsStatus("connecting");
    setWsNonce((value) => value + 1);
    notify.info("Mengambil alih sesi ujian kembali di perangkat ini...");
  };

  const goToQuestionIndex = (index: number) => {
    if (index < 0 || index >= orderedQuestions.length) return;
    setSelectedQuestionId(orderedQuestions[index].id);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const toggleFlag = (questionId: string) => {
    setFlagged((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const openSubmitDialog = () => {
    setSubmitError(null);
    setSubmitDialogOpen(true);
  };

  if (!ready) {
    return (
      <CbtLoadingScreen
        label="Menyiapkan lembar ujian..."
        detail="Memulihkan jawaban tersimpan dan menyelaraskan timer server."
      />
    );
  }

  if (orderedQuestions.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] px-4 py-10">
        <Card className="w-full max-w-md">
          <CardContent className="p-6 text-center">
            <AlertTriangle className="mx-auto h-10 w-10 text-[#F59E0B]" />
            <h1 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
              Paket Ujian Belum Memiliki Soal
            </h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Hubungi pengelola ujian. Sesi tidak dapat dikerjakan tanpa butir soal.
            </p>
            <Button variant="cta" className="mt-5" asChild>
              <Link href={backHref}>
                <ArrowLeft className="h-4 w-4" /> Kembali ke Katalog
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectedIndex = Math.max(
    0,
    orderedQuestions.findIndex((q) => q.id === selectedQuestionId),
  );
  const selectedQuestion = orderedQuestions[selectedIndex] ?? orderedQuestions[0];
  const selectedDraft = answers[selectedQuestion.id];
  const selectedPayload = isRecord(selectedDraft?.payload) ? selectedDraft.payload : {};
  const selectedFlagged = Boolean(flagged[selectedQuestion.id]);

  const answeredCount = orderedQuestions.filter((q) =>
    hasAnswerPayload(q, answers[q.id]?.payload),
  ).length;
  const unansweredQuestions = orderedQuestions.filter(
    (q) => !hasAnswerPayload(q, answers[q.id]?.payload),
  );
  const flaggedQuestions = orderedQuestions.filter((q) => Boolean(flagged[q.id]));
  const questionNumberMap = new Map(orderedQuestions.map((q, idx) => [q.id, idx + 1]));
  const unsyncedCount = Object.values(answers).filter((draft) => !draft.synced).length;
  const totalPoints = orderedQuestions.reduce((sum, q) => sum + q.points, 0);
  const totalDurationSeconds = Math.max(1, session.duration_minutes * 60);
  const progressPercent = Math.min(
    100,
    Math.max(0, (remainingSeconds / totalDurationSeconds) * 100),
  );
  const locked = submitting || endingOverlay !== null;
  const showFullscreenGate =
    fullscreenSupported && !isFullscreen && !replaced && !endingOverlay;
  const recentCheatLabels = warningMessage
    ? warningMessage
    : "Aktivitas pelanggaran tercatat pada audit log. Tetap fokus pada layar ujian.";

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-page)]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B2857] text-white shadow-lg">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/images/logo-genmatika.png"
              alt="GENMATIKA"
              className="h-9 w-9 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="max-w-[46vw] truncate text-sm font-bold sm:max-w-md sm:text-base">
                  {session.exam_title}
                </span>
                <Badge
                  variant="info"
                  className="hidden bg-white/10 text-sky-200 sm:inline-flex"
                >
                  {EXAM_TYPE_LABELS[session.exam_type] ?? session.exam_type}
                </Badge>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-blue-200">
                <span>
                  Percobaan {session.attempt_number}/{session.max_attempts}
                </span>
                <span>
                  {orderedQuestions.length} soal • {formatScore(totalPoints)} poin
                </span>
                <span className="inline-flex items-center gap-1 text-amber-200">
                  <ShieldAlert className="h-3 w-3" /> Anti-Cheat Aktif · Layar Penuh &amp; Anti Pindah Tab
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={cn(
                "inline-flex items-center gap-2 rounded border px-3 py-1.5 font-mono text-lg font-bold tabular-nums",
                remainingSeconds <= 300
                  ? "border-white/20 bg-red-600/80 text-white"
                  : remainingSeconds <= 600
                    ? "border-white/20 bg-amber-600/80 text-white"
                    : "border-white/15 bg-white/10 text-white",
              )}
              title="Sisa waktu menurut server"
            >
              <Clock className="h-4 w-4" />
              {formatSecondsClock(remainingSeconds)}
            </div>

            {wsStatus === "open" ? (
              <span
                className="inline-flex items-center gap-1.5 rounded bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200"
                title="Timer server realtime via WebSocket"
              >
                <Wifi className="h-3.5 w-3.5" /> Realtime
              </span>
            ) : wsStatus === "connecting" ? (
              <span className="inline-flex items-center gap-1.5 rounded bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menyambung
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 rounded bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-200"
                title="Koneksi realtime terputus; autosave HTTP tetap berjalan"
              >
                <WifiOff className="h-3.5 w-3.5" /> Autosave HTTP
              </span>
            )}

            {!isOnline ? (
              <span className="inline-flex items-center gap-1.5 rounded bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-200">
                <WifiOff className="h-3.5 w-3.5" /> Offline • buffer lokal
              </span>
            ) : lastSyncError ? (
              <span
                className="inline-flex items-center gap-1.5 rounded bg-red-500/20 px-2.5 py-1.5 text-[11px] font-medium text-red-200"
                title={lastSyncError}
              >
                <AlertTriangle className="h-3.5 w-3.5" /> Sinkron ulang
              </span>
            ) : unsyncedCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menyimpan{" "}
                {unsyncedCount}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> Tersimpan
              </span>
            )}

            {fullscreenSupported && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-[11px] font-medium",
                  isFullscreen
                    ? "bg-emerald-500/15 text-emerald-200"
                    : "bg-amber-500/20 text-amber-100",
                )}
                title={isFullscreen ? "Mode layar penuh aktif" : "Mode layar penuh belum aktif"}
              >
                <Maximize className="h-3.5 w-3.5" /> {isFullscreen ? "Layar Penuh" : "Non-Fullscreen"}
              </span>
            )}

            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-[11px] font-semibold",
                cheatWarnings >= maxWarnings
                  ? "bg-red-600/80 text-white"
                  : cheatWarnings > 0
                    ? "bg-amber-500/25 text-amber-100"
                    : "bg-white/10 text-blue-100",
              )}
              title="Jumlah peringatan pelanggaran anti-cheat"
            >
              <ShieldAlert className="h-3.5 w-3.5" /> Peringatan {cheatWarnings}/{maxWarnings}
            </span>

            <Button
              variant="cta"
              size="sm"
              onClick={openSubmitDialog}
              disabled={locked}
            >
              <Send className="h-3.5 w-3.5" /> Kumpulkan
            </Button>
          </div>
        </div>
        <div className="h-1 w-full bg-white/10">
          <div
            className={cn(
              "h-full transition-[width] duration-500",
              remainingSeconds <= 300 ? "bg-[#DC2626]" : "bg-[#1688D4]",
            )}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      {(cheatWarnings > 0 || warningMessage) && (
        <div className="border-b border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900/50">
          <div className="mx-auto flex max-w-[1400px] items-start gap-2.5 px-4 py-2.5 text-xs text-[var(--text-primary)] sm:px-6">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
            <div className="flex-1">
              <span className="font-semibold text-[#B45309]">
                Peringatan Anti-Cheat ({cheatWarnings}/{maxWarnings}):{" "}
              </span>
              <span className="text-[var(--text-secondary)]">{recentCheatLabels}</span>
            </div>
            {warningMessage && (
              <button
                type="button"
                aria-label="Tutup peringatan"
                onClick={() => setWarningMessage(null)}
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      <main
        className={cn(
          "mx-auto w-full max-w-[1400px] flex-1 px-4 py-5 sm:px-6",
          locked && "pointer-events-none opacity-70 select-none",
        )}
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Card className="order-2 overflow-hidden lg:order-1">
            <CardContent className="p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded bg-[#0B2857] text-sm font-bold text-white">
                    {selectedIndex + 1}
                  </span>
                  <Badge variant="info">
                    {QUESTION_TYPE_LABELS[selectedQuestion.question_type] ??
                      selectedQuestion.question_type}
                  </Badge>
                  <Badge variant="outline">{formatScore(selectedQuestion.points)} poin</Badge>
                </div>
                <Button
                  variant={selectedFlagged ? "cta" : "outline"}
                  size="sm"
                  onClick={() => toggleFlag(selectedQuestion.id)}
                  disabled={locked}
                >
                  <Flag
                    className={cn(
                      "h-3.5 w-3.5",
                      selectedFlagged && "fill-current",
                    )}
                  />
                  {selectedFlagged ? "Ditandai Ragu" : "Tandai Ragu-ragu"}
                </Button>
              </div>

              <div
                className="genmatika-prose mt-5 select-none text-base sm:text-[17px]"
                dangerouslySetInnerHTML={{
                  __html: sanitizeArticleHtml(selectedQuestion.question_text),
                }}
              />

              <div className="mt-6 select-none [&_input]:select-text [&_textarea]:select-text">
                <QuestionAnswerInput
                  question={selectedQuestion}
                  payload={selectedPayload}
                  disabled={locked}
                  onChange={(payload) => setAnswer(selectedQuestion.id, payload)}
                />
              </div>

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                <Button
                  variant="outline"
                  onClick={() => goToQuestionIndex(selectedIndex - 1)}
                  disabled={selectedIndex <= 0 || locked}
                >
                  <ChevronLeft className="h-4 w-4" /> Sebelumnya
                </Button>
                <span className="hidden text-xs text-[var(--text-muted)] sm:inline">
                  Soal {selectedIndex + 1} dari {orderedQuestions.length}
                </span>
                {selectedIndex < orderedQuestions.length - 1 ? (
                  <Button
                    variant="default"
                    onClick={() => goToQuestionIndex(selectedIndex + 1)}
                    disabled={locked}
                  >
                    Berikutnya <ChevronRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button variant="cta" onClick={openSubmitDialog} disabled={locked}>
                    <Send className="h-4 w-4" /> Kumpulkan Ujian
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="order-1 space-y-4 lg:sticky lg:top-[96px] lg:order-2 lg:self-start">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                    <ListChecks className="h-4 w-4 text-[#1688D4]" /> Navigasi Soal
                  </h3>
                  <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                    {answeredCount}/{orderedQuestions.length}
                  </span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-sm bg-slate-200/70 dark:bg-slate-700/60">
                  <div
                    className="h-full rounded-sm bg-[#159B79] transition-all"
                    style={{
                      width: `${
                        orderedQuestions.length > 0
                          ? (answeredCount / orderedQuestions.length) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>

                <div className="mt-3.5 grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-6">
                  {orderedQuestions.map((question, idx) => {
                    const isCurrent = question.id === selectedQuestion.id;
                    const isAnswered = hasAnswerPayload(
                      question,
                      answers[question.id]?.payload,
                    );
                    const isFlagged = Boolean(flagged[question.id]);
                    return (
                      <button
                        key={question.id}
                        type="button"
                        title={`Soal ${idx + 1}`}
                        onClick={() => goToQuestionIndex(idx)}
                        className={cn(
                          "relative flex h-10 items-center justify-center rounded border text-xs font-bold transition-all",
                          isCurrent
                            ? "border-transparent bg-[#0B2857] text-white shadow-sm"
                            : isAnswered
                              ? "border-[var(--border-subtle)] bg-slate-100 text-[#0F7A5F] hover:bg-slate-200/80 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-slate-700"
                              : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-slate-50 dark:hover:bg-slate-900/50",
                        )}
                      >
                        {idx + 1}
                        {isFlagged && (
                          <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full border border-white bg-[#F59E0B] dark:border-slate-900" />
                        )}
                        {isAnswered && !isCurrent && (
                          <span className="absolute right-0.5 bottom-0.5 h-1.5 w-1.5 rounded-full bg-[#159B79]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#0B2857]" />
                    Soal aktif
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm border border-[var(--border-subtle)] bg-slate-100 dark:bg-slate-800" />
                    Terjawab
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-card)]" />
                    Belum dijawab
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-sm bg-[#F59E0B]" />
                    Ragu-ragu
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card className="hidden lg:block">
              <CardContent className="space-y-2.5 p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                <div className="font-semibold text-[var(--text-primary)]">
                  Ketentuan Pengerjaan
                </div>
                <p className="flex gap-2">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#159B79]" />
                  Jawaban tersimpan otomatis ke server dan buffer lokal perangkat.
                </p>
                <p className="flex gap-2">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1688D4]" />
                  Timer mengikuti waktu server. Jawaban ditolak setelah batas waktu + toleransi.
                </p>
                <p className="flex gap-2">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF9418]" />
                  Anti-Cheat aktif: wajib layar penuh, dilarang berpindah tab/jendela, dan
                  copy-paste/pintasan diblokir. Melebihi {maxWarnings} peringatan akan
                  mendiskualifikasi sesi secara otomatis.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      {/* Submit Confirmation Dialog */}
      <Dialog
        open={submitDialogOpen}
        onOpenChange={(open) => {
          if (submitting) return;
          setSubmitDialogOpen(open);
        }}
      >
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Kumpulkan Ujian Sekarang?</DialogTitle>
            <DialogDescription>
              Setelah dikumpulkan, jawaban tidak dapat diubah lagi. Soal objektif langsung dinilai;
              jawaban esai menunggu penilaian mentor.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5">
                <div className="text-lg font-extrabold text-[#159B79]">{answeredCount}</div>
                <div className="text-[11px] text-[var(--text-muted)]">Terjawab</div>
              </div>
              <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5">
                <div className="text-lg font-extrabold text-[#DC2626]">
                  {unansweredQuestions.length}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">Kosong</div>
              </div>
              <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5">
                <div className="text-lg font-extrabold text-[#F59E0B]">
                  {flaggedQuestions.length}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">Ragu-ragu</div>
              </div>
            </div>

            {unansweredQuestions.length > 0 && (
              <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2.5 text-xs text-[var(--text-secondary)] dark:bg-slate-900/50">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                <span>
                  <strong className="text-[var(--text-primary)]">{unansweredQuestions.length} soal belum dijawab:</strong> nomor{" "}
                  {unansweredQuestions
                    .map((q) => questionNumberMap.get(q.id) ?? "?")
                    .join(", ")}
                  . Soal kosong mendapat skor 0.
                </span>
              </div>
            )}

            {flaggedQuestions.length > 0 && (
              <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-xs text-[var(--text-secondary)]">
                Soal ditandai ragu-ragu: nomor{" "}
                {flaggedQuestions
                  .map((q) => questionNumberMap.get(q.id) ?? "?")
                  .join(", ")}
                .
              </div>
            )}

            {unsyncedCount > 0 && (
              <p className="text-xs text-[var(--text-muted)]">
                {unsyncedCount} jawaban masih menunggu sinkronisasi; sistem akan menyimpannya
                terlebih dahulu sebelum pengumpulan.
              </p>
            )}

            {submitError && (
              <div className="flex items-start gap-2 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2.5 text-xs text-red-700 dark:bg-slate-900/50 dark:text-red-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
              <Button
                variant="outline"
                onClick={() => setSubmitDialogOpen(false)}
                disabled={submitting}
              >
                Periksa Lagi
              </Button>
              <Button
                variant="cta"
                onClick={() => void handleManualSubmit()}
                disabled={submitting}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Ya, Kumpulkan Sekarang
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Mandatory Fullscreen Gate (ALL CBT Sessions) */}
      {showFullscreenGate && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#071B3B]/95 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md">
            <CardContent className="p-6 text-center sm:p-8">
              <div
                className={cn(
                  "mx-auto flex h-14 w-14 items-center justify-center rounded border border-[var(--border-subtle)] bg-slate-50 dark:bg-slate-900/50",
                  hasEnteredFullscreenRef.current ? "text-[#DC2626]" : "text-[#1688D4]",
                )}
              >
                {hasEnteredFullscreenRef.current ? (
                  <ShieldAlert className="h-7 w-7" />
                ) : (
                  <Maximize className="h-7 w-7" />
                )}
              </div>
              <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
                {hasEnteredFullscreenRef.current
                  ? "Anda Keluar dari Mode Layar Penuh!"
                  : "Mode Layar Penuh & Anti-Cheat Wajib"}
              </h2>
              {hasEnteredFullscreenRef.current ? (
                <div className="mt-2 space-y-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  <p>
                    Pelanggaran tercatat pada audit log ujian. Kembali ke mode layar penuh untuk
                    melanjutkan pengerjaan soal.
                  </p>
                  <div className="rounded border border-red-200 bg-red-50/70 px-3 py-2 text-xs font-semibold text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                    Peringatan {cheatWarnings}/{maxWarnings}
                    {warningMessage ? ` — ${warningMessage}` : ""}
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-left text-xs text-[var(--text-secondary)]">
                  <p className="font-semibold text-[var(--text-primary)]">
                    Aturan Anti-Cheat Ujian CBT:
                  </p>
                  <ul className="list-disc space-y-1 pl-4">
                    <li>Layar wajib penuh selama pengerjaan ujian berlangsung.</li>
                    <li>Dilarang berpindah tab, meminimalkan browser, atau membuka aplikasi lain.</li>
                    <li>Klik kanan, salin/tempel, dan pintasan DevTools/tab diblokir.</li>
                    <li>
                      Maksimal <strong>{maxWarnings} peringatan</strong>; pelanggaran berikutnya
                      otomatis mendiskualifikasi sesi.
                    </li>
                  </ul>
                </div>
              )}
              {fullscreenError && (
                <p className="mt-3 rounded border border-[var(--border-subtle)] bg-slate-50 px-3 py-2 text-xs text-red-700 dark:bg-slate-900/50 dark:text-red-300">
                  {fullscreenError}
                </p>
              )}
              <Button variant="cta" className="mt-5 w-full" onClick={() => void enterFullscreen()}>
                <Maximize className="h-4 w-4" />
                {hasEnteredFullscreenRef.current
                  ? "Kembali ke Layar Penuh & Lanjutkan"
                  : "Masuk Layar Penuh & Mulai Mengerjakan"}
              </Button>
              <p className="mt-3 text-[11px] text-[var(--text-muted)]">
                Timer server tetap berjalan — tersisa:{" "}
                <strong>{formatSecondsClock(remainingSeconds)}</strong>
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Anti-Tab-Switch / Violation Warning Modal */}
      {violationModal && !showFullscreenGate && !replaced && !endingOverlay && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md border-amber-300 dark:border-amber-800">
            <CardContent className="p-6 text-center sm:p-8">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded border border-amber-200 bg-amber-50 text-[#B45309] dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                <ShieldAlert className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
                {violationModal.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {violationModal.message}
              </p>
              <div className="mt-4 rounded border border-red-200 bg-red-50/70 px-3 py-2 text-xs font-semibold text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                Status Peringatan: {violationModal.warnings}/{violationModal.max}
                {violationModal.warnings >= violationModal.max
                  ? " — Pelanggaran berikutnya akan mendiskualifikasi sesi!"
                  : ""}
              </div>
              <Button
                variant="cta"
                className="mt-5 w-full"
                onClick={() => {
                  setViolationModal(null);
                  if (fullscreenSupported && !getFullscreenElement()) {
                    void enterFullscreen();
                  }
                }}
              >
                Saya Mengerti &amp; Kembali Mengerjakan
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Session Replaced Overlay */}
      {replaced && !endingOverlay && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#071B3B]/95 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md">
            <CardContent className="p-6 text-center sm:p-8">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded border border-[var(--border-subtle)] bg-slate-50 text-[#B45309] dark:bg-slate-900/50 dark:text-amber-300">
                <ShieldAlert className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
                Sesi Terbuka di Perangkat Lain
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                Sesi ujian ini hanya boleh aktif pada satu koneksi. Koneksi baru dari perangkat/tab
                lain menggantikan koneksi ini. Ambil alih kembali jika Anda ingin melanjutkan di
                perangkat ini.
              </p>
              <div className="mt-5 flex flex-col gap-2">
                <Button variant="cta" onClick={takeOverSession}>
                  <Wifi className="h-4 w-4" /> Ambil Alih Kembali di Perangkat Ini
                </Button>
                <Button variant="outline" asChild>
                  <Link href={backHref}>
                    <ArrowLeft className="h-4 w-4" /> Kembali ke Katalog CBT
                  </Link>
                </Button>
              </div>
              <p className="mt-3 text-[11px] text-[var(--text-muted)]">
                Timer tersisa: <strong>{formatSecondsClock(remainingSeconds)}</strong>
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Ending Overlay */}
      {endingOverlay && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-sm">
            <CardContent className="p-6 text-center">
              <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#1688D4]" />
              <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">
                {endingOverlay}
              </h3>
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Jangan menutup halaman atau memutus koneksi internet.
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

interface QuestionAnswerInputProps {
  question: ExamQuestionPublic;
  payload: Record<string, unknown>;
  disabled: boolean;
  onChange: (payload: Record<string, unknown>) => void;
}

function QuestionAnswerInput({
  question,
  payload,
  disabled,
  onChange,
}: QuestionAnswerInputProps) {
  const options = useMemo(() => sortOptions(question.options), [question.options]);
  const matchingLefts = useMemo(
    () => seededShuffle(options.filter(isLeftOption), `${question.id}:left`),
    [options, question.id],
  );
  const matchingRights = useMemo(
    () => seededShuffle(options.filter(isRightOption), `${question.id}:right`),
    [options, question.id],
  );

  switch (question.question_type) {
    case "multiple_choice":
    case "true_false": {
      const selectedId =
        typeof payload.selected_option_id === "string" ? payload.selected_option_id : "";
      return (
        <div className="space-y-2.5">
          {options.length === 0 && (
            <p className="rounded border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
              Opsi jawaban tidak tersedia.
            </p>
          )}
          {options.map((option, idx) => {
            const selected = selectedId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() =>
                  onChange({
                    selected_option_id: option.id,
                    selected_option_label: option.option_label,
                    selected_option_text: option.option_text,
                  })
                }
                className={cn(
                  "flex w-full items-start gap-3 rounded border p-3.5 text-left transition-all",
                  selected
                    ? "border-transparent bg-[#0B2857] text-white shadow-sm"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-slate-50 dark:hover:bg-slate-900/50",
                  disabled && "cursor-not-allowed opacity-70",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border text-xs font-bold",
                    selected
                      ? "border-white/30 bg-white/15 text-white"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)]",
                  )}
                >
                  {option.option_label || String.fromCharCode(65 + idx)}
                </span>
                <span
                  className={cn(
                    "flex-1 text-sm leading-relaxed whitespace-pre-line",
                    selected ? "text-white" : "text-[var(--text-primary)]",
                  )}
                >
                  {option.option_text}
                </span>
                {selected && (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-white" />
                )}
              </button>
            );
          })}
        </div>
      );
    }

    case "complex_multiple_choice": {
      const selectedIds = new Set(
        Array.isArray(payload.selected_option_ids)
          ? payload.selected_option_ids.filter(
              (value): value is string => typeof value === "string",
            )
          : [],
      );
      return (
        <div className="space-y-3">
          <p className="text-xs text-[var(--text-muted)]">
            Pilih semua jawaban yang benar. Jawaban bisa lebih dari satu.
          </p>
          <div className="space-y-2.5">
            {options.length === 0 && (
              <p className="rounded border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                Opsi jawaban tidak tersedia.
              </p>
            )}
            {options.map((option, idx) => {
              const checked = selectedIds.has(option.id);
              const toggle = () => {
                const next = new Set(selectedIds);
                if (next.has(option.id)) next.delete(option.id);
                else next.add(option.id);
                const picked = options.filter((opt) => next.has(opt.id));
                onChange({
                  selected_option_ids: picked.map((opt) => opt.id),
                  selected_option_labels: picked.map((opt) => opt.option_label),
                  selected_option_texts: picked.map((opt) => opt.option_text),
                });
              };
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={checked}
                  onClick={toggle}
                  className={cn(
                    "flex w-full items-start gap-3 rounded border p-3.5 text-left transition-all",
                    checked
                      ? "border-transparent bg-[#0B2857] text-white shadow-sm"
                      : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-slate-50 dark:hover:bg-slate-900/50",
                    disabled && "cursor-not-allowed opacity-70",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border",
                      checked
                        ? "border-white/40 bg-white text-[#0B2857]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)]",
                    )}
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <span
                    className={cn(
                      "flex-1 text-sm leading-relaxed whitespace-pre-line",
                      checked ? "text-white" : "text-[var(--text-primary)]",
                    )}
                  >
                    <span
                      className={cn(
                        "mr-1.5 font-semibold",
                        checked ? "text-white/90" : "text-[var(--text-secondary)]",
                      )}
                    >
                      {option.option_label || String.fromCharCode(65 + idx)}.
                    </span>
                    {option.option_text}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    case "short_answer": {
      const text = typeof payload.text === "string" ? payload.text : "";
      return (
        <div className="space-y-2">
          <label
            htmlFor={`answer-${question.id}`}
            className="block text-xs font-semibold text-[var(--text-secondary)]"
          >
            Jawaban Singkat
          </label>
          <Input
            id={`answer-${question.id}`}
            value={text}
            onChange={(event) => onChange({ text: event.target.value })}
            disabled={disabled}
            placeholder="Tulis jawaban singkat Anda di sini..."
            className="h-11"
            autoComplete="off"
            spellCheck={false}
            maxLength={1000}
          />
          <p className="text-[11px] text-[var(--text-muted)]">
            Jawaban dinilai otomatis berdasarkan kunci jawaban yang diterima. Periksa ejaan dengan
            teliti.
          </p>
        </div>
      );
    }

    case "essay": {
      const text = typeof payload.text === "string" ? payload.text : "";
      return (
        <div className="space-y-2">
          <label
            htmlFor={`answer-${question.id}`}
            className="block text-xs font-semibold text-[var(--text-secondary)]"
          >
            Jawaban Esai
          </label>
          <textarea
            id={`answer-${question.id}`}
            rows={9}
            value={text}
            onChange={(event) => onChange({ text: event.target.value })}
            disabled={disabled}
            placeholder="Tulis jawaban esai lengkap beserta argumentasi dan contoh konkret..."
            className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:ring-2 focus-visible:ring-[#1688D4] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70"
            maxLength={12000}
          />
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Jawaban esai dinilai oleh guru/mentor setelah ujian dikumpulkan.</span>
            <span>{text.length} karakter</span>
          </div>
        </div>
      );
    }

    case "matching": {
      const currentMap = new Map<string, string>();
      if (Array.isArray(payload.matches)) {
        for (const item of payload.matches) {
          if (
            isRecord(item) &&
            typeof item.left_option_id === "string" &&
            typeof item.right_option_id === "string"
          ) {
            currentMap.set(item.left_option_id, item.right_option_id);
          }
        }
      }
      const buildMatchesPayload = (map: Map<string, string>) => {
        const matches: Record<string, string>[] = [];
        for (const left of matchingLefts) {
          const rightId = map.get(left.id);
          if (!rightId) continue;
          const right = matchingRights.find((item) => item.id === rightId);
          if (!right) continue;
          matches.push({
            left_option_id: left.id,
            right_option_id: right.id,
            left_label: left.option_label,
            left_text: left.option_text,
            right_label: right.option_label,
            right_text: right.option_text,
          });
        }
        return matches;
      };
      return (
        <div className="space-y-3">
          <p className="text-xs text-[var(--text-muted)]">
            Pilih pasangan yang tepat untuk setiap pernyataan di kolom kiri.
          </p>
          {matchingLefts.length === 0 || matchingRights.length === 0 ? (
            <p className="rounded border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
              Opsi menjodohkan tidak lengkap. Hubungi pengawas ujian.
            </p>
          ) : (
            <div className="space-y-3">
              {matchingLefts.map((left, idx) => {
                const selectedRightId = currentMap.get(left.id) ?? "";
                return (
                  <div
                    key={left.id}
                    className={cn(
                      "rounded border border-[var(--border-subtle)] p-3.5 transition-colors",
                      selectedRightId
                        ? "bg-slate-50 dark:bg-slate-900/50"
                        : "bg-[var(--bg-card)]",
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#0B2857] text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <span className="flex-1 text-sm leading-relaxed font-medium text-[var(--text-primary)]">
                        {left.option_text}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-2 pl-8">
                      <span className="shrink-0 text-xs font-semibold text-[var(--text-muted)]">
                        Pasangan:
                      </span>
                      <select
                        value={selectedRightId}
                        disabled={disabled}
                        aria-label={`Pasangan untuk ${left.option_text}`}
                        onChange={(event) => {
                          const nextMap = new Map(currentMap);
                          if (event.target.value) nextMap.set(left.id, event.target.value);
                          else nextMap.delete(left.id);
                          onChange({ matches: buildMatchesPayload(nextMap) });
                        }}
                        className="h-9 min-w-0 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-[#1688D4] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        <option value="">— Pilih pasangan kanan —</option>
                        {matchingRights.map((right) => (
                          <option key={right.id} value={right.id}>
                            {right.option_text}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    default:
      return (
        <div className="rounded border border-dashed border-[var(--border-subtle)] p-4 text-xs text-[var(--text-muted)]">
          Tipe soal ({question.question_type}) belum didukung oleh antarmuka CBT. Laporkan ke
          pengawas ujian.
        </div>
      );
  }
}
