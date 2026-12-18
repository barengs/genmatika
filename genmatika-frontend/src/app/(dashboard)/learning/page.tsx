"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Loader2,
  Play,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  useCreateCourseMutation,
  useEnrollCourseMutation,
  useGetCourseCategoriesQuery,
  useGetCoursesQuery,
} from "@/store/api/baseApi";
import { useAppSelector } from "@/store";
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
    user?.roles.some((r) => ["super_admin", "admin", "course_manager"].includes(r)) ?? false;

  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("all");
  const [category, setCategory] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [courseLevel, setCourseLevel] = useState("beginner");
  const [durationHours, setDurationHours] = useState("10");

  const { data: catRes } = useGetCourseCategoriesQuery();
  const {
    data: coursesRes,
    isLoading,
    isError,
    error: coursesError,
    refetch,
  } = useGetCoursesQuery({
    page: 1,
    per_page: 24,
    search,
    level,
    category,
  });

  useEffect(() => {
    if (isError) {
      notify.error(
        getApiErrorMessage(coursesError, "Gagal memuat katalog course. Silakan coba muat ulang."),
      );
    }
  }, [isError, coursesError]);

  const [createCourse, { isLoading: isCreating }] = useCreateCourseMutation();
  const [enrollCourse, { isLoading: isEnrolling }] = useEnrollCourseMutation();

  const categories = catRes?.data ?? [];
  const courses = coursesRes?.data ?? [];

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      notify.warning("Judul course wajib diisi.");
      return;
    }
    try {
      const res = await createCourse({
        title: title.trim(),
        category_id: categoryId || undefined,
        description: description.trim(),
        level: courseLevel,
        duration_hours: Number(durationHours) || 8,
      }).unwrap();
      notify.success("Course baru berhasil dibuat!");
      setTitle("");
      setDescription("");
      setCreateOpen(false);
      router.push(`/learning/${res.data.slug}`);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal membuat course baru. Silakan coba lagi."));
    }
  };

  const handleEnroll = async (courseId: string, slug: string) => {
    try {
      await enrollCourse(courseId).unwrap();
      notify.success("Berhasil mendaftar ke course! Selamat belajar.");
      router.push(`/learning/${slug}`);
    } catch (err: unknown) {
      notify.error(getApiErrorMessage(err, "Gagal mendaftar ke course. Silakan coba lagi."));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="GM-LEARN — Katalog Course & LMS"
        subtitle="Pembelajaran AI & TIK berbasis proyek dengan YouTube Player, pelacakan progres, tugas rubrik, dan forum Q&A."
        breadcrumbs={[{ label: "GENMATIKA", href: "/dashboard" }, { label: "GM-LEARN" }]}
        actions={
          canManageCourses && (
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button variant="cta" size="sm">
                  <Plus className="h-4 w-4" />
                  Buat Course Baru
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Buat Course GENMATIKA Baru</DialogTitle>
                  <DialogDescription>
                    Setelah course dibuat, Anda dapat langsung menambahkan modul & lesson (YouTube, PDF, Artikel, Live Link).
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateCourse} className="space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Judul Course</label>
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Contoh: Generative AI untuk Pengembangan Web"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Kategori</label>
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                      >
                        <option value="">Pilih Kategori</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Tingkat</label>
                      <select
                        value={courseLevel}
                        onChange={(e) => setCourseLevel(e.target.value)}
                        className="flex h-10 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm"
                      >
                        <option value="beginner">Pemula (Beginner)</option>
                        <option value="intermediate">Menengah (Intermediate)</option>
                        <option value="advanced">Mahir (Advanced)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Durasi (Jam)</label>
                    <Input
                      type="number"
                      min={1}
                      value={durationHours}
                      onChange={(e) => setDurationHours(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Deskripsi Singkat</label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Batal</Button>
                    <Button type="submit" variant="cta" disabled={isCreating}>
                      {isCreating && <Loader2 className="h-4 w-4 animate-spin" />}
                      Simpan & Kelola Kurikulum
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          )
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari topik course AI, Python, Data..."
            className="pl-9"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
        >
          <option value="all">Semua Kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>{c.name}</option>
          ))}
        </select>
        <select
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className="h-10 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-sm text-[var(--text-primary)]"
        >
          <option value="all">Semua Level</option>
          <option value="beginner">Beginner</option>
          <option value="intermediate">Intermediate</option>
          <option value="advanced">Advanced</option>
        </select>
      </div>

      {/* Course Cards Grid */}
      {isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="space-y-3 p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-9 w-full" />
            </Card>
          ))}
        </div>
      ) : isError ? (
        <Card className="flex items-center justify-between gap-4 p-5 text-sm text-[#DC2626]">
          <span>
            {getApiErrorMessage(coursesError, "Gagal memuat katalog course. Silakan coba muat ulang.")}
          </span>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Muat Ulang
          </Button>
        </Card>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <Card key={course.id} className="flex flex-col justify-between overflow-hidden">
              <div>
                <div className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="info">{course.category_name || "AI & TIK"}</Badge>
                    <Badge
                      variant={
                        course.level === "beginner"
                          ? "success"
                          : course.level === "intermediate"
                            ? "orange"
                            : "purple"
                      }
                      className="capitalize"
                    >
                      {course.level}
                    </Badge>
                  </div>

                  <Link
                    href={`${wsPrefix}/learning/${course.slug}`}
                    className="mt-3 block text-base font-bold text-[var(--text-primary)] hover:text-[#1688D4]"
                  >
                    {course.title}
                  </Link>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                    {course.description ||
                      "Kurikulum berbasis proyek GENMATIKA untuk membangun kompetensi AI & TIK."}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-[#1688D4]" />
                      {course.modules_count} modul • {course.lessons_count} materi
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {course.duration_hours} jam
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {course.enrolled_count}
                    </span>
                  </div>

                  {course.is_enrolled && (
                    <div className="mt-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-secondary)]">Progres Belajar</span>
                        <span className="font-bold text-[#159B79]">
                          {Math.round(course.progress_percentage)}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-sm bg-[#159B79] transition-all"
                          style={{ width: `${Math.min(100, course.progress_percentage)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] bg-slate-50/60 px-5 py-3.5 dark:bg-slate-900/30">
                {course.is_enrolled ? (
                  <Button variant="electric" size="sm" className="w-full" asChild>
                    <Link href={`${wsPrefix}/learning/${course.slug}`}>
                      {course.progress_percentage >= 100 ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" /> Ulas Materi (Selesai)
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 fill-current" /> Lanjut Belajar
                        </>
                      )}
                    </Link>
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button
                      variant="cta"
                      size="sm"
                      className="flex-1"
                      disabled={isEnrolling}
                      onClick={() => handleEnroll(course.id, course.slug)}
                    >
                      <GraduationCap className="h-4 w-4" />
                      Daftar & Mulai
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`${wsPrefix}/learning/${course.slug}`}>
                        <BookOpen className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
