const TECHNICAL_PATTERNS: RegExp[] = [
  /\b(typeerror|syntaxerror|referenceerror|rangeerror|aborterror)\b/i,
  /\b(failed to fetch|networkerror|load failed|fetch_error|parsing_error|timeout_error)\b/i,
  /\b(econnrefused|enotfound|etimedout|econnreset|err_[a-z0-9_]+)\b/i,
  /\b(sql|sqlx|sea_orm|postgres|pg_|relation\s+"|column\s+"|duplicate key|violates\s+[a-z_]+\s+constraint|null value in column|invalid input syntax)\b/i,
  /\b(serde|unwrap\(\)|panicked|traceback|stack trace|unexpected token|json\.parse|is not valid json|cannot read propert)/i,
  /\b(http\s*\d{3}|status\s*(code\s*)?\d{3}|\b[45]\d{2}\b)\b/i,
  /\b(internal server error|bad gateway|service unavailable|gateway timeout|unprocessable entity)\b/i,
  /\b(uuid|jwt|bearer|token\s*signature|invalid\s*utf-?8)\b/i,
  /[{}\[\]]{2,}|=>|\bat\s+[A-Za-z0-9_.$]+\s*\(/,
];

function mapStatusToFriendlyMessage(status: unknown): string | null {
  if (typeof status === "string") {
    switch (status) {
      case "FETCH_ERROR":
        return "Tidak dapat terhubung ke server. Periksa koneksi internet Anda dan coba lagi.";
      case "TIMEOUT_ERROR":
        return "Permintaan memerlukan waktu terlalu lama. Silakan coba kembali.";
      case "PARSING_ERROR":
        return "Respon layanan tidak dapat diproses saat ini. Silakan coba beberapa saat lagi.";
      default:
        return null;
    }
  }
  if (typeof status === "number") {
    switch (status) {
      case 400:
        return "Data yang dikirim belum sesuai. Mohon periksa kembali isian Anda.";
      case 401:
        return "Sesi Anda telah berakhir atau akses belum terverifikasi. Silakan masuk kembali.";
      case 403:
        return "Anda tidak memiliki izin untuk melakukan tindakan ini.";
      case 404:
        return "Data yang Anda cari tidak ditemukan.";
      case 409:
        return "Data yang sama sudah tercatat atau sedang diperbarui. Silakan muat ulang halaman.";
      case 413:
        return "Ukuran berkas atau data terlalu besar untuk diproses.";
      case 422:
        return "Format data belum valid. Mohon periksa kembali isian formulir Anda.";
      case 429:
        return "Permintaan terlalu sering atau batas penggunaan telah tercapai. Silakan coba lagi nanti.";
      case 500:
      case 502:
      case 503:
      case 504:
        return "Layanan sedang mengalami kendala sementara. Silakan coba beberapa saat lagi.";
      default:
        return null;
    }
  }
  return null;
}

function mapKnownTechnicalMessage(raw: string): string | null {
  const lower = raw.toLowerCase();
  if (lower.includes("failed to fetch") || lower.includes("network") || lower.includes("econnrefused")) {
    return "Tidak dapat terhubung ke server. Periksa koneksi internet Anda dan coba lagi.";
  }
  if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("aborted")) {
    return "Permintaan memerlukan waktu terlalu lama. Silakan coba kembali.";
  }
  if (lower.includes("unauthorized") || lower.includes("token expired") || lower.includes("invalid token")) {
    return "Sesi Anda telah berakhir. Silakan masuk kembali.";
  }
  if (lower.includes("forbidden") || lower.includes("access denied")) {
    return "Anda tidak memiliki izin untuk mengakses fitur ini.";
  }
  if (lower.includes("not found")) {
    return "Data yang dicari tidak ditemukan.";
  }
  if (lower.includes("quota") || lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Batas penggunaan telah tercapai. Silakan coba kembali nanti.";
  }
  if (lower.includes("duplicate") || lower.includes("already exists")) {
    return "Data tersebut sudah terdaftar sebelumnya.";
  }
  return null;
}

export function sanitizeErrorText(
  raw: string,
  fallback = "Terjadi kendala saat memproses permintaan. Silakan coba lagi.",
): string {
  const cleaned = raw
    .replace(/\[[A-Z0-9_:-]{3,}\]\s*/g, "")
    .replace(/\b(?:HTTP|Status|Error|Kode)\s*[:#-]?\s*\d{3}\b[:\s-]*/gi, "")
    .trim();

  if (!cleaned) return fallback;

  const known = mapKnownTechnicalMessage(cleaned);
  if (known) return known;

  if (TECHNICAL_PATTERNS.some((pattern) => pattern.test(cleaned))) {
    return fallback;
  }

  // Hindari pesan yang terlalu panjang seperti dump payload
  if (cleaned.length > 220) {
    return fallback;
  }

  return cleaned;
}

export function getApiErrorMessage(
  error: unknown,
  fallback = "Terjadi kendala saat memproses permintaan. Silakan coba lagi.",
): string {
  if (typeof error === "string" && error.trim()) {
    return sanitizeErrorText(error, fallback);
  }

  if (error instanceof Error) {
    return sanitizeErrorText(error.message, fallback);
  }

  if (error && typeof error === "object") {
    const maybe = error as {
      data?: { message?: unknown; error?: unknown; error_code?: unknown } | string;
      error?: unknown;
      message?: unknown;
      status?: unknown;
      originalStatus?: unknown;
    };

    const statusFallback =
      mapStatusToFriendlyMessage(maybe.status) ??
      mapStatusToFriendlyMessage(maybe.originalStatus) ??
      fallback;

    // Untuk error server 5xx, selalu tampilkan pesan ramah agar detail internal tidak bocor
    if (typeof maybe.status === "number" && maybe.status >= 500) {
      return statusFallback;
    }
    if (typeof maybe.originalStatus === "number" && maybe.originalStatus >= 500) {
      return statusFallback;
    }

    if (maybe.data && typeof maybe.data === "object") {
      if (typeof maybe.data.message === "string" && maybe.data.message.trim()) {
        return sanitizeErrorText(maybe.data.message, statusFallback);
      }
      if (typeof maybe.data.error === "string" && maybe.data.error.trim()) {
        return sanitizeErrorText(maybe.data.error, statusFallback);
      }
    }

    if (typeof maybe.data === "string" && maybe.data.trim()) {
      return sanitizeErrorText(maybe.data, statusFallback);
    }

    if (typeof maybe.error === "string" && maybe.error.trim()) {
      return sanitizeErrorText(maybe.error, statusFallback);
    }

    if (typeof maybe.message === "string" && maybe.message.trim()) {
      return sanitizeErrorText(maybe.message, statusFallback);
    }

    return statusFallback;
  }

  return fallback;
}
