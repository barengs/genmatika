interface WebkitDocument extends Document {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitDocumentElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export function isFullscreenSupported(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as WebkitDocument;
  const el = document.documentElement as WebkitDocumentElement;
  return Boolean(
    doc.fullscreenEnabled ||
      doc.webkitFullscreenEnabled ||
      el?.requestFullscreen ||
      el?.webkitRequestFullscreen,
  );
}

export function getFullscreenElement(): Element | null {
  if (typeof document === "undefined") return null;
  const doc = document as WebkitDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export async function requestDocumentFullscreen(): Promise<boolean> {
  if (typeof document === "undefined") return false;
  if (getFullscreenElement()) return true;
  const el = document.documentElement as WebkitDocumentElement;
  try {
    if (typeof el.requestFullscreen === "function") {
      await el.requestFullscreen();
      return Boolean(getFullscreenElement());
    }
    if (typeof el.webkitRequestFullscreen === "function") {
      await el.webkitRequestFullscreen();
      return Boolean(getFullscreenElement());
    }
    return false;
  } catch {
    return false;
  }
}

export async function exitDocumentFullscreen(): Promise<void> {
  if (typeof document === "undefined") return;
  if (!getFullscreenElement()) return;
  const doc = document as WebkitDocument;
  try {
    if (typeof doc.exitFullscreen === "function") {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === "function") {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit errors (e.g. already exited by browser)
  }
}
