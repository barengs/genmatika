"use client";

import { useMemo } from "react";
import { defineChart } from "@tanstack/charts";
import { pie, polar, radialArc, radialText } from "@tanstack/charts/polar";
import { Chart } from "@tanstack/charts/react";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import type { ParticipantSegmentItem } from "@/lib/types";
import { formatNumber } from "@/lib/utils";

const GENMATIKA_DONUT_COLORS = ["#0B2857", "#159B79", "#FF9418", "#1688D4", "#7546B8"];

interface ParticipantDonutChartProps {
  data: ParticipantSegmentItem[];
}

export function ParticipantDonutChart({ data }: ParticipantDonutChartProps) {
  const totalCount = useMemo(() => data.reduce((sum, item) => sum + item.count, 0), [data]);

  const definition = useMemo(() => {
    const slices = pie(data, { value: "count", gapAngle: 0.025 });
    const domains = data.map((d) => d.segment);
    const center = [{ id: "total", value: formatNumber(totalCount) }] as const;

    return defineChart({
      marks: [
        polar({
          inset: 6,
          radiusRatio: 0.86,
          marks: [
            radialArc(slices, {
              innerRadius: ({ radius }) => radius * 0.6,
              cornerRadius: 4,
              color: "segment",
              key: "segment",
            }),
            radialText(center, {
              angle: 0,
              radius: 0,
              text: (row) => row.value,
              key: "id",
              fill: "currentColor",
              fontSize: 20,
              fontWeight: 700,
            }),
          ],
          scales: {
            angle: { scale: scaleLinear().domain([0, 1]) },
            radius: { scale: scaleLinear().domain([0, 1]) },
          },
        }),
      ],
      scales: {
        x: null,
        y: null,
      },
      color: {
        domain: domains,
        range: GENMATIKA_DONUT_COLORS,
      },
      svgAnimation: true,
      tooltip,
    });
  }, [data, totalCount]);

  return (
    <div className="flex flex-col items-center">
      <div className="w-full max-w-[260px]">
        <Chart
          definition={definition}
          height={230}
          initialWidth={240}
          ariaLabel="Komposisi Peserta GENMATIKA berdasarkan Kategori"
        />
      </div>
      <div className="mt-4 grid w-full grid-cols-2 gap-2.5 text-xs">
        {data.map((item, idx) => (
          <div
            key={item.segment}
            className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-2.5 py-2"
          >
            <span className="flex items-center gap-2 truncate text-[var(--text-secondary)]">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: GENMATIKA_DONUT_COLORS[idx % GENMATIKA_DONUT_COLORS.length] }}
              />
              <span className="truncate">{item.segment}</span>
            </span>
            <span className="ml-2 font-semibold text-[var(--text-primary)]">{item.percentage}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
