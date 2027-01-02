"use client";

import { useEffect, useRef, useState } from "react";
import { Provider } from "react-redux";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { makeStore, type AppStore, useAppDispatch, useAppSelector } from "@/store";
import { useGetMeQuery } from "@/store/api/baseApi";
import {
  clearCredentials,
  markHydrated,
  setAccessToken,
  setCredentials,
} from "@/store/slices/authSlice";
import { setTheme } from "@/store/slices/uiSlice";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  getLastActivityMs,
  isTokenExpiringSoon,
  notifySessionExpiredOnce,
  refreshAuthSession,
  touchUserActivity,
} from "@/lib/auth-session";
import { GlobalActivityPlaceholder } from "@/components/layout/GlobalActivityPlaceholder";

const ACTIVITY_THROTTLE_MS = 5_000;
const ACTIVE_WINDOW_MS = 30 * 60 * 1000;
const KEEP_ALIVE_INTERVAL_MS = 30_000;
const REFRESH_BUFFER_MS = 120_000;
const BOOTSTRAP_REFRESH_BUFFER_MS = 30_000;

function readStoredAccessToken(): string | null {
  try {
    return localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function removeStoredAccessToken(): void {
  try {
    localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    // Abaikan bila localStorage tidak tersedia
  }
}

function isUnauthorizedError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const status = (error as { status?: unknown }).status;
  return status === 401 || status === 403;
}

function StoreBootstrap({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((s) => s.ui.theme);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const hydrated = useAppSelector((s) => s.auth.hydrated);
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const [shouldFetchMe, setShouldFetchMe] = useState(false);

  const { data, error, isSuccess, isError, isFetching } = useGetMeQuery(undefined, {
    skip: isAuthenticated || hydrated || !shouldFetchMe,
  });

  useEffect(() => {
    const savedTheme = localStorage.getItem("genmatika_theme");
    if (savedTheme === "dark" || savedTheme === "light") {
      dispatch(setTheme(savedTheme));
    }
  }, [dispatch]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("genmatika_theme", theme);
  }, [theme]);

  // Client-side session hydration without firing 401 probes for anonymous visitors
  useEffect(() => {
    if (isAuthenticated || hydrated) return;
    let cancelled = false;

    const storedToken = readStoredAccessToken();
    if (!storedToken) {
      dispatch(markHydrated());
      return;
    }

    if (isTokenExpiringSoon(storedToken, BOOTSTRAP_REFRESH_BUFFER_MS)) {
      void (async () => {
        const res = await refreshAuthSession(dispatch);
        if (cancelled) return;
        if (res.ok) {
          return;
        }
        if (res.unauthorized) {
          removeStoredAccessToken();
          dispatch(clearCredentials());
        } else {
          // Gangguan jaringan/5xx sementara: jangan hapus token dan jangan memicu /auth/me 401
          dispatch(markHydrated());
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    setShouldFetchMe(true);
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, hydrated, dispatch]);

  useEffect(() => {
    if (isAuthenticated || hydrated || !shouldFetchMe || isFetching) return;
    if (isSuccess && data?.data) {
      const token = readStoredAccessToken();
      dispatch(setCredentials({ user: data.data, accessToken: token }));
      touchUserActivity();
      setShouldFetchMe(false);
    } else if (isError) {
      setShouldFetchMe(false);
      if (isUnauthorizedError(error)) {
        removeStoredAccessToken();
        dispatch(clearCredentials());
      } else {
        dispatch(markHydrated());
      }
    }
  }, [
    isAuthenticated,
    hydrated,
    shouldFetchMe,
    isFetching,
    isSuccess,
    isError,
    data,
    error,
    dispatch,
  ]);

  // Passive user activity tracking while authenticated
  useEffect(() => {
    if (!isAuthenticated) return;
    touchUserActivity();
    let lastTouch = Date.now();
    const onActivity = () => {
      const now = Date.now();
      if (now - lastTouch >= ACTIVITY_THROTTLE_MS) {
        lastTouch = now;
        touchUserActivity();
      }
    };
    const events: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "scroll", "touchstart"];
    events.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));
    return () => {
      events.forEach((evt) => window.removeEventListener(evt, onActivity));
    };
  }, [isAuthenticated]);

  // Proactive sliding refresh before access token expires during active sessions
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    const maybeProactiveRefresh = async (forceIfExpiring = false) => {
      if (cancelled) return;
      const activeToken =
        accessToken || localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
      const recentlyActive = Date.now() - getLastActivityMs() < ACTIVE_WINDOW_MS;
      const shouldRefresh =
        (!activeToken && recentlyActive) ||
        (isTokenExpiringSoon(activeToken, REFRESH_BUFFER_MS) &&
          (recentlyActive || forceIfExpiring));

      if (!shouldRefresh) return;
      const res = await refreshAuthSession(dispatch);
      if (!cancelled && !res.ok && res.unauthorized) {
        localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
        dispatch(clearCredentials());
        notifySessionExpiredOnce();
      }
    };

    void maybeProactiveRefresh(false);
    const interval = window.setInterval(() => {
      void maybeProactiveRefresh(false);
    }, KEEP_ALIVE_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        touchUserActivity();
        void maybeProactiveRefresh(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isAuthenticated, accessToken, dispatch]);

  // Multi-tab token & logout synchronization
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== ACCESS_TOKEN_STORAGE_KEY) return;
      if (e.newValue === null) {
        setShouldFetchMe(false);
        if (isAuthenticated) {
          dispatch(clearCredentials());
        }
      } else if (e.newValue && isAuthenticated) {
        dispatch(setAccessToken(e.newValue));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [isAuthenticated, dispatch]);

  return (
    <>
      <GlobalActivityPlaceholder />
      {children}
      <ToastContainer
        position="top-right"
        autoClose={4000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        pauseOnFocusLoss
        draggable
        pauseOnHover
        limit={4}
        theme={theme === "dark" ? "dark" : "light"}
      />
    </>
  );
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const storeRef = useRef<AppStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = makeStore();
  }

  return (
    <Provider store={storeRef.current}>
      <StoreBootstrap>{children}</StoreBootstrap>
    </Provider>
  );
}
