import { ModuleScaffold } from "@/components/dashboard/ModuleScaffold";

export default function InspireModulePage() {
  return (
    <ModuleScaffold
      code="GM-INSPIRE"
      title="Inspiration & Gamification Hub"
      phase="Fase 3"
      description="Daily quote carousel, kisah sukses video YouTube, tantangan mingguan, jurnal refleksi, dan sistem badge sehat."
      capabilities={[
        "Daily Quote Carousel dengan kartu grafis siap bagikan.",
        "Kisah Sukses (Success Stories) alumni & praktisi TIK/AI dengan embed YouTube terpublikasi.",
        "Tantangan mingguan & jurnal refleksi diri peserta.",
        "Gamifikasi sehat: poin aktivitas, lencana pencapaian (badges), dan moderasi laporan konten.",
      ]}
      endpoints={[
        "GET  /api/v1/inspire/quotes/daily",
        "GET  /api/v1/inspire/stories",
        "POST /api/v1/inspire/reflections",
        "GET  /api/v1/users/me/achievements",
      ]}
    />
  );
}
