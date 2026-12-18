import { ModuleScaffold } from "@/components/dashboard/ModuleScaffold";

export default function CareerModulePage() {
  return (
    <ModuleScaffold
      code="GM-CAREER"
      title="Dual-Track Talent Journey"
      phase="Fase 3"
      description="Asesmen minat & potensi privat untuk siswa serta Alumni Showcase opt-in, Portofolio, dan Job Board."
      capabilities={[
        "Sub-Modul 1 (Privat): Instrumen RIASEC & literasi AI/digital, radar chart TanStack Charts, dan tinjauan Career Advisor.",
        "Sub-Modul 2 (Opt-In): Direktori profil alumni terverifikasi, portofolio proyek digital, dan Talent Search recruiter.",
        "Papan Lowongan Kerja & Magang (Job Board) dengan fitur lamar langsung memakai profil GENMATIKA.",
        "Gerbang privasi ketat sesuai UU PDP: default is_public_profile = false sampai alumni melakukan opt-in.",
      ]}
      endpoints={[
        "POST /api/v1/career/assessments/{type}/start",
        "POST /api/v1/career/sessions/{id}/submit",
        "PUT  /api/v1/alumni/profile",
        "GET  /api/v1/talent",
        "GET  /api/v1/jobs",
      ]}
    />
  );
}
