import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse rounded-sm bg-slate-200/80 dark:bg-slate-700/60", className)} />
  );
}
