"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useGetPublicProgramsQuery } from "@/store/api/baseApi";
import {
  DEFAULT_FEATURED_PROGRAMS,
  resolveProgramIcon,
} from "@/lib/program-icons";

export function FeaturedProgramsSection() {
  const { data: programsRes, isError } = useGetPublicProgramsQuery();
  const programs =
    !isError && programsRes?.data !== undefined
      ? programsRes.data
      : DEFAULT_FEATURED_PROGRAMS;

  if (programs.length === 0) {
    return null;
  }

  return (
    <section id="program" className="border-b border-slate-100 bg-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold tracking-[0.12em] text-[#EA580C] uppercase">
            Program Unggulan
          </p>
          <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-[#0B2857] sm:text-4xl">
            Bidang Pelatihan TIK &amp; Aplikasi
          </h2>
          <p className="mt-3 text-sm text-slate-600 sm:text-base">
            Pilih program yang sesuai dengan kebutuhan minat dan pengembangan karier Anda.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {programs.map((program) => {
            const Icon = resolveProgramIcon(program.icon);
            const isExternal =
              program.cta_href.startsWith("http://") ||
              program.cta_href.startsWith("https://");

            const ctaClassName =
              "inline-flex h-10 w-full items-center justify-center rounded-lg border bg-white px-4 text-xs font-semibold transition-opacity hover:opacity-80";
            const ctaStyle = {
              borderColor: program.accent_color,
              color: program.accent_color,
            };

            return (
              <div
                key={program.id}
                className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(11,40,87,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/90 hover:shadow-md"
              >
                <div
                  className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-xl text-white shadow-xs"
                  style={{ backgroundColor: program.accent_color }}
                >
                  <Icon className="h-6 w-6" strokeWidth={2} />
                </div>

                <h3 className="text-lg font-bold tracking-tight text-[#0B2857]">
                  {program.title}
                </h3>

                <ul className="mt-4 mb-6 flex-1 space-y-2.5 text-[13px] leading-snug text-slate-600">
                  {program.items.map((item, idx) => (
                    <li key={`${program.id}-item-${idx}`} className="flex items-start gap-2">
                      <Check
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        style={{ color: program.check_color }}
                        strokeWidth={2.5}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                {isExternal ? (
                  <a
                    href={program.cta_href}
                    target="_blank"
                    rel="noreferrer"
                    className={ctaClassName}
                    style={ctaStyle}
                  >
                    {program.cta_label || "Pilih Program"}
                  </a>
                ) : (
                  <Link href={program.cta_href || `/register?program=${program.slug}`} className={ctaClassName} style={ctaStyle}>
                    {program.cta_label || "Pilih Program"}
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
