/**
 * GENMATIKA — Phase 2 CBT High-Concurrency Load Test (k6)
 * ----------------------------------------------------------------------------
 * Mensimulasikan ribuan peserta CBT bersamaan:
 *   register (sekali per VU) -> start/resume sesi -> autosave jawaban (6 tipe soal)
 *   -> koneksi WebSocket /ws/exam/{session_id} (timer tick + ping/pong)
 *   -> submit -> verifikasi hasil -> ulangi siklus sampai skenario selesai.
 *
 * Prasyarat:
 *   - Backend sudah berjalan (default http://127.0.0.1:5150) dan data demo/seed
 *     sudah tersedia (manager `exammgr@genmatika.id` / `password123`).
 *   - k6 terpasang: https://k6.io/docs/get-started/installation/
 *
 * Contoh eksekusi (default 1.000 VU concurrent):
 *   k6 run loadtest/k6_cbt.js
 *
 * Contoh lain:
 *   BASE_URL=http://127.0.0.1:5150 VUS=1200 HOLD_SECONDS=30 k6 run loadtest/k6_cbt.js
 *   EXAM_ID=<uuid> VUS=1000 k6 run loadtest/k6_cbt.js
 *
 * Catatan:
 *   - Script membuat/memakai ulang paket ujian khusus berjudul
 *     "LOADTEST CBT - JANGAN HAPUS (k6)" dengan max_attempts sangat besar dan
 *     strict_anticheat=false agar tiap iterasi VU dapat memulai sesi baru.
 *   - Setiap VU mendaftarkan satu akun unik sekali, lalu memakai ulang tokennya.
 */

import { check, sleep } from "k6";
import http from "k6/http";
import ws from "k6/ws";
import { Counter, Rate, Trend } from "k6/metrics";

function intEnv(name, fallback) {
  const raw = __ENV[name];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

const BASE_URL = (__ENV.BASE_URL || "http://127.0.0.1:5150").replace(/\/+$/, "");
const WS_BASE = (__ENV.WS_BASE || BASE_URL.replace(/^http/i, "ws")).replace(/\/+$/, "");

const VUS = Math.max(1, intEnv("VUS", 1000));
const RAMP_UP = __ENV.RAMP_UP || "2m";
const PLATEAU = __ENV.PLATEAU || "3m";
const RAMP_DOWN = __ENV.RAMP_DOWN || "30s";

const HOLD_SECONDS = Math.max(1, intEnv("HOLD_SECONDS", 20));
const THINK_SECONDS = Math.max(0, intEnv("THINK_SECONDS", 1));
const PING_INTERVAL_MS = Math.max(1000, intEnv("PING_INTERVAL_MS", 5000));
const MAX_ANSWERS = Math.max(0, intEnv("MAX_ANSWERS", 0)); // 0 = semua soal

const STUDENT_PASSWORD = __ENV.STUDENT_PASSWORD || "password123";
const MANAGER_EMAIL = __ENV.MANAGER_EMAIL || "exammgr@genmatika.id";
const MANAGER_PASSWORD = __ENV.MANAGER_PASSWORD || "password123";
const FIXED_EXAM_ID = __ENV.EXAM_ID || "";
const LOADTEST_TITLE = __ENV.EXAM_TITLE || "LOADTEST CBT - JANGAN HAPUS (k6)";

// ============================================================================
// Custom metrics
// ============================================================================
const wsConnectedRate = new Rate("ws_connected_rate");
const sessionCompletedRate = new Rate("session_completed_rate");
const sessionCompleted = sessionCompletedRate; // alias used below
const wsOpenMs = new Trend("ws_open_ms", true);
const wsReadyMs = new Trend("ws_ready_ms", true);
const examStartMs = new Trend("exam_start_ms", true);
const answerSaveMs = new Trend("answer_save_ms", true);
const submitMs = new Trend("submit_ms", true);
const wsConnectErrors = new Counter("ws_connect_errors");
const answerSaves = new Counter("answer_saves");
const wsTimerTicks = new Counter("ws_timer_ticks");

// ============================================================================
// k6 options
// ============================================================================
export const options = {
  scenarios: {
    cbt_concurrent: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: RAMP_UP, target: VUS },
        { duration: PLATEAU, target: VUS },
        { duration: RAMP_DOWN, target: 0 },
      ],
      gracefulRampDown: "30s",
      gracefulStop: "60s",
    },
  },
  setupTimeout: "3m",
  thresholds: {
    checks: ["rate>0.98"],
    ws_connected_rate: ["rate>0.99"],
    session_completed_rate: ["rate>0.99"],
    ws_open_ms: ["p(95)<1500", "p(99)<3000"],
    ws_ready_ms: ["p(95)<2000", "p(99)<4000"],
    exam_start_ms: ["p(95)<1500", "p(99)<3500"],
    answer_save_ms: ["p(95)<1000", "p(99)<2500"],
    submit_ms: ["p(95)<3000", "p(99)<6000"],
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<2500", "p(99)<5000"],
  },
};

// ============================================================================
// Helpers
// ============================================================================
function safeJson(res) {
  try {
    return res.json();
  } catch (_err) {
    return null;
  }
}

function parseJson(raw) {
  try {
    return JSON.parse(raw);
  } catch (_err) {
    return null;
  }
}

function requestParams(token, name) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return { headers, tags: { name } };
}

function findExamId(exams, title) {
  if (!Array.isArray(exams)) return null;
  const match = exams.find(
    (exam) =>
      exam &&
      exam.title === title &&
      exam.status === "published" &&
      !exam.school_id &&
      Number(exam.questions_count) > 0,
  );
  return match ? match.id : null;
}

// ============================================================================
// Setup: login manager, siapkan paket ujian khusus load test
// ============================================================================
export function setup() {
  if (FIXED_EXAM_ID) {
    return { examId: FIXED_EXAM_ID, examTitle: "(EXAM_ID dari env)" };
  }

  const loginRes = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ email: MANAGER_EMAIL, password: MANAGER_PASSWORD }),
    requestParams(null, "SETUP POST /auth/login"),
  );
  const loginBody = safeJson(loginRes);
  const managerToken =
    loginBody && loginBody.data ? loginBody.data.access_token : null;
  if (loginRes.status !== 200 || !managerToken) {
    throw new Error(
      `Setup gagal login manager (${loginRes.status}): ${String(loginRes.body).slice(0, 300)}. ` +
        "Pastikan backend berjalan dan seed demo sudah dijalankan, atau set env EXAM_ID.",
    );
  }

  const listRes = http.get(
    `${BASE_URL}/api/v1/exams?search=${encodeURIComponent("LOADTEST CBT")}&per_page=100`,
    requestParams(managerToken, "SETUP GET /exams"),
  );
  const listBody = safeJson(listRes);
  if (listRes.status === 200) {
    const existingId = findExamId(listBody && listBody.data, LOADTEST_TITLE);
    if (existingId) {
      return { examId: existingId, examTitle: LOADTEST_TITLE };
    }
  }

  // Ambil soal dari bank soal (utamakan keragaman 6 tipe)
  const questionsRes = http.get(
    `${BASE_URL}/api/v1/questions?per_page=50`,
    requestParams(managerToken, "SETUP GET /questions"),
  );
  const questionsBody = safeJson(questionsRes);
  const allQuestions =
    questionsBody && Array.isArray(questionsBody.data) ? questionsBody.data : [];
  if (questionsRes.status !== 200 || allQuestions.length === 0) {
    throw new Error(
      `Setup gagal memuat bank soal (${questionsRes.status}). ` +
        "Jalankan seed backend terlebih dahulu agar tersedia soal untuk load test.",
    );
  }

  const selected = [];
  const seenTypes = new Set();
  for (const q of allQuestions) {
    if (!q || !q.id || seenTypes.has(q.question_type)) continue;
    seenTypes.add(q.question_type);
    selected.push(q);
  }
  for (const q of allQuestions) {
    if (selected.length >= 6) break;
    if (q && q.id && !selected.some((item) => item.id === q.id)) selected.push(q);
  }
  const examQuestions = selected.slice(0, 6);

  const createRes = http.post(
    `${BASE_URL}/api/v1/exams`,
    JSON.stringify({
      title: LOADTEST_TITLE,
      description:
        "Paket ujian khusus load test k6 (Fase 2 CBT). Aman diulang; max_attempts besar.",
      exam_type: "tryout",
      duration_minutes: 180,
      passing_score: 60,
      max_attempts: 100000,
      is_randomized: true,
      strict_anticheat: false,
      max_cheat_warnings: 1000,
      status: "published",
      questions: examQuestions.map((q, idx) => ({
        question_id: q.id,
        points: 10,
        order_index: idx + 1,
      })),
    }),
    requestParams(managerToken, "SETUP POST /exams"),
  );
  const createBody = safeJson(createRes);
  const exam =
    createBody && createBody.data ? createBody.data : null;
  if ((createRes.status !== 201 && createRes.status !== 200) || !exam || !exam.id) {
    throw new Error(
      `Setup gagal membuat paket ujian load test (${createRes.status}): ` +
        `${String(createRes.body).slice(0, 300)}`,
    );
  }

  return { examId: exam.id, examTitle: exam.title || LOADTEST_TITLE };
}

// ============================================================================
// Per-VU state (init context is per-VU; persists across iterations)
// ============================================================================
let vuAuth = null;

function ensureAuth() {
  if (vuAuth) return vuAuth;

  const unique = `${__VU}-${__ITER}-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  const email = `k6.vu${__VU}.${unique}@loadtest.genmatika.id`;
  const res = http.post(
    `${BASE_URL}/api/v1/auth/register`,
    JSON.stringify({
      full_name: `K6 Peserta VU ${__VU}`,
      email,
      password: STUDENT_PASSWORD,
      role: "student",
      accept_privacy_policy: true,
    }),
    requestParams(null, "POST /auth/register"),
  );
  const body = safeJson(res);
  const token = body && body.data ? body.data.access_token : null;
  if (res.status !== 201 || !token) {
    console.warn(
      `VU ${__VU}: registrasi gagal status=${res.status} body=${String(res.body).slice(0, 200)}`,
    );
    return null;
  }
  vuAuth = { token, email };
  return vuAuth;
}

function buildAnswerPayload(question) {
  const options = Array.isArray(question.options) ? question.options : [];
  switch (question.question_type) {
    case "multiple_choice":
    case "true_false": {
      const option = options[0];
      if (!option) return {};
      return {
        selected_option_id: option.id,
        selected_option_label: option.option_label,
        selected_option_text: option.option_text,
      };
    }
    case "complex_multiple_choice": {
      const picked = options.slice(0, Math.min(2, options.length));
      return {
        selected_option_ids: picked.map((o) => o.id),
        selected_option_labels: picked.map((o) => o.option_label),
        selected_option_texts: picked.map((o) => o.option_text),
      };
    }
    case "short_answer":
      return { text: "LLM" };
    case "essay":
      return {
        text: "Jawaban esai simulasi load test k6 untuk menguji autosave dan pengumpulan CBT.",
      };
    case "matching": {
      const lefts = options.filter((o) =>
        String(o.option_label || "").trim().toLowerCase().startsWith("l"),
      );
      const rights = options.filter((o) =>
        String(o.option_label || "").trim().toLowerCase().startsWith("r"),
      );
      const matches = [];
      const count = Math.min(lefts.length, rights.length);
      for (let i = 0; i < count; i += 1) {
        const left = lefts[i];
        const right = rights[i];
        matches.push({
          left_option_id: left.id,
          right_option_id: right.id,
          left_label: left.option_label,
          left_text: left.option_text,
          right_label: right.option_label,
          right_text: right.option_text,
        });
      }
      return { matches };
    }
    default:
      return { text: "loadtest" };
  }
}

// ============================================================================
// VU flow: start -> autosave -> WebSocket -> submit
// ============================================================================
export default function cbtSession(data) {
  const examId = data.examId;
  const auth = ensureAuth();
  if (!auth) {
    sessionCompleted.add(false);
    return;
  }
  const token = auth.token;

  // 1. Start / resume sesi CBT
  const startBegin = Date.now();
  const startRes = http.post(
    `${BASE_URL}/api/v1/exams/${examId}/start`,
    null,
    requestParams(token, "POST /exams/:id/start"),
  );
  examStartMs.add(Date.now() - startBegin);
  if (startRes.status === 401) {
    vuAuth = null;
    sessionCompleted.add(false);
    return;
  }
  const startBody = safeJson(startRes);
  const session = startBody && startBody.data ? startBody.data : null;
  const sessionId = session ? session.session_id : null;
  const questions = session && Array.isArray(session.questions) ? session.questions : [];
  const started = check(
    startRes.status === 200 && Boolean(sessionId) && questions.length > 0,
    "exam session started with questions",
  );
  if (!started) {
    console.warn(
      `VU ${__VU}: start gagal status=${startRes.status} body=${String(startRes.body).slice(0, 200)}`,
    );
    sessionCompleted.add(false);
    return;
  }

  let ok = true;

  // 2. Autosave jawaban (offline buffer sync)
  const toSave =
    MAX_ANSWERS > 0 ? questions.slice(0, MAX_ANSWERS) : questions;
  for (const question of toSave) {
    const payload = buildAnswerPayload(question);
    const saveBegin = Date.now();
    const saveRes = http.put(
      `${BASE_URL}/api/v1/exam-sessions/${sessionId}/answers`,
      JSON.stringify({ question_id: question.id, answer_payload: payload }),
      requestParams(token, "PUT /exam-sessions/:id/answers"),
    );
    answerSaveMs.add(Date.now() - saveBegin);
    answerSaves.add(1);
    if (saveRes.status !== 200) {
      ok = false;
      console.warn(
        `VU ${__VU}: save answer gagal status=${saveRes.status} body=${String(saveRes.body).slice(0, 160)}`,
      );
      break;
    }
  }

  // 3. WebSocket CBT: timer server-side + ping/pong + single connection
  let wsConnected = false;
  let timerTicks = 0;
  let pongs = 0;
  let replaced = false;
  let wsStatus = 0;
  const holdMs = HOLD_SECONDS * 1000;
  const wsUrl = `${WS_BASE}/ws/exam/${sessionId}?token=${encodeURIComponent(token)}`;
  const wsBegin = Date.now();
  try {
    const wsRes = ws.connect(
      wsUrl,
      { tags: { name: "WS /ws/exam/:session_id" } },
      function (socket) {
        socket.on("open", () => {
          wsOpenMs.add(Date.now() - wsBegin);
        });
        socket.on("message", (raw) => {
          const msg = parseJson(raw);
          if (!msg) return;
          if (msg.type === "connected") {
            if (!wsConnected) {
              wsConnected = true;
              wsReadyMs.add(Date.now() - wsBegin);
            }
          } else if (msg.type === "timer_tick") {
            timerTicks += 1;
            wsTimerTicks.add(1);
          } else if (msg.type === "pong") {
            pongs += 1;
          } else if (msg.type === "session_replaced") {
            replaced = true;
          }
        });
        socket.on("error", () => {
          wsConnectErrors.add(1);
        });
        socket.setInterval(() => {
          try {
            socket.send(JSON.stringify({ type: "ping" }));
          } catch (_err) {
            // Socket may already be closing.
          }
        }, PING_INTERVAL_MS);
        socket.setTimeout(() => {
          try {
            socket.close();
          } catch (_err) {
            // Ignore close errors.
          }
        }, holdMs);
      },
    );
    wsStatus = wsRes && wsRes.status ? wsRes.status : 0;
  } catch (_err) {
    wsConnectErrors.add(1);
    wsStatus = 0;
  }

  wsConnectedRate.add(wsConnected);
  check(wsStatus === 101, "ws upgrade 101");
  check(wsConnected, "ws receives connected frame");
  check(timerTicks >= 1, "ws receives server timer_tick");
  check(!replaced, "ws single active connection preserved");
  if (holdMs > PING_INTERVAL_MS + 1000) {
    check(pongs >= 1, "ws ping/pong responsive");
  }

  // 4. Submit & verifikasi hasil
  const submitBegin = Date.now();
  const submitRes = http.post(
    `${BASE_URL}/api/v1/exam-sessions/${sessionId}/submit`,
    null,
    requestParams(token, "POST /exam-sessions/:id/submit"),
  );
  submitMs.add(Date.now() - submitBegin);
  const submitBody = safeJson(submitRes);
  const result = submitBody && submitBody.data ? submitBody.data : null;
  const submitted = check(
    submitRes.status === 200 &&
      Boolean(result) &&
      ["submitted", "auto_submitted", "graded"].indexOf(result.status) !== -1,
    "exam session submitted & graded",
  );
  if (!submitted) {
    console.warn(
      `VU ${__VU}: submit gagal status=${submitRes.status} body=${String(submitRes.body).slice(0, 200)}`,
    );
  }

  sessionCompleted.add(ok && wsConnected && !replaced && submitted);
  sleep(THINK_SECONDS);
}
