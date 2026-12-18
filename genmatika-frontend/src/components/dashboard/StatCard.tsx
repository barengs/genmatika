"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { KpiSparkline } from "@/components/charts/KpiSparkline";
import { formatNumber } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: number;
  deltaPercent: number;
  sparkline: number[];
  linkLabel: string;
  linkHref: string;
  icon: LucideIcon;
  accentColor: string;
  iconBgClass: string;
}

export function StatCard({
  label,
  value,
  deltaPercent,
  sparkline,
  linkLabel,
  linkHref,
  icon: Icon,
  accentColor,
  iconBgClass,
}: StatCardProps) {
  const positive = deltaPercent >= 0;

  return (
    <div className="velzon-card flex flex-col justify-between p-5 transition-all hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </span>
        <span
          className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
            positive ? "text-[#159B79]" : "text-[#DC2626]"
          }`}
        >
          {positive ? (
            <ArrowUpRight className="h-3.5 w-3.5" />
          ) : (
            <ArrowDownRight className="h-3.5 w-3.5" />
          )}
          {positive ? "+" : ""}
          {deltaPercent.toFixed(2)} %
        </span>
      </div>

      <div className="my-3.5 flex items-end justify-between gap-3">
        <div>
          <div className="font-[family-name:var(--font-poppins)] text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {formatNumber(value)}
          </div>
          <Link
            href={linkHref}
            className="mt-2 inline-block text-xs font-medium text-[#1688D4] underline-offset-4 hover:underline"
          >
            {linkLabel}
          </Link>
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${iconBgClass}`}>
            <Icon className="h-5 w-5" style={{ color: accentColor }} />
          </div>
          <KpiSparkline values={sparkline} color={accentColor} label={label} />
        </div>
      </div>
    </div>
  );
}
