"use client";

import { useParams } from "next/navigation";
import { ExamPackageDetailPage } from "@/components/exam/ExamPackageDetailPage";

export default function AdminExamPackageDetailPage() {
  const params = useParams<{ id: string }>();
  return <ExamPackageDetailPage key={params.id} examId={params.id} />;
}
