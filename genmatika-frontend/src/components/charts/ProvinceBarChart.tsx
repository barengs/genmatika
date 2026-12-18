"use client";

import { useMemo } from "react";
import { barX, defineChart } from "@tanstack/charts";
import { Chart } from "@tanstack/charts/react";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import type { ProvinceDistributionItem } from "@/lib/types";

interface ProvinceBarChartProps {
  data: ProvinceDistributionItem[];
}

export function ProvinceBarChart({ data }: ProvinceBarChartProps) {
  const definition = useMemo(
    () =>
      defineChart({
        margin: { top: 8, right: 20, bottom: 24, left: 108 },
        marks: [
          barX(data, {
            x: "schools_count",
            y: "province",
            fill: "#1688D4",
            radius: 4,
            inset: 3,
            key: "province",
          }),
        ],
        scales: {
          x: {
            scale: scaleLinear,
            nice: true,
            grid: true,
            axis: {
              ticks: { count: 4 },
            },
          },
          y: {
            scale: () =>
              scaleBand<string>()
                .domain(data.map((d) => d.province))
                .padding(0.28),
          },
        },
        svgAnimation: true,
        tooltip,
      }),
    [data],
  );

  return (
    <div className="space-y-4">
      <Chart
        definition={definition}
        height={200}
        initialWidth={320}
        ariaLabel="Sebaran Sekolah Mitra GENMATIKA per Provinsi"
      />
      <div className="space-y-2.5 pt-1">
        {data.slice(0, 4).map((item) => (
          <div key={item.province} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-primary)]">{item.province}</span>
              <span className="text-[var(--text-muted)]">
                {item.schools_count} sekolah ({item.percentage}%)
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0B2857] to-[#1688D4]"
                style={{ width: `${Math.min(100, Math.max(12, item.percentage))}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
