import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type PagePlaceholderVariant =
  | "dashboard"
  | "table"
  | "cards"
  | "detail"
  | "editor"
  | "portal"
  | "auth"
  | "cbt";

interface PagePlaceholderProps {
  variant?: PagePlaceholderVariant;
  title?: string;
  subtitle?: string;
  fullScreen?: boolean;
  className?: string;
}

function StatusStrip({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="overflow-hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-card)]"
    >
      <div className="h-[3px] w-full overflow-hidden bg-slate-200/70 dark:bg-slate-800/80">
        <div className="genmatika-progress-bar" />
      </div>
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-slate-50 text-[#1688D4] dark:bg-slate-900/60">
          <Loader2 className="h-4 w-4 animate-spin" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-[var(--text-primary)]">{title}</p>
          {subtitle && (
            <p className="truncate text-[11px] text-[var(--text-muted)]">{subtitle}</p>
          )}
        </div>
      </div>
    </div>
  );
}

function HeaderSkeleton() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-32" />
      </div>
    </div>
  );
}

export function PagePlaceholder({
  variant = "dashboard",
  title = "Memuat halaman...",
  subtitle = "Sedang mengambil data terbaru dari server.",
  fullScreen = false,
  className,
}: PagePlaceholderProps) {
  let body: React.ReactNode;

  switch (variant) {
    case "table":
      body = (
        <div className="space-y-5">
          <HeaderSkeleton />
          <Card>
            <CardContent className="space-y-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Skeleton className="h-9 w-64 max-w-full" />
                <div className="flex items-center gap-2">
                  <Skeleton className="h-9 w-28" />
                  <Skeleton className="h-9 w-24" />
                </div>
              </div>
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-4 gap-3 border-b border-[var(--border-subtle)] pb-2.5 last:border-b-0 last:pb-0"
                  >
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-4 w-3/5" />
                    <Skeleton className="ml-auto h-4 w-1/2" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      );
      break;

    case "cards":
      body = (
        <div className="space-y-5">
          <HeaderSkeleton />
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-9 w-32" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-5 w-20" />
                    <Skeleton className="h-4 w-14" />
                  </div>
                  <Skeleton className="h-5 w-4/5" />
                  <Skeleton className="h-12 w-full" />
                  <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-7 w-16" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      );
      break;

    case "detail":
      body = (
        <div className="space-y-5">
          <Skeleton className="h-8 w-36" />
          <HeaderSkeleton />
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardContent className="space-y-4 p-6">
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-5 w-16" />
                </div>
                <Skeleton className="h-8 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-52 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-11/12" />
                <Skeleton className="h-4 w-4/5" />
              </CardContent>
            </Card>
            <div className="space-y-4 lg:col-span-4">
              <Card>
                <CardHeader className="pb-2">
                  <Skeleton className="h-5 w-32" />
                </CardHeader>
                <CardContent className="space-y-3">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-3 p-5">
                  <Skeleton className="h-5 w-28" />
                  <Skeleton className="h-16 w-full" />
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      );
      break;

    case "editor":
      body = (
        <div className="space-y-5">
          <HeaderSkeleton />
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardContent className="space-y-4 p-5">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-80 w-full" />
              </CardContent>
            </Card>
            <div className="space-y-4 lg:col-span-4">
              <Card>
                <CardContent className="space-y-3 p-5">
                  <Skeleton className="h-5 w-28" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-3 p-5">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-36 w-full" />
                  <Skeleton className="h-9 w-full" />
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      );
      break;

    case "portal":
      body = (
        <div className="space-y-6">
          <div className="rounded border border-[var(--border-subtle)] bg-[#0B2857] p-6">
            <div className="space-y-2.5">
              <Skeleton className="h-3 w-40 bg-white/20" />
              <Skeleton className="h-8 w-64 bg-white/25" />
              <Skeleton className="h-4 w-96 max-w-full bg-white/15" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="flex items-start gap-3 p-4">
                  <Skeleton className="h-9 w-9 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <Skeleton className="h-5 w-36" />
              </CardHeader>
              <CardContent className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </CardContent>
            </Card>
            <Card className="lg:col-span-5">
              <CardHeader>
                <Skeleton className="h-5 w-32" />
              </CardHeader>
              <CardContent className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      );
      break;

    case "auth":
      body = (
        <Card className="w-full">
          <CardContent className="space-y-5 p-6 sm:p-8">
            <div className="space-y-2 text-center">
              <Skeleton className="mx-auto h-10 w-10" />
              <Skeleton className="mx-auto h-6 w-48" />
              <Skeleton className="mx-auto h-4 w-64 max-w-full" />
            </div>
            <div className="space-y-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
            <Skeleton className="mx-auto h-4 w-40" />
          </CardContent>
        </Card>
      );
      break;

    case "cbt":
      body = (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-52" />
              <Skeleton className="h-3.5 w-36" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-28" />
              <Skeleton className="h-9 w-24" />
            </div>
          </div>
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardContent className="space-y-4 p-6">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-5 w-28" />
                  <Skeleton className="h-5 w-20" />
                </div>
                <Skeleton className="h-20 w-full" />
                <div className="space-y-2.5 pt-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
                <div className="flex justify-between pt-3">
                  <Skeleton className="h-9 w-28" />
                  <Skeleton className="h-9 w-28" />
                </div>
              </CardContent>
            </Card>
            <Card className="lg:col-span-4">
              <CardHeader>
                <Skeleton className="h-5 w-32" />
              </CardHeader>
              <CardContent className="grid grid-cols-5 gap-2">
                {Array.from({ length: 15 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      );
      break;

    case "dashboard":
    default:
      body = (
        <div className="space-y-5">
          <HeaderSkeleton />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i}>
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-8 w-8" />
                  </div>
                  <Skeleton className="h-7 w-20" />
                  <Skeleton className="h-3 w-32" />
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <Skeleton className="h-5 w-44" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-64 w-full" />
              </CardContent>
            </Card>
            <Card className="lg:col-span-5">
              <CardHeader>
                <Skeleton className="h-5 w-36" />
              </CardHeader>
              <CardContent className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      );
      break;
  }

  const content = (
    <div className={cn("space-y-5", className)}>
      <StatusStrip title={title} subtitle={subtitle} />
      {body}
    </div>
  );

  if (!fullScreen) {
    return content;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-page)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-topbar)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-8 w-8" />
            <Skeleton className="h-4 w-32" />
          </div>
          <Skeleton className="h-8 w-24" />
        </div>
      </header>
      <main
        className={cn(
          "mx-auto flex w-full flex-1 flex-col justify-start px-4 py-8 sm:px-6",
          variant === "auth" ? "max-w-md justify-center" : "max-w-5xl",
        )}
      >
        {content}
      </main>
    </div>
  );
}

interface SectionPlaceholderProps {
  layout?: "cards" | "list" | "form" | "table";
  rows?: number;
  label?: string;
  className?: string;
}

export function SectionPlaceholder({
  layout = "list",
  rows = 3,
  label,
  className,
}: SectionPlaceholderProps) {
  const count = Math.max(1, rows);

  return (
    <div role="status" aria-live="polite" aria-busy="true" className={cn("space-y-3", className)}>
      {label && (
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1688D4]" />
          <span>{label}</span>
        </div>
      )}

      {layout === "cards" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: count }).map((_, i) => (
            <div
              key={i}
              className="space-y-2.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-12" />
              </div>
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-10 w-full" />
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-6 w-14" />
              </div>
            </div>
          ))}
        </div>
      )}

      {layout === "list" && (
        <div className="space-y-2.5">
          {Array.from({ length: count }).map((_, i) => (
            <div
              key={i}
              className="space-y-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-4 w-16" />
              </div>
              <Skeleton className="h-3.5 w-4/5" />
            </div>
          ))}
        </div>
      )}

      {layout === "form" && (
        <div className="space-y-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
          <div className="flex justify-end pt-1">
            <Skeleton className="h-9 w-32" />
          </div>
        </div>
      )}

      {layout === "table" && (
        <div className="space-y-2.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          {Array.from({ length: count }).map((_, i) => (
            <div
              key={i}
              className="grid grid-cols-4 gap-3 border-b border-[var(--border-subtle)] pb-2.5 last:border-b-0 last:pb-0"
            >
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="ml-auto h-4 w-1/2" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface SubmitPlaceholderOverlayProps {
  open: boolean;
  title?: string;
  description?: string;
}

export function SubmitPlaceholderOverlay({
  open,
  title = "Memproses data...",
  description = "Mohon tunggu sebentar, sistem sedang menyimpan perubahan Anda.",
}: SubmitPlaceholderOverlayProps) {
  if (!open) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      aria-busy="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-sm overflow-hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-lg">
        <div className="h-[3px] w-full overflow-hidden bg-slate-200/70 dark:bg-slate-800/80">
          <div className="genmatika-progress-bar" />
        </div>
        <div className="space-y-4 p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-slate-50 text-[#1688D4] dark:bg-slate-900/60">
              <Loader2 className="h-5 w-5 animate-spin" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--text-primary)]">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{description}</p>
            </div>
          </div>
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <Skeleton className="h-2.5 w-full" />
            <Skeleton className="h-2.5 w-3/4" />
          </div>
        </div>
      </div>
    </div>
  );
}
