"use client";

import { useEffect, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { PaginationMeta } from "@/lib/types";
import { cn, downloadCsv } from "@/lib/utils";
import { notify } from "@/lib/notify";

export interface FacetedFilterOption {
  label: string;
  value: string;
}

interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  meta?: PaginationMeta;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  filterLabel?: string;
  filterOptions?: FacetedFilterOption[];
  filterValue?: string;
  onFilterChange?: (value: string) => void;
  page?: number;
  onPageChange?: (page: number) => void;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  onSortChange?: (sortBy: string, sortDir: "asc" | "desc") => void;
  exportFilename?: string;
  exportHeaders?: string[];
  exportRowMapper?: (row: TData) => (string | number | null | undefined)[];
  toolbarExtra?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: TData) => void;
}

export function DataTable<TData>({
  columns,
  data,
  meta,
  isLoading = false,
  isError = false,
  onRetry,
  searchPlaceholder = "Cari data...",
  searchValue = "",
  onSearchChange,
  filterLabel = "Status",
  filterOptions,
  filterValue = "all",
  onFilterChange,
  page = 1,
  onPageChange,
  sortBy,
  sortDir,
  onSortChange,
  exportFilename,
  exportHeaders,
  exportRowMapper,
  toolbarExtra,
  emptyTitle = "Belum ada data",
  emptyDescription = "Coba ubah filter pencarian atau tambahkan data baru.",
  onRowClick,
}: DataTableProps<TData>) {
  const [localSearch, setLocalSearch] = useState(searchValue);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [localSorting, setLocalSorting] = useState<SortingState>(
    sortBy ? [{ id: sortBy, desc: sortDir === "desc" }] : [],
  );

  // Debounced search (300ms per Blueprint 6.2 C)
  useEffect(() => {
    if (!onSearchChange) return;
    const timer = setTimeout(() => {
      if (localSearch !== searchValue) {
        onSearchChange(localSearch);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [localSearch, searchValue, onSearchChange]);

  const sorting: SortingState = onSortChange
    ? sortBy
      ? [{ id: sortBy, desc: sortDir === "desc" }]
      : []
    : localSorting;

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      columnVisibility,
      rowSelection,
    },
    manualSorting: Boolean(onSortChange),
    manualPagination: Boolean(onPageChange),
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      if (onSortChange) {
        if (next.length > 0) {
          onSortChange(next[0].id, next[0].desc ? "desc" : "asc");
        }
      } else {
        setLocalSorting(next);
      }
    },
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: onSortChange ? undefined : getSortedRowModel(),
  });

  const selectedCount = Object.keys(rowSelection).filter((k) => rowSelection[k]).length;

  const handleExport = () => {
    if (!exportFilename || !exportHeaders || !exportRowMapper) return;
    downloadCsv(exportFilename, exportHeaders, data.map(exportRowMapper));
    notify.success("Data berhasil diekspor ke berkas CSV.");
  };

  const totalPages = meta?.total_pages ?? 1;
  const currentPage = meta?.page ?? page;
  const totalItems = meta?.total ?? data.length;

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          {onSearchChange && (
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <Input
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-9 pl-9 text-sm"
                aria-label={searchPlaceholder}
              />
            </div>
          )}

          {filterOptions && onFilterChange && (
            <div className="inline-flex items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span className="text-xs font-medium text-[var(--text-muted)]">{filterLabel}:</span>
              <select
                value={filterValue}
                onChange={(e) => onFilterChange(e.target.value)}
                className="bg-transparent text-xs font-medium text-[var(--text-primary)] outline-none cursor-pointer"
                aria-label={`Filter ${filterLabel}`}
              >
                {filterOptions.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[var(--bg-card)]">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-sm bg-[#1688D4]/10 px-2.5 py-1 text-xs font-medium text-[#1688D4]">
              {selectedCount} baris dipilih
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toolbarExtra}

          {exportFilename && exportHeaders && exportRowMapper && (
            <Button variant="outline" size="sm" onClick={handleExport} disabled={data.length === 0}>
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Columns3 className="h-3.5 w-3.5" />
                Kolom
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {table
                .getAllColumns()
                .filter((col) => col.getCanHide())
                .map((col) => (
                  <DropdownMenuCheckboxItem
                    key={col.id}
                    checked={col.getIsVisible()}
                    onCheckedChange={(checked) => col.toggleVisibility(Boolean(checked))}
                  >
                    {typeof col.columnDef.header === "string" ? col.columnDef.header : col.id}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Table Surface */}
      <div className="overflow-hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-slate-50/90 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] dark:bg-slate-900/60">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={
                          sorted === "asc"
                            ? "ascending"
                            : sorted === "desc"
                              ? "descending"
                              : "none"
                        }
                        className="px-4 py-3 whitespace-nowrap"
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sorted === "asc" ? (
                              <ArrowUp className="h-3.5 w-3.5 text-[#1688D4]" />
                            ) : sorted === "desc" ? (
                              <ArrowDown className="h-3.5 w-3.5 text-[#1688D4]" />
                            ) : (
                              <ArrowUpDown className="h-3.5 w-3.5 opacity-45" />
                            )}
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, rowIdx) => (
                  <tr key={`skeleton-${rowIdx}`}>
                    {columns.map((_, colIdx) => (
                      <td key={`cell-${rowIdx}-${colIdx}`} className="px-4 py-3.5">
                        <Skeleton className="h-4 w-full max-w-[160px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : isError ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-10 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center gap-2">
                      <p className="text-sm font-medium text-[#DC2626]">
                        Gagal memuat data
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        Mohon periksa koneksi internet Anda atau coba muat ulang beberapa saat lagi.
                      </p>
                      {onRetry && (
                        <Button variant="outline" size="sm" onClick={onRetry} className="mt-1">
                          <RefreshCw className="h-3.5 w-3.5" />
                          Coba Lagi
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-12 text-center">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{emptyTitle}</p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">{emptyDescription}</p>
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={
                      onRowClick
                        ? (e) => {
                            const target = e.target as HTMLElement | null;
                            if (
                              target?.closest(
                                "a, button, input, select, textarea, label, [role='button'], [data-row-click-ignore='true']",
                              )
                            ) {
                              return;
                            }
                            onRowClick(row.original);
                          }
                        : undefined
                    }
                    onKeyDown={
                      onRowClick
                        ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              const target = e.target as HTMLElement | null;
                              if (target?.tagName === "TR") {
                                e.preventDefault();
                                onRowClick(row.original);
                              }
                            }
                          }
                        : undefined
                    }
                    tabIndex={onRowClick ? 0 : undefined}
                    className={cn(
                      "transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40",
                      onRowClick && "cursor-pointer focus:outline-none focus:bg-slate-100/80 dark:focus:bg-slate-800/60",
                      row.getIsSelected() && "bg-[#1688D4]/5",
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3 text-[var(--text-primary)]">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--text-muted)] sm:flex-row">
          <div>
            Menampilkan <span className="font-semibold text-[var(--text-primary)]">{data.length}</span>{" "}
            dari <span className="font-semibold text-[var(--text-primary)]">{totalItems}</span> hasil
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1 || !onPageChange}
              onClick={() => onPageChange?.(currentPage - 1)}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="px-2 font-medium text-[var(--text-primary)]">
              Hal {currentPage} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages || !onPageChange}
              onClick={() => onPageChange?.(currentPage + 1)}
              aria-label="Halaman berikutnya"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
