"use client";

import { Building2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PagePlaceholder } from "@/components/ui/page-placeholder";
import { pickActiveSchool } from "@/components/schools/SchoolClassesAndStudentsView";
import { SchoolMembersView } from "@/components/schools/SchoolMembersView";
import { useAppDispatch, useAppSelector } from "@/store";
import { useGetSchoolsQuery } from "@/store/api/baseApi";
import { setActiveSchoolId } from "@/store/slices/uiSlice";

export default function SchoolMembersPage() {
  const dispatch = useAppDispatch();
  const activeSchoolId = useAppSelector((s) => s.ui.activeSchoolId);
  const { data: schoolsRes, isLoading } = useGetSchoolsQuery({ per_page: 50 });

  const schools = schoolsRes?.data ?? [];
  const activeSchool = pickActiveSchool(schools, activeSchoolId);

  if (isLoading && !activeSchool) {
    return <PagePlaceholder variant="table" title="Memuat daftar anggota sekolah..." />;
  }

  if (!activeSchool) {
    return (
      <Card className="p-8 text-center">
        <Building2 className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
        <h2 className="mt-3 text-base font-bold text-[var(--text-primary)]">
          Belum Ada Sekolah Terafiliasi
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Akun Anda belum terhubung dengan sekolah mitra mana pun. Silakan hubungi pengelola pusat
          GENMATIKA untuk mengaktifkan akses sekolah.
        </p>
      </Card>
    );
  }

  return (
    <SchoolMembersView
      key={activeSchool.id}
      schoolId={activeSchool.id}
      availableSchools={schools}
      onSelectSchoolId={(id) => dispatch(setActiveSchoolId(id))}
    />
  );
}
