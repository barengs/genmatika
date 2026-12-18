"use client";

import { useParams } from "next/navigation";
import { CbtRunner } from "@/components/exam/CbtRunner";

export default function ExamSessionPage() {
  const params = useParams<{ sessionId: string }>();
  return <CbtRunner sessionId={params.sessionId} />;
}
