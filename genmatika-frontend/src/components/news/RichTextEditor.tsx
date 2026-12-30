"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import ImageExtension from "@tiptap/extension-image";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { stripHtmlText } from "@/lib/html-content";
import { convertImageToWebpFile } from "@/lib/image-webp";
import { useUploadNewsThumbnailMutation } from "@/store/api/baseApi";
import { notify } from "@/lib/notify";

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeightClass?: string;
  footerLabel?: string;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Mulai menulis isi artikel berita di sini...",
  minHeightClass = "min-h-[360px]",
  footerLabel = "Editor Kata GENMATIKA · Mendukung unggah, tempel (Ctrl+V), dan seret-lepas gambar WebP",
}: RichTextEditorProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [imageOpen, setImageOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const inlineImageInputRef = useRef<HTMLInputElement | null>(null);
  const uploadHandlerRef = useRef<(file: File, altText?: string) => Promise<void>>(async () => {});
  const [uploadImage, { isLoading: uploadingInline }] = useUploadNewsThumbnailMutation();

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
        },
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder,
      }),
      ImageExtension.configure({
        inline: false,
        allowBase64: false,
      }),
    ],
    content: value,
    editorProps: {
      attributes: {
        class: `genmatika-prose ${minHeightClass} px-4 py-4 focus:outline-none text-[var(--text-primary)]`,
      },
      handlePaste: (_view, event) => {
        const items = Array.from(event.clipboardData?.items ?? []);
        const imageItem = items.find((item) => item.type.startsWith("image/"));
        if (!imageItem) return false;
        const file = imageItem.getAsFile();
        if (!file) return false;
        event.preventDefault();
        void uploadHandlerRef.current(file, file.name || "gambar-tempel");
        return true;
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []);
        const imageFile = files.find((f) => f.type.startsWith("image/"));
        if (!imageFile) return false;
        event.preventDefault();
        void uploadHandlerRef.current(imageFile, imageFile.name);
        return true;
      },
    },
    onUpdate: ({ editor: instance }) => {
      onChange(instance.getHTML());
    },
  });

  // Sinkronkan konten bila dimuat asynchronous pada mode edit atau di-reset ke kosong
  useEffect(() => {
    if (!editor) return;
    const normalized = value || "";
    if (normalized === "" && editor.isEmpty) return;
    if (normalized !== editor.getHTML()) {
      editor.commands.setContent(normalized, { emitUpdate: false });
    }
  }, [editor, value]);

  const applyLink = () => {
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const safeUrl = /^https?:\/\//i.test(trimmed) || trimmed.startsWith("/") ? trimmed : `https://${trimmed}`;
    editor.chain().focus().extendMarkRange("link").setLink({ href: safeUrl }).run();
    setLinkUrl("");
    setLinkOpen(false);
  };

  const handleInsertInlineImage = async (file: File, altText?: string) => {
    if (!editor) return;
    if (!file.type.startsWith("image/")) {
      notify.warning("Pilih berkas gambar yang valid (JPG, PNG, GIF, atau WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify.warning("Ukuran gambar maksimal 5 MB.");
      return;
    }
    try {
      const webpFile = await convertImageToWebpFile(file);
      const fd = new FormData();
      fd.append("file", webpFile);
      const res = await uploadImage(fd).unwrap();
      if (res.data?.url) {
        editor
          .chain()
          .focus()
          .setImage({ src: res.data.url, alt: altText?.trim() || file.name })
          .run();
        notify.success("Gambar WebP disisipkan ke dalam konten.");
        setImageOpen(false);
        setImageUrl("");
        setImageAlt("");
      }
    } catch (err) {
      notify.error(err, "Gagal mengunggah gambar konten.");
    }
  };

  uploadHandlerRef.current = handleInsertInlineImage;

  const applyImageUrl = () => {
    if (!editor) return;
    const trimmed = imageUrl.trim();
    if (!trimmed) {
      notify.warning("Masukkan URL gambar terlebih dahulu.");
      return;
    }
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith("/api/")) {
      notify.warning("URL gambar harus diawali https://, http://, atau /api/.");
      return;
    }
    editor
      .chain()
      .focus()
      .setImage({ src: trimmed, alt: imageAlt.trim() || "Gambar konten" })
      .run();
    notify.success("Gambar berhasil disisipkan dari URL.");
    setImageOpen(false);
    setImageUrl("");
    setImageAlt("");
  };

  const plainText = stripHtmlText(value);
  const wordCount = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;

  const btnClass = (active: boolean) =>
    `inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm text-xs transition-colors disabled:opacity-40 ${
      active
        ? "bg-[#0B2857] text-white"
        : "text-[var(--text-secondary)] hover:bg-slate-200/70 hover:text-[var(--text-primary)] dark:hover:bg-slate-800"
    }`;

  return (
    <div className="overflow-hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-card)]">
      {/* Word-Style Toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 border-b border-[var(--border-subtle)] bg-slate-50 px-2 py-1.5 dark:bg-slate-900/60">
        <button
          type="button"
          onClick={() => editor?.chain().focus().undo().run()}
          disabled={!editor?.can().undo()}
          className={btnClass(false)}
          title="Urungkan (Undo)"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().redo().run()}
          disabled={!editor?.can().redo()}
          className={btnClass(false)}
          title="Ulangi (Redo)"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
          className={btnClass(Boolean(editor?.isActive("heading", { level: 1 })))}
          title="Judul 1 (H1)"
        >
          <Heading1 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          className={btnClass(Boolean(editor?.isActive("heading", { level: 2 })))}
          title="Judul 2 (H2)"
        >
          <Heading2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
          className={btnClass(Boolean(editor?.isActive("heading", { level: 3 })))}
          title="Judul 3 (H3)"
        >
          <Heading3 className="h-4 w-4" />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleBold().run()}
          className={btnClass(Boolean(editor?.isActive("bold")))}
          title="Tebal (Bold)"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          className={btnClass(Boolean(editor?.isActive("italic")))}
          title="Miring (Italic)"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
          className={btnClass(Boolean(editor?.isActive("underline")))}
          title="Garis Bawah (Underline)"
        >
          <UnderlineIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleStrike().run()}
          className={btnClass(Boolean(editor?.isActive("strike")))}
          title="Coret (Strikethrough)"
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleCode().run()}
          className={btnClass(Boolean(editor?.isActive("code")))}
          title="Kode Sebaris"
        >
          <Code className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => editor?.chain().focus().setTextAlign("left").run()}
          className={btnClass(Boolean(editor?.isActive({ textAlign: "left" })))}
          title="Rata Kiri"
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().setTextAlign("center").run()}
          className={btnClass(Boolean(editor?.isActive({ textAlign: "center" })))}
          title="Rata Tengah"
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().setTextAlign("right").run()}
          className={btnClass(Boolean(editor?.isActive({ textAlign: "right" })))}
          title="Rata Kanan"
        >
          <AlignRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().setTextAlign("justify").run()}
          className={btnClass(Boolean(editor?.isActive({ textAlign: "justify" })))}
          title="Rata Kanan-Kiri"
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          className={btnClass(Boolean(editor?.isActive("bulletList")))}
          title="Daftar Poin"
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          className={btnClass(Boolean(editor?.isActive("orderedList")))}
          title="Daftar Bernomor"
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          className={btnClass(Boolean(editor?.isActive("blockquote")))}
          title="Kutipan"
        >
          <Quote className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
          className={btnClass(Boolean(editor?.isActive("codeBlock")))}
          title="Blok Kode"
        >
          <Code2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().setHorizontalRule().run()}
          className={btnClass(false)}
          title="Garis Pemisah"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => {
            const current = editor?.getAttributes("link")?.href ?? "";
            setLinkUrl(current);
            setImageOpen(false);
            setLinkOpen((v) => !v);
          }}
          className={btnClass(Boolean(editor?.isActive("link")) || linkOpen)}
          title="Sisipkan Tautan"
        >
          <Link2 className="h-3.5 w-3.5" />
        </button>
        {editor?.isActive("link") && (
          <button
            type="button"
            onClick={() => editor.chain().focus().unsetLink().run()}
            className={btnClass(false)}
            title="Hapus Tautan"
          >
            <Unlink className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          disabled={uploadingInline}
          onClick={() => {
            setLinkOpen(false);
            setImageOpen((v) => !v);
          }}
          className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-sm px-2 text-xs font-medium transition-colors disabled:opacity-40 ${
            imageOpen
              ? "bg-[#0B2857] text-white"
              : "text-[var(--text-secondary)] hover:bg-slate-200/70 hover:text-[var(--text-primary)] dark:hover:bg-slate-800"
          }`}
          title="Sisipkan Gambar (Unggah WebP atau URL)"
        >
          {uploadingInline ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ImagePlus className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">Gambar</span>
        </button>
        <input
          ref={inlineImageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleInsertInlineImage(file, imageAlt);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
          className={btnClass(false)}
          title="Bersihkan Format"
        >
          <RemoveFormatting className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Inline Link Input Bar */}
      {linkOpen && (
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-slate-50/70 px-3 py-2 dark:bg-slate-900/40">
          <Input
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
            }}
            placeholder="https://contoh.id/halaman"
            className="h-8 flex-1 text-xs"
          />
          <Button type="button" size="sm" variant="default" onClick={applyLink}>
            Terapkan
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setLinkOpen(false)}>
            Batal
          </Button>
        </div>
      )}

      {/* Inline Image Upload & URL Bar */}
      {imageOpen && (
        <div className="space-y-2 border-b border-[var(--border-subtle)] bg-slate-50/70 px-3 py-2.5 dark:bg-slate-900/40">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="electric"
              disabled={uploadingInline}
              onClick={() => inlineImageInputRef.current?.click()}
            >
              {uploadingInline ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              Unggah Gambar (WebP)
            </Button>
            <span className="text-[11px] text-[var(--text-muted)]">
              atau tempel (Ctrl+V) / seret file gambar langsung ke area editor
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyImageUrl();
                }
              }}
              placeholder="Atau masukkan URL gambar (https://... / /api/...)"
              className="h-8 min-w-[200px] flex-1 text-xs"
            />
            <Input
              value={imageAlt}
              onChange={(e) => setImageAlt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyImageUrl();
                }
              }}
              placeholder="Teks alt / keterangan (opsional)"
              className="h-8 w-48 text-xs"
            />
            <Button type="button" size="sm" variant="default" onClick={applyImageUrl}>
              Sisipkan
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setImageOpen(false)}>
              Tutup
            </Button>
          </div>
        </div>
      )}

      {uploadingInline && (
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-sky-50/70 px-3 py-1.5 text-xs font-medium text-[#1688D4] dark:bg-sky-950/30">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Mengunggah &amp; mengonversi gambar ke WebP...</span>
        </div>
      )}

      {/* Editable Document Area */}
      <EditorContent editor={editor} />

      {/* Word & Character Counter Footer */}
      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-slate-50 px-3 py-1.5 text-[11px] text-[var(--text-muted)] dark:bg-slate-900/60">
        <span>{footerLabel}</span>
        <span>
          {wordCount} kata · {plainText.length} karakter
        </span>
      </div>
    </div>
  );
}
