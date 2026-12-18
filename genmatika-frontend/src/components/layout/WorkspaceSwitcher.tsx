"use client";

import { useRouter } from "next/navigation";
import { Building2, Check, ChevronDown, GraduationCap, ShieldCheck } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAppSelector } from "@/store";
import { useGetMyMenusQuery } from "@/store/api/baseApi";
import { resolveAvailableWorkspaces, WORKSPACES } from "@/lib/workspace";
import type { WorkspaceKey } from "@/lib/types";
import { notify } from "@/lib/notify";

const WORKSPACE_ICON: Record<WorkspaceKey, typeof ShieldCheck> = {
  admin: ShieldCheck,
  school: Building2,
  portal: GraduationCap,
};

export function WorkspaceSwitcher({ current }: { current: WorkspaceKey }) {
  const router = useRouter();
  const user = useAppSelector((s) => s.auth.user);
  const { data: menusRes } = useGetMyMenusQuery(undefined, { skip: !user });

  const available = resolveAvailableWorkspaces(user?.roles ?? [], menusRes?.data);
  if (available.length <= 1) {
    return null;
  }

  const ActiveIcon = WORKSPACE_ICON[current];
  const activeMeta = WORKSPACES[current];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
          aria-label="Pindah workspace"
        >
          <ActiveIcon className="h-3.5 w-3.5 text-[#1688D4]" />
          <span className="hidden sm:inline">{activeMeta.shortLabel}</span>
          <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Pindah Workspace
        </div>
        {available.map((key) => {
          const meta = WORKSPACES[key];
          const Icon = WORKSPACE_ICON[key];
          const isCurrent = key === current;
          return (
            <DropdownMenuItem
              key={key}
              onClick={() => {
                if (!isCurrent) {
                  notify.info(`Berpindah ke ${meta.label}.`);
                  router.push(meta.homePath);
                }
              }}
              className="flex items-start gap-2.5 py-2"
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#1688D4]" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <span>{meta.label}</span>
                  {isCurrent && <Check className="h-3.5 w-3.5 text-[#159B79]" />}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                  {meta.description}
                </p>
              </div>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
