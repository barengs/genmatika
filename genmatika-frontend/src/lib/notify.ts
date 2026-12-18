import { toast, type ToastOptions } from "react-toastify";
import { getApiErrorMessage, sanitizeErrorText } from "@/lib/api-error";

function makeToastId(kind: string, message: string): string {
  return `${kind}:${message.slice(0, 80)}`;
}

export const notify = {
  success(message: string, options?: ToastOptions) {
    const text = message.trim() || "Tindakan berhasil dilakukan.";
    return toast.success(text, {
      toastId: makeToastId("success", text),
      ...options,
    });
  },

  error(
    errorOrMessage: unknown,
    fallback = "Terjadi kendala saat memproses permintaan. Silakan coba lagi.",
    options?: ToastOptions,
  ) {
    const text =
      typeof errorOrMessage === "string"
        ? sanitizeErrorText(errorOrMessage, fallback)
        : getApiErrorMessage(errorOrMessage, fallback);
    return toast.error(text, {
      toastId: makeToastId("error", text),
      ...options,
    });
  },

  warning(message: string, options?: ToastOptions) {
    const text = message.trim() || "Mohon periksa kembali data Anda.";
    return toast.warning(text, {
      toastId: makeToastId("warning", text),
      ...options,
    });
  },

  info(message: string, options?: ToastOptions) {
    const text = message.trim() || "Informasi terbaru tersedia.";
    return toast.info(text, {
      toastId: makeToastId("info", text),
      ...options,
    });
  },
};
