"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  Edit3,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { DataTable } from "@/components/data-table/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useDeleteQuestionMutation,
  useGetQuestionsQuery,
} from "@/store/api/baseApi";
import type { QuestionItem } from "@/lib/types";
import { getApiErrorMessage } from "@/lib/api-error";
import { stripHtmlText } from "@/lib/html-content";
import { notify } from "@/lib/notify";
import {
  DIFFICULTY_LABELS,
  formatDateTimeId,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_SHORT_LABELS,
} from "./examUtils";
import { QuestionDetailModal, QuestionFormModal } from "./QuestionModals";

export function QuestionBankPanel() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState("all");

  const { data, isLoading, isFetching, isError, error: queryError, refetch } = useGetQuestionsQuery({
    page,
    per_page: 10,
    search,
    question_type: typeFilter,
    difficulty: difficultyFilter,
  });
  const [deleteQuestion, { isLoading: isDeleting }] = useDeleteQuestionMutation();

  const questions = data?.data ?? [];
  const meta = data?.meta;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionItem | null>(null);
  const [detailTarget, setDetailTarget] = useState<QuestionItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuestionItem | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (q: QuestionItem) => {
    setEditing(q);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setListError(null);
    try {
      await deleteQuestion(deleteTarget.id).unwrap();
      notify.success("Soal berhasil dihapus dari Bank Soal.");
      setDeleteTarget(null);
    } catch (err) {
      const msg = getApiErrorMessage(
        err,
        "Gagal menghapus soal. Pastikan soal tidak sedang dipakai pada paket ujian.",
      );
      setListError(msg);
      notify.error(msg);
      setDeleteTarget(null);
    }
  };

  const columns = useMemo<ColumnDef<QuestionItem, unknown>[]>(
    () => [
      {
        accessorKey: "question_text",
        header: "Pertanyaan",
        cell: ({ row }) => {
          const q = row.original;
          const optionsSummary =
            q.question_type === "short_answer"
              ? `${
                  Array.isArray(q.answer_key_json?.accepted_answers)
                    ? (q.answer_key_json.accepted_answers as unknown[]).length
                    : 0
                } kunci jawaban`
              : q.question_type === "essay"
                ? "Penilaian manual / AI"
                : q.question_type === "matching"
                  ? `${Math.floor(q.options.length / 2)} pasangan`
                  : `${q.options.length} opsi`;
          return (
            <div className="min-w-[260px] max-w-lg space-y-1">
              <p className="line-clamp-2 text-xs font-semibold leading-relaxed text-[var(--text-primary)]">
                {stripHtmlText(q.question_text)}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <span className="font-mono">{q.category_code}</span>
                <span>•</span>
                <span>{optionsSummary}</span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "question_type",
        header: "Tipe Soal",
        cell: ({ row }) => (
          <Badge variant="info" className="whitespace-nowrap">
            {QUESTION_TYPE_LABELS[row.original.question_type] ?? row.original.question_type}
          </Badge>
        ),
      },
      {
        accessorKey: "difficulty",
        header: "Kesulitan",
        cell: ({ row }) => {
          const diff = row.original.difficulty;
          const variant = diff === "easy" ? "success" : diff === "medium" ? "warning" : "danger";
          return (
            <Badge variant={variant} className="whitespace-nowrap">
              {DIFFICULTY_LABELS[diff] ?? diff}
            </Badge>
          );
        },
      },
      {
        accessorKey: "competency_tag",
        header: "Kompetensi",
        cell: ({ row }) => (
          <Badge variant="purple" className="whitespace-nowrap">
            {row.original.competency_tag}
          </Badge>
        ),
      },
      {
        accessorKey: "created_at",
        header: "Dibuat",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-[var(--text-muted)]">
            {formatDateTimeId(row.original.created_at)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => {
          const q = row.original;
          return (
            <div className="flex items-center gap-1 whitespace-nowrap">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDetailTarget(q)}
                title="Lihat detail soal"
              >
                <Eye className="h-3.5 w-3.5" /> Detail
              </Button>
              <Button variant="outline" size="sm" onClick={() => openEdit(q)}>
                <Edit3 className="h-3.5 w-3.5" /> Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626]"
                onClick={() => setDeleteTarget(q)}
                title="Hapus soal"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          );
        },
      },
    ],
    [],
  );

  return (
    <div className="space-y-4">
      {(listError || isError) && (
        <div className="flex items-start gap-2.5 rounded border border-[var(--border-subtle)] bg-slate-50 px-4 py-3 text-sm text-red-700 dark:bg-slate-900/50 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
          <span>
            {listError ||
              getApiErrorMessage(
                queryError,
                "Gagal memuat Bank Soal. Coba muat ulang beberapa saat lagi.",
              )}
          </span>
        </div>
      )}

      <DataTable
        columns={columns}
        data={questions}
        meta={meta}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        onRowClick={(row) => setDetailTarget(row)}
        searchPlaceholder="Cari teks soal atau kompetensi..."
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        filterLabel="Tipe Soal"
        filterValue={typeFilter}
        onFilterChange={(val) => {
          setTypeFilter(val);
          setPage(1);
        }}
        filterOptions={[
          { label: "Semua Tipe Soal", value: "all" },
          ...Object.entries(QUESTION_TYPE_LABELS).map(([value, label]) => ({
            value,
            label,
          })),
        ]}
        toolbarExtra={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={difficultyFilter}
              onChange={(e) => {
                setDifficultyFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter tingkat kesulitan"
              className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="all">Semua Kesulitan</option>
              <option value="easy">Mudah</option>
              <option value="medium">Sedang</option>
              <option value="hard">Sulit</option>
            </select>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Muat Ulang
            </Button>
            <Button variant="cta" size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> Tambah Soal
            </Button>
          </div>
        }
        page={page}
        onPageChange={setPage}
        exportFilename="genmatika-bank-soal.csv"
        exportHeaders={["Pertanyaan", "Tipe", "Kesulitan", "Kompetensi", "Kategori", "Dibuat"]}
        exportRowMapper={(q) => [
          stripHtmlText(q.question_text),
          QUESTION_TYPE_LABELS[q.question_type] ?? q.question_type,
          DIFFICULTY_LABELS[q.difficulty] ?? q.difficulty,
          q.competency_tag,
          q.category_code,
          formatDateTimeId(q.created_at),
        ]}
        emptyTitle="Bank Soal masih kosong"
        emptyDescription="Mulai dengan menambahkan soal pilihan ganda, PG kompleks, benar/salah, isian singkat, menjodohkan, atau esai."
      />

      {/* Detail Soal Modal */}
      <QuestionDetailModal
        open={Boolean(detailTarget)}
        onOpenChange={(open) => !open && setDetailTarget(null)}
        question={detailTarget}
        onEdit={(q) => openEdit(q)}
        onDelete={(q) => setDeleteTarget(q)}
      />

      {/* Create / Edit Soal Modal */}
      <QuestionFormModal
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditing(null);
        }}
        editingQuestion={editing}
      />

      {/* Delete Confirmation Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Soal dari Bank Soal?</DialogTitle>
            <DialogDescription>
              Soal yang masih dipakai pada paket ujian tidak dapat dihapus. Tindakan ini tidak dapat
              dibatalkan.
            </DialogDescription>
          </DialogHeader>
          {deleteTarget && (
            <div className="mb-3 rounded bg-[var(--bg-page)] p-3 text-sm text-[var(--text-secondary)]">
              <Badge variant="info" className="mb-1.5">
                {QUESTION_TYPE_SHORT_LABELS[deleteTarget.question_type] ??
                  deleteTarget.question_type}
              </Badge>
              <p className="line-clamp-3">{stripHtmlText(deleteTarget.question_text)}</p>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Hapus Soal
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
