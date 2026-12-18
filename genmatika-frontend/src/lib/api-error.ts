export function getApiErrorMessage(error: unknown, fallback = "Terjadi kesalahan pada server"): string {
  if (error && typeof error === "object") {
    const maybe = error as {
      data?: { message?: unknown; error_code?: unknown };
      message?: unknown;
      status?: unknown;
    };
    if (maybe.data && typeof maybe.data.message === "string" && maybe.data.message.trim()) {
      return maybe.data.message;
    }
    if (typeof maybe.message === "string" && maybe.message.trim()) {
      return maybe.message;
    }
  }
  return fallback;
}
