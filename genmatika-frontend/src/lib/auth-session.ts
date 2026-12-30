import type { ApiResponse, AuthPayload } from "@/lib/types";
import { notify } from "@/lib/notify";
import type { AppDispatch } from "@/store";
import { setCredentials } from "@/store/slices/authSlice";

export const ACCESS_TOKEN_STORAGE_KEY = "genmatika_access_token";

let lastActivityMs = Date.now();
let lastExpiredToastMs = 0;
let inflightRefresh: Promise<RefreshSessionResult> | null = null;

export type RefreshSessionResult =
  | { ok: true; payload: AuthPayload }
  | { ok: false; unauthorized: boolean };

export function touchUserActivity(): void {
  lastActivityMs = Date.now();
}

export function getLastActivityMs(): number {
  return lastActivityMs;
}

export function decodeJwtExpMs(token?: string | null): number | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    const payload = JSON.parse(json) as { exp?: unknown };
    return typeof payload.exp === "number" && Number.isFinite(payload.exp)
      ? payload.exp * 1000
      : null;
  } catch {
    return null;
  }
}

export function isTokenExpiringSoon(token?: string | null, bufferMs = 120_000): boolean {
  if (!token) return false;
  const expMs = decodeJwtExpMs(token);
  if (expMs === null) return false;
  return Date.now() + bufferMs >= expMs;
}

export function notifySessionExpiredOnce(): void {
  const now = Date.now();
  if (now - lastExpiredToastMs < 5000) return;
  lastExpiredToastMs = now;
  notify.warning("Sesi Anda telah berakhir. Silakan masuk kembali.");
}

async function performRefresh(dispatch: AppDispatch): Promise<RefreshSessionResult> {
  try {
    const response = await fetch("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    });

    if (response.status === 401 || response.status === 403) {
      return { ok: false, unauthorized: true };
    }

    if (!response.ok) {
      return { ok: false, unauthorized: false };
    }

    const body = (await response.json().catch(() => null)) as ApiResponse<AuthPayload> | null;
    const payload = body?.data;
    if (!payload?.access_token || !payload?.user) {
      return { ok: false, unauthorized: false };
    }

    if (typeof window !== "undefined") {
      localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, payload.access_token);
    }

    dispatch(
      setCredentials({
        user: payload.user,
        accessToken: payload.access_token,
      }),
    );
    touchUserActivity();
    return { ok: true, payload };
  } catch {
    // Gangguan jaringan sementara tidak boleh langsung mengeluarkan sesi pengguna
    return { ok: false, unauthorized: false };
  }
}

/**
 * Single-flight refresh token helper: seluruh permintaan 401 atau keep-alive
 * yang terjadi bersamaan akan berbagi satu panggilan POST /api/v1/auth/refresh.
 * Menggunakan fetch langsung agar tidak memicu overlay loading submit global.
 */
export function refreshAuthSession(dispatch: AppDispatch): Promise<RefreshSessionResult> {
  if (!inflightRefresh) {
    inflightRefresh = performRefresh(dispatch).finally(() => {
      inflightRefresh = null;
    });
  }
  return inflightRefresh;
}
