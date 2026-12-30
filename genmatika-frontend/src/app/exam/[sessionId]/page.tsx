"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { CbtRunner } from "@/components/exam/CbtRunner";
import { PagePlaceholder } from "@/components/ui/page-placeholder";

export default function ExamSessionPage() {
  const params = useParams<{ sessionId: string }>();
  return (
    <Suspense
      fallback={
        <PagePlaceholder fullScreen variant="detail" title="Menyiapkan ruang ujian CBT..." />
      }
    >
      <CbtRunner sessionId={params.sessionId} />
    </Suspense>
  );
}
