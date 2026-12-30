"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable } from "@/components/data-table/DataTable";
import { CourseFormModal } from "@/components/learning/CourseFormModal";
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
  useDeleteCourseMutation,
  useEnrollCourseMutation,
  useGetCourseCategoriesQuery,
  useGetCoursesQuery,
} from "@/store/api/baseApi";
import { useAppSelector } from "@/store";
import type { CourseListItem } from "@/lib/types";
import { stripHtmlText } from "@/lib/html-content";
import { notify } from "@/lib/notify";
import { getApiErrorMessage } from "@/lib/api-error";

export default function LearningCatalogPage() {
  const router = useRouter();
  const pathname = usePathname();
  const wsPrefix = pathname.startsWith("/admin")
    ? "/admin"
    : pathname.startsWith("/school")
      ? "/school"
      : pathname.startsWith("/portal")
        ? "/portal"
        : "";
  const user = useAppSelector((s) => s.auth.user);
  const canManageCourses =
    (user?.roles.some((r) => ["super_admin", "admin", "course_manager"].includes(r)) ?? false) &&
    wsPrefix !== "/portal";

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("all");
  const [category, setCategory] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseListItem | null>(null);
  const [deletingCourse, setDeletingCourse] = useState<CourseListItem | null>(null);

  const { data: catRes } = useGetCourseCategoriesQuery();
  const {
    data: coursesRes,
    isLoading,
    isFetching,
    isError,
    error: coursesError,
    refetch,
  } = useGetCoursesQuery({
    page,
    per_page: 10,
    search,
    level,
    category,
    status: canManageCourses && statusFilter !== "all" ? statusFilter : undefined,
  });

  useEffect(() => {
    if (isError) {
      notify.error(
        getApiErrorMessage(coursesError, "Gagal memuat katalog course. Silakan coba muat ulang."),
      );
    }
  }, [isError, coursesError]);

  const [enrollCourse, { isLoading: isEnrolling }] = useEnrollCourseMutation();
  const [deleteCourse, { isLoading: isDeleting }] = useDeleteCourseMutation();

  const categories = catRes?.data ?? [];
  const courses = coursesRes?.data ?? [];

  const handleEnroll = useCallback(
    async (courseId: string, slug: string) => {
      try {
        await enrollCourse(courseId).unwrap();
        notify.success("Berhasil mendaftar ke course! Selamat belajar.");
        router.push(`${wsPrefix}/learning/${slug}`);
      } catch (err: unknown) {
        notify.error(getApiErrorMessage(err, "Gagal mendaftar ke course. Silakan coba lagi."));
      }
    },
    [enrollCourse, router, wsPrefix],
  );

  const handleConfirmDelete = async () => {
    if (!deletingCourse) return;
    try {
      await deleteCourse(deletingCourse.id).unwrap();
      notify.success(`Course "${deletingCourse.title}" berhasil diarsipkan.`);
      setDeletingCourse(null);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal mengarsipkan course. Silakan coba lagi."));
    }
  };

  const headerMeta =
    wsPrefix === "/admin"
      ? {
          title: "Studio Kurikulum (GM-LEARN)",
          breadcrumbs: [
            { label: "Backoffice", href: "/admin" },
            { label: "Studio Kurikulum" },
          ],
        }
      : wsPrefix === "/school"
        ? {
            title: "Kurikulum & LMS Sekolah (GM-LEARN)",
            breadcrumbs: [
              { label: "Workspace Sekolah", href: "/school" },
              { label: "Kurikulum & LMS" },
            ],
          }
        : wsPrefix === "/portal"
          ? {
              title: "Kursus & Materi (GM-LEARN)",
              breadcrumbs: [
                { label: "Portal Peserta", href: "/portal" },
                { label: "Kursus & Materi" },
              ],
            }
          : {
              title: "GM-LEARN — Katalog Course & LMS",
              breadcrumbs: [
                { label: "GENMATIKA", href: "/dashboard" },
                { label: "GM-LEARN" },
              ],
            };

  const columns = useMemo<ColumnDef<CourseListItem, unknown>[]>(
    () => [
      {
        accessorKey: "title",
        header: "Course & Deskripsi",
        cell: ({ row }) => {
          const course = row.original;
          const plainDesc = stripHtmlText(course.description);
          return (
            <div className="min-w-[240px] max-w-md space-y-1">
              <div className="font-semibold text-[var(--text-primary)]">{course.title}</div>
              <p className="line-clamp-1 text-xs text-[var(--text-muted)]">
                {plainDesc ||
                  "Kurikulum berbasis proyek GENMATIKA untuk membangun kompetensi AI & TIK."}
              </p>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">/{course.slug}</div>
            </div>
          );
        },
      },
      {
        accessorKey: "category_name",
        header: "Kategori & Level",
        cell: ({ row }) => {
          const course = row.original;
          const levelVariant =
            course.level === "beginner"
              ? "success"
              : course.level === "intermediate"
                ? "orange"
                : "purple";
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="info">{course.category_name || "AI & TIK"}</Badge>
              <Badge variant={levelVariant} className="capitalize">
                {course.level}
              </Badge>
              {course.status !== "published" && (
                <Badge variant="warning" className="capitalize">
                  {course.status === "draft" ? "Draf" : course.status}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "modules_count",
        header: "Struktur & Durasi",
        cell: ({ row }) => {
          const course = row.original;
          return (
            <div className="space-y-1 whitespace-nowrap text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[#1688D4]" />
                <span>
                  {course.modules_count} modul • {course.lessons_count} materi
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                <Clock className="h-3.5 w-3.5" />
                <span>{course.duration_hours} jam</span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "enrolled_count",
        header: wsPrefix === "/admin" ? "Peserta" : "Peserta & Progres",
        cell: ({ row }) => {
          const course = row.original;
          return (
            <div className="space-y-1.5 whitespace-nowrap text-xs">
              <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                <Users className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>{course.enrolled_count} peserta</span>
              </div>
              {wsPrefix !== "/admin" && course.is_enrolled && (
                <div className="flex items-center gap-2">
                  <div className="h-1.5 w-28 overflow-hidden rounded-sm bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-sm bg-[#159B79] transition-all"
                      style={{ width: `${Math.min(100, course.progress_percentage)}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-[#159B79]">
                    {Math.round(course.progress_percentage)}%
                  </span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: "Aksi",
        enableSorting: false,
        cell: ({ row }) => {
          const course = row.original;
          if (canManageCourses) {
            return (
              <div
                className="flex items-center gap-1.5 whitespace-nowrap"
                onClick={(e) => e.stopPropagation()}
              >
                <Button variant="outline" size="sm" asChild>
                  <Link href={`${wsPrefix}/learning/${course.slug}`}>
                    <BookOpen className="h-3.5 w-3.5" /> Kelola
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title="Edit course"
                  onClick={() => {
                    setEditingCourse(course);
                    setFormOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title="Arsipkan course"
                  className="text-[#DC2626] hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/30"
                  onClick={() => setDeletingCourse(course)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          }

          if (course.is_enrolled) {
            return (
              <Button
                variant="electric"
                size="sm"
                className="whitespace-nowrap"
                asChild
                onClick={(e) => e.stopPropagation()}
              >
                <Link href={`${wsPrefix}/learning/${course.slug}`}>
                  {course.progress_percentage >= 100 ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Ulas
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" /> Lanjut
                    </>
                  )}
                </Link>
              </Button>
            );
          }

          return (
            <div
              className="flex items-center gap-1.5 whitespace-nowrap"
              onClick={(e) => e.stopPropagation()}
            >
              <Button
                variant="cta"
                size="sm"
                disabled={isEnrolling}
                onClick={() => void handleEnroll(course.id, course.slug)}
              >
                <GraduationCap className="h-3.5 w-3.5" />
                Daftar &amp; Mulai
              </Button>
              <Button variant="outline" size="sm" asChild title="Lihat detail course">
                <Link href={`${wsPrefix}/learning/${course.slug}`}>
                  <BookOpen className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          );
        },
      },
    ],
    [wsPrefix, canManageCourses, isEnrolling, handleEnroll],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={headerMeta.title}
        subtitle="Pembelajaran AI & TIK berbasis proyek dengan YouTube Player, editor materi visual WebP, tugas rubrik, dan forum Q&A."
        breadcrumbs={headerMeta.breadcrumbs}
        actions={
          canManageCourses && (
            <Button
              variant="cta"
              size="sm"
              onClick={() => {
                setEditingCourse(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Buat Course Baru
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        data={courses}
        meta={coursesRes?.meta}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        onRowClick={(row) => router.push(`${wsPrefix}/learning/${row.slug}`)}
        searchPlaceholder="Cari judul atau deskripsi course AI, Python, Data..."
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        filterLabel="Kategori"
        filterValue={category}
        onFilterChange={(val) => {
          setCategory(val);
          setPage(1);
        }}
        filterOptions={[
          { label: "Semua Kategori", value: "all" },
          ...categories.map((c) => ({ label: c.name, value: c.slug })),
        ]}
        toolbarExtra={
          <div className="flex flex-wrap items-center gap-2">
            {canManageCourses && (
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter status course"
                className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
              >
                <option value="all">Semua Status</option>
                <option value="published">Terbit</option>
                <option value="draft">Draf</option>
              </select>
            )}
            <select
              value={level}
              onChange={(e) => {
                setLevel(e.target.value);
                setPage(1);
              }}
              aria-label="Filter level course"
              className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="all">Semua Level</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Muat Ulang
            </Button>
          </div>
        }
        page={page}
        onPageChange={setPage}
        exportFilename="genmatika-studio-kurikulum.csv"
        exportHeaders={[
          "Judul",
          "Slug",
          "Kategori",
          "Level",
          "Status",
          "Modul",
          "Materi",
          "Durasi (Jam)",
          "Peserta",
        ]}
        exportRowMapper={(course) => [
          course.title,
          course.slug,
          course.category_name || "AI & TIK",
          course.level,
          course.status,
          course.modules_count,
          course.lessons_count,
          course.duration_hours,
          course.enrolled_count,
        ]}
        emptyTitle="Belum ada course"
        emptyDescription="Coba ubah filter pencarian atau buat course baru pada Studio Kurikulum."
      />

      <CourseFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingCourse={editingCourse}
        onSaved={(saved) => {
          if (!editingCourse) {
            router.push(`${wsPrefix}/learning/${saved.slug}`);
          }
        }}
      />

      <Dialog open={Boolean(deletingCourse)} onOpenChange={(open) => !open && setDeletingCourse(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Arsipkan Course?</DialogTitle>
            <DialogDescription>
              Course <strong>{deletingCourse?.title}</strong> akan diarsipkan dan tidak lagi tampil
              di katalog aktif maupun bagi peserta.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeletingCourse(null)}>
              Batal
            </Button>
            <Button variant="destructive" disabled={isDeleting} onClick={handleConfirmDelete}>
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Arsipkan Course
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
