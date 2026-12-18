"use client";

import { useMemo } from "react";
import { barY, defineChart, lineY } from "@tanstack/charts";
import { Chart } from "@tanstack/charts/react";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import type { MonthlyTrendPoint } from "@/lib/types";

interface EnrollmentTrendChartProps {
  data: MonthlyTrendPoint[];
}

export function EnrollmentTrendChart({ data }: EnrollmentTrendChartProps) {
  const definition = useMemo(
    () =>
      defineChart({
        margin: { top: 18, right: 16, bottom: 32, left: 42 },
        marks: [
          barY(data, {
            x: "month",
            y: "enrollments",
            fill: "#159B79",
            fillOpacity: 0.88,
            inset: 4,
            radius: 4,
            key: "month",
          }),
          lineY(data, {
            x: "month",
            y: "completions",
            stroke: "#0B2857",
            strokeWidth: 2.5,
            key: (row) => `comp-${row.month}`,
          }),
          lineY(data, {
            x: "month",
            y: "exam_pass_rate",
            stroke: "#FF9418",
            strokeWidth: 2,
            strokeDasharray: "5 4",
            key: (row) => `pass-${row.month}`,
          }),
        ],
        scales: {
          x: {
            scale: () => scaleBand<string>().padding(0.32),
            axis: {
              ticks: { size: 0 },
            },
          },
          y: {
            scale: scaleLinear,
            nice: true,
            grid: true,
            axis: {
              ticks: { count: 5 },
            },
          },
        },
        svgAnimation: true,
        tooltip,
      }),
    [data],
  );

  return (
    <div className="w-full">
      <Chart
        definition={definition}
        height={300}
        initialWidth={640}
        ariaLabel="Tren Enrollment, Penyelesaian Course, dan Kelulusan CBT Bulanan"
      />
      <div className="mt-3 flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#159B79]" />
          Enrollment Course
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#0B2857] dark:bg-[#38BDF8]" />
          Course Selesai
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#FF9418]" />
          Tingkat Kelulusan CBT (%)
        </span>
      </div>
    </div>
  );
}
