function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const HAS_HTML_BLOCK = /<(p|h[1-6]|ul|ol|li|blockquote|pre|div|br|strong|em|u|s|a|img|hr)\b/i;

const HTML_ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
};

function formatInlineMarkdown(escapedText: string): string {
  return escapedText
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
}

function convertMarkdownToHtml(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return "";

      if (trimmed.startsWith("### ")) {
        return `<h3>${formatInlineMarkdown(escapeHtml(trimmed.slice(4).trim()))}</h3>`;
      }
      if (trimmed.startsWith("## ")) {
        return `<h2>${formatInlineMarkdown(escapeHtml(trimmed.slice(3).trim()))}</h2>`;
      }
      if (trimmed.startsWith("# ")) {
        return `<h1>${formatInlineMarkdown(escapeHtml(trimmed.slice(2).trim()))}</h1>`;
      }

      const lines = trimmed.split("\n");
      const isBulletList = lines.every((line) => /^\s*[-*]\s+/.test(line));
      if (isBulletList) {
        const items = lines
          .map((line) => line.replace(/^\s*[-*]\s+/, "").trim())
          .map((item) => `<li>${formatInlineMarkdown(escapeHtml(item))}</li>`)
          .join("");
        return `<ul>${items}</ul>`;
      }

      return `<p>${lines
        .map((line) => formatInlineMarkdown(escapeHtml(line)))
        .join("<br />")}</p>`;
    })
    .filter(Boolean)
    .join("");
}

/**
 * Mengonversi konten plain-text/Markdown lama menjadi HTML terformat jika belum berupa HTML,
 * dan membersihkan tag/atribut berbahaya sebelum dirender.
 */
export function sanitizeArticleHtml(raw: string): string {
  const input = (raw || "").trim();
  if (!input) return "";

  if (!HAS_HTML_BLOCK.test(input)) {
    return convertMarkdownToHtml(input);
  }

  return input
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button|meta|link)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button|meta|link)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(
      /\s(href|src)\s*=\s*(?:(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2|(?:javascript|vbscript|data:text\/html)[^\s>]*)/gi,
      ' $1="#"',
    );
}

export function stripHtmlText(raw: string): string {
  return (raw || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:nbsp|amp|lt|gt|quot|#39|apos);/gi, (m) => HTML_ENTITIES[m.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}
