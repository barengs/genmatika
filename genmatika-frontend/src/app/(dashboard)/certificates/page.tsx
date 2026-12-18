"use client";

import { Award, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { CertificatesPanel } from "@/components/exam/CertificatesPanel";
import { canManageCertificates } from "@/components/exam/examUtils";
import { useAppSelector } from "@/store";

export default function CertificatesPage() {
  const user = useAppSelector((s) => s.auth.user);
  const canManage = canManageCertificates(user);

  return (
    <div>
      <PageHeader
        title="E-Sertifikat Kompetensi"
        subtitle={
          canManage
            ? "Kelola seluruh e-sertifikat peserta, terbitkan manual, cabut sertifikat, dan pantau verifikasi publik ber-QR Code."
            : "Unduh e-sertifikat kompetensi Anda yang dilengkapi PDF resmi dan QR verifikasi publik."
        }
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "E-Sertifikat" }]}
        actions={
          canManage ? (
            <Badge variant="success" className="gap-1.5 px-3 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5" /> Mode Pengelola
            </Badge>
          ) : (
            <Badge variant="info" className="gap-1.5 px-3 py-1.5">
              <Award className="h-3.5 w-3.5" /> Sertifikat Saya
            </Badge>
          )
        }
      />
      <CertificatesPanel canManage={canManage} />
    </div>
  );
}
