"use client";

import { useParams } from "next/navigation";
import { SchoolClassesAndStudentsView } from "@/components/schools/SchoolClassesAndStudentsView";

export default function SchoolDetailPage() {
  const params = useParams<{ id: string }>();
  return <SchoolClassesAndStudentsView schoolId={params.id} mode="detail" />;
}
