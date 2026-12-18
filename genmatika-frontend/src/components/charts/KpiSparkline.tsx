"use client";

import { useMemo } from "react";
import { areaY, defineChart, lineY } from "@tanstack/charts";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scalePoint } from "@tanstack/charts/scales/point";

interface SparklinePoint {
  idx: string;
  value: number;
}

interface KpiSparklineProps {
  values: number[];
  color?: string;
  label: string;
}

export function KpiSparkline({ values, color = "#1688D4", label }: KpiSparklineProps) {
  const rows = useMemo<SparklinePoint[]>(
    () => values.map((v, i) => ({ idx: String(i + 1), value: v })),
    [values],
  );

  const definition = useMemo(
    () =>
      defineChart({
        guides: false,
        margin: { top: 4, right: 2, bottom: 4, left: 2 },
        marks: [
          areaY(rows, {
            x: "idx",
            y: "value",
            fill: color,
            fillOpacity: 0.16,
          }),
          lineY(rows, {
            x: "idx",
            y: "value",
            stroke: color,
            strokeWidth: 2,
          }),
        ],
        scales: {
          x: {
            scale: () => scalePoint(),
          },
          y: {
            scale: scaleLinear,
          },
        },
      }),
    [rows, color],
  );

  return (
    <div className="h-10 w-24 shrink-0">
      <Chart definition={definition} height={40} initialWidth={96} ariaLabel={`Tren ${label}`} />
    </div>
  );
}
