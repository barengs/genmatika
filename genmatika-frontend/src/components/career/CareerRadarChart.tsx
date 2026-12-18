"use client";

import { useMemo } from "react";
import type { DimensionScore } from "@/lib/types";

interface CareerRadarChartProps {
  scores: DimensionScore[];
}

const CENTER = 160;
const RADIUS = 108;

function pointAt(index: number, total: number, ratio: number) {
  const angle = (-90 + (index * 360) / total) * (Math.PI / 180);
  return {
    x: CENTER + Math.cos(angle) * RADIUS * ratio,
    y: CENTER + Math.sin(angle) * RADIUS * ratio,
  };
}

function polygonPoints(ratio: number, total: number) {
  return Array.from({ length: total }, (_, i) => {
    const p = pointAt(i, total, ratio);
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(" ");
}

export function CareerRadarChart({ scores }: CareerRadarChartProps) {
  const items = useMemo(() => scores.slice(0, 8), [scores]);
  if (items.length < 3) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--text-muted)]">
        Skor dimensi belum cukup untuk ditampilkan sebagai radar (minimal 3 dimensi).
      </div>
    );
  }

  const gridRatios = [0.25, 0.5, 0.75, 1];
  const valuePoints = items
    .map((d, i) => {
      const ratio = Math.max(0, Math.min(1, d.percentage / 100));
      const p = pointAt(i, items.length, ratio);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="flex flex-col items-center gap-3">
      <svg viewBox="0 0 320 320" className="h-auto w-full max-w-[360px]" role="img" aria-label="Radar skor dimensi asesmen karier">
        {gridRatios.map((ratio) => (
          <polygon
            key={ratio}
            points={polygonPoints(ratio, items.length)}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth={1}
          />
        ))}
        {items.map((_, i) => {
          const end = pointAt(i, items.length, 1);
          return (
            <line
              key={i}
              x1={CENTER}
              y1={CENTER}
              x2={end.x}
              y2={end.y}
              stroke="var(--border-subtle)"
              strokeWidth={1}
            />
          );
        })}
        <polygon points={valuePoints} fill="#1688D4" fillOpacity={0.28} stroke="#1688D4" strokeWidth={2} />
        {items.map((d, i) => {
          const ratio = Math.max(0, Math.min(1, d.percentage / 100));
          const p = pointAt(i, items.length, ratio);
          return <circle key={d.dimension_code} cx={p.x} cy={p.y} r={3.5} fill="#0B2857" />;
        })}
        {items.map((d, i) => {
          const label = pointAt(i, items.length, 1.22);
          const anchor = label.x > CENTER + 8 ? "start" : label.x < CENTER - 8 ? "end" : "middle";
          return (
            <text
              key={`label-${d.dimension_code}`}
              x={label.x}
              y={label.y}
              textAnchor={anchor}
              dominantBaseline="middle"
              fontSize={11}
              fontWeight={600}
              fill="var(--text-secondary)"
            >
              {d.dimension_code} · {Math.round(d.percentage)}%
            </text>
          );
        })}
      </svg>
      <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map((d) => (
          <div key={d.dimension_code} className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-2 text-xs">
            <div className="font-semibold text-[var(--text-primary)]">
              {d.dimension_code} — {d.dimension_name}
            </div>
            <div className="mt-0.5 text-[var(--text-muted)]">
              {d.level} · {d.score.toFixed(0)}/{d.max_score.toFixed(0)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
