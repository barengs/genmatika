"use client";

import { useParams } from "next/navigation";
import { ExamPackageFormPage } from "@/components/exam/ExamPackageFormPage";

export default function AdminEditExamPackagePage() {
  const params = useParams<{ id: string }>();
  return <ExamPackageFormPage key={params.id} examId={params.id} />;
}
