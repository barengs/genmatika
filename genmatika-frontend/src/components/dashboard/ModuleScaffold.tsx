import Link from "next/link";
import { ArrowRight, CheckCircle2, Layers } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface ModuleScaffoldProps {
  code: string;
  title: string;
  phase: string;
  description: string;
  capabilities: string[];
  endpoints: string[];
}

export function ModuleScaffold({
  code,
  title,
  phase,
  description,
  capabilities,
  endpoints,
}: ModuleScaffoldProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={`${code} — ${title}`}
        subtitle={description}
        breadcrumbs={[{ label: "GENMATIKA", href: "/dashboard" }, { label: code }]}
        actions={<Badge variant="orange">{phase}</Badge>}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#1688D4]" />
              Cakupan Fungsional Blueprint v2.1
            </CardTitle>
            <Badge variant="info">Siap Dikembangkan</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            {capabilities.map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-sm text-[var(--text-secondary)]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#159B79]" />
                <span>{item}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Kontrak Endpoint Backend Rust</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2 rounded-lg bg-[#0B2857] p-4 font-mono text-xs text-slate-200">
              {endpoints.map((ep) => (
                <div key={ep} className="truncate">
                  {ep}
                </div>
              ))}
            </div>
            <div className="pt-2">
              <Button variant="electric" size="sm" asChild>
                <Link href="/dashboard">
                  Kembali ke Dashboard
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
