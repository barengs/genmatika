import type { UserProfile } from "@/lib/types";

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  multiple_choice: "Pilihan Ganda",
  complex_multiple_choice: "PG Kompleks",
  true_false: "Benar / Salah",
  short_answer: "Isian Singkat",
  matching: "Menjodohkan",
  essay: "Esai",
};

export const QUESTION_TYPE_SHORT_LABELS: Record<string, string> = {
  multiple_choice: "PG",
  complex_multiple_choice: "PGK",
  true_false: "B/S",
  short_answer: "Isian",
  matching: "Jodoh",
  essay: "Esai",
};

export const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "Mudah",
  medium: "Sedang",
  hard: "Sulit",
};

export const EXAM_TYPE_LABELS: Record<string, string> = {
  tryout: "Tryout",
  midterm: "PTS / Tengah Semester",
  final: "PAS / Akhir Semester",
  certification: "Sertifikasi",
};

export const EXAM_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  published: "Terbit",
  archived: "Arsip",
};

export const SESSION_STATUS_LABELS: Record<string, string> = {
  in_progress: "Sedang Berlangsung",
  submitted: "Menunggu Nilai Esai",
  auto_submitted: "Terkumpul Otomatis",
  graded: "Selesai Dinilai",
  disqualified: "Diskualifikasi",
};

export const CHEAT_EVENT_LABELS: Record<string, string> = {
  tab_switch: "Berpindah Tab / Aplikasi",
  window_blur: "Jendela Ujian Kehilangan Fokus",
  fullscreen_exit: "Keluar Mode Layar Penuh",
  copy_paste_attempt: "Upaya Copy / Paste",
  disconnect: "Koneksi Terputus",
  reconnect: "Koneksi Tersambung Kembali",
};

export function sessionStatusVariant(
  status: string,
): "success" | "warning" | "danger" | "info" | "purple" | "outline" {
  switch (status) {
    case "graded":
      return "success";
    case "auto_submitted":
      return "info";
    case "submitted":
      return "warning";
    case "disqualified":
      return "danger";
    case "in_progress":
      return "purple";
    default:
      return "outline";
  }
}

export function examStatusVariant(
  status: string,
): "success" | "warning" | "danger" | "info" | "purple" | "outline" {
  switch (status) {
    case "published":
      return "success";
    case "draft":
      return "warning";
    case "archived":
      return "outline";
    default:
      return "outline";
  }
}

export function formatDateTimeId(iso?: string | null): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatSecondsClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const parts = [hours, minutes, seconds].map((v) => String(v).padStart(2, "0"));
  return parts.join(":");
}

export function formatScore(score?: number | null): string {
  if (score === null || score === undefined || Number.isNaN(score)) return "-";
  const rounded = Math.round(score * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

export function hasAnyRole(user: UserProfile | null | undefined, roles: string[]): boolean {
  if (!user?.roles) return false;
  return user.roles.some((role) => roles.includes(role));
}

export function canManageQuestionBank(user: UserProfile | null | undefined): boolean {
  return hasAnyRole(user, ["super_admin", "admin", "exam_manager"]);
}

export function canGradeExams(user: UserProfile | null | undefined): boolean {
  return hasAnyRole(user, ["super_admin", "admin", "exam_manager", "mentor"]);
}

export function canManageCertificates(user: UserProfile | null | undefined): boolean {
  return hasAnyRole(user, ["super_admin", "admin", "exam_manager", "course_manager"]);
}

export function isGlobalExamManager(user: UserProfile | null | undefined): boolean {
  return hasAnyRole(user, ["super_admin", "admin", "exam_manager"]);
}

export function sanitizeFilePart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "genmatika";
}
