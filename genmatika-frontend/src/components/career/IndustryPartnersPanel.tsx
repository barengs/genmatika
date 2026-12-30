"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, CheckCircle2, Clock, ExternalLink, RefreshCw } from "lucide-react";
import { DataTable } from "@/components/data-table/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useGetIndustryPartnersQuery } from "@/store/api/baseApi";
import type { IndustryPartner } from "@/lib/types";
import { formatShortDate } from "@/lib/utils";

export function IndustryPartnersPanel() {
  const [search, setSearch] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("all");

  const { data: partnersRes, isLoading, isFetching, isError, refetch } =
    useGetIndustryPartnersQuery();

  const filteredPartners = useMemo(() => {
    const raw = partnersRes?.data ?? [];
    const q = search.trim().toLowerCase();
    return raw.filter((p) => {
      const matchSearch =
        !q ||
        p.company_name.toLowerCase().includes(q) ||
        p.industry_sector.toLowerCase().includes(q) ||
        (p.city || "").toLowerCase().includes(q);
      const matchStatus =
        verifiedFilter === "all" ||
        (verifiedFilter === "verified" && p.is_verified) ||
        (verifiedFilter === "pending" && !p.is_verified);
      return matchSearch && matchStatus;
    });
  }, [partnersRes?.data, search, verifiedFilter]);

  const columns = useMemo<ColumnDef<IndustryPartner, unknown>[]>(
    () => [
      {
        accessorKey: "company_name",
        header: "Perusahaan",
        cell: ({ row }) => {
          const partner = row.original;
          return (
            <div className="min-w-[220px] space-y-0.5">
              <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#1688D4]" />
                <span>{partner.company_name}</span>
              </div>
              {partner.website_url && (
                <a
                  href={partner.website_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#1688D4] hover:underline"
                >
                  {partner.website_url} <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "industry_sector",
        header: "Sektor Industri",
        cell: ({ row }) => <Badge variant="info">{row.original.industry_sector || "Umum"}</Badge>,
      },
      {
        accessorKey: "city",
        header: "Kota",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-[var(--text-secondary)]">
            {row.original.city || "—"}
          </span>
        ),
      },
      {
        accessorKey: "is_verified",
        header: "Status",
        cell: ({ row }) =>
          row.original.is_verified ? (
            <Badge variant="success" className="gap-1">
              <CheckCircle2 className="h-3 w-3" /> Terverifikasi
            </Badge>
          ) : (
            <Badge variant="warning" className="gap-1">
              <Clock className="h-3 w-3" /> Menunggu
            </Badge>
          ),
      },
      {
        accessorKey: "created_at",
        header: "Terdaftar",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-[var(--text-muted)]">
            {formatShortDate(row.original.created_at)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <DataTable
      columns={columns}
      data={filteredPartners}
      isLoading={isLoading}
      isError={isError}
      onRetry={() => refetch()}
      searchPlaceholder="Cari nama perusahaan, sektor industri, atau kota..."
      searchValue={search}
      onSearchChange={setSearch}
      filterLabel="Status"
      filterValue={verifiedFilter}
      onFilterChange={setVerifiedFilter}
      filterOptions={[
        { label: "Semua Status", value: "all" },
        { label: "Terverifikasi", value: "verified" },
        { label: "Menunggu", value: "pending" },
      ]}
      toolbarExtra={
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Muat Ulang
        </Button>
      }
      exportFilename="genmatika-mitra-industri.csv"
      exportHeaders={["Perusahaan", "Sektor Industri", "Kota", "Website", "Status", "Terdaftar"]}
      exportRowMapper={(p) => [
        p.company_name,
        p.industry_sector,
        p.city || "",
        p.website_url || "",
        p.is_verified ? "Terverifikasi" : "Menunggu",
        formatShortDate(p.created_at),
      ]}
      emptyTitle="Belum ada mitra industri"
      emptyDescription="Mitra industri akan muncul di sini setelah rekruter mendaftarkan lowongan atau diverifikasi pengelola."
    />
  );
}
