"use client";

import { useAppSelector } from "@/store";
import { baseApi } from "@/store/api/baseApi";
import { SubmitPlaceholderOverlay } from "@/components/ui/page-placeholder";

const SILENT_MUTATIONS = new Set([
  "saveExamAnswer",
  "postCheatEvent",
  "updateLessonProgress",
  "postAiChat",
  "toggleArticleInteraction",
]);

const DEFAULT_SUBMIT_META = {
  title: "Memproses data...",
  description: "Mohon tunggu sebentar, sistem sedang menyimpan perubahan Anda.",
};

const MUTATION_LABELS: Record<string, { title: string; description: string }> = {
  login: {
    title: "Memverifikasi akun...",
    description: "Sedang memeriksa kredensial dan menyiapkan workspace Anda.",
  },
  register: {
    title: "Mendaftarkan akun baru...",
    description: "Sedang membuat profil pengguna di ekosistem GENMATIKA.",
  },
  logout: {
    title: "Mengakhiri sesi...",
    description: "Sedang keluar dengan aman dari akun Anda.",
  },
  createSchool: {
    title: "Menyimpan data sekolah...",
    description: "Sedang menambahkan sekolah mitra baru ke sistem.",
  },
  createSchoolClass: {
    title: "Membuat kelas baru...",
    description: "Sedang menyimpan kelas dan membuat kode gabung unik.",
  },
  importSchoolUsersCsv: {
    title: "Mengimpor data siswa & mentor...",
    description: "Sedang memvalidasi baris CSV dan menautkan akun ke sekolah.",
  },
  joinClassByCode: {
    title: "Memverifikasi kode kelas...",
    description: "Sedang menghubungkan akun Anda ke kelas tujuan.",
  },
  createNewsCategory: {
    title: "Menyimpan kategori berita...",
    description: "Sedang memperbarui daftar kategori pada CMS Berita.",
  },
  updateNewsCategory: {
    title: "Memperbarui kategori berita...",
    description: "Sedang menyimpan perubahan kategori berita.",
  },
  deleteNewsCategory: {
    title: "Menghapus kategori berita...",
    description: "Sedang memperbarui struktur kategori berita.",
  },
  uploadNewsThumbnail: {
    title: "Mengunggah & mengonversi gambar WebP...",
    description: "Sedang mengoptimalkan gambar thumbnail di server.",
  },
  createArticle: {
    title: "Menyimpan artikel berita...",
    description: "Sedang mempublikasikan atau menyimpan draf artikel Anda.",
  },
  updateArticle: {
    title: "Memperbarui artikel berita...",
    description: "Sedang menyimpan perubahan konten dan metadata artikel.",
  },
  deleteArticle: {
    title: "Menghapus artikel berita...",
    description: "Sedang menghapus artikel dari CMS Berita.",
  },
  moderateNewsComment: {
    title: "Memperbarui status komentar...",
    description: "Sedang menyimpan keputusan moderasi komentar.",
  },
  deleteNewsComment: {
    title: "Menghapus komentar...",
    description: "Sedang menghapus komentar dari artikel berita.",
  },
  addArticleComment: {
    title: "Mengirim komentar...",
    description: "Sedang menambahkan tanggapan Anda ke diskusi artikel.",
  },
  createEvent: {
    title: "Menyimpan agenda kegiatan...",
    description: "Sedang menambahkan jadwal kegiatan ke portal.",
  },
  deleteEvent: {
    title: "Menghapus agenda kegiatan...",
    description: "Sedang memperbarui daftar agenda kegiatan.",
  },
  createCourse: {
    title: "Membuat kursus baru...",
    description: "Sedang menyimpan metadata kursus ke katalog belajar.",
  },
  updateCourse: {
    title: "Memperbarui kursus...",
    description: "Sedang menyimpan perubahan metadata dan status kursus.",
  },
  deleteCourse: {
    title: "Mengarsipkan kursus...",
    description: "Sedang menghapus kursus dari katalog aktif.",
  },
  createModule: {
    title: "Menyimpan modul belajar...",
    description: "Sedang menambahkan modul ke struktur kurikulum.",
  },
  updateModule: {
    title: "Memperbarui modul belajar...",
    description: "Sedang menyimpan perubahan informasi modul.",
  },
  deleteModule: {
    title: "Menghapus modul belajar...",
    description: "Sedang menghapus modul beserta seluruh materinya.",
  },
  createLesson: {
    title: "Menyimpan materi pelajaran...",
    description: "Sedang menambahkan materi ke dalam modul.",
  },
  updateLesson: {
    title: "Memperbarui materi pelajaran...",
    description: "Sedang menyimpan perubahan konten dan metadata materi.",
  },
  deleteLesson: {
    title: "Menghapus materi pelajaran...",
    description: "Sedang menghapus materi dari modul.",
  },
  createAssignment: {
    title: "Menyimpan tugas proyek...",
    description: "Sedang menambahkan tugas dan rubrik penilaian berbobot.",
  },
  updateAssignment: {
    title: "Memperbarui tugas proyek...",
    description: "Sedang menyimpan perubahan instruksi dan rubrik tugas.",
  },
  deleteAssignment: {
    title: "Menghapus tugas proyek...",
    description: "Sedang menghapus tugas dari kursus.",
  },
  createQuiz: {
    title: "Menyimpan kuis dasar...",
    description: "Sedang menambahkan kuis dan daftar pertanyaan.",
  },
  updateQuiz: {
    title: "Memperbarui kuis dasar...",
    description: "Sedang menyimpan perubahan kuis dan kunci jawaban.",
  },
  deleteQuiz: {
    title: "Menghapus kuis dasar...",
    description: "Sedang menghapus kuis dari kursus.",
  },
  enrollCourse: {
    title: "Mendaftarkan ke kursus...",
    description: "Sedang menyiapkan akses materi pembelajaran Anda.",
  },
  createDiscussion: {
    title: "Mengirim diskusi...",
    description: "Sedang memposting pesan ke forum pembelajaran.",
  },
  submitAssignment: {
    title: "Mengumpulkan tugas...",
    description: "Sedang mengirim jawaban tugas Anda untuk dinilai.",
  },
  gradeSubmission: {
    title: "Menyimpan penilaian tugas...",
    description: "Sedang mencatat skor dan umpan balik mentor.",
  },
  submitQuiz: {
    title: "Mengirim jawaban kuis...",
    description: "Sedang menilai hasil kuis modul Anda.",
  },
  createQuestion: {
    title: "Menyimpan soal baru...",
    description: "Sedang menambahkan butir soal ke Bank Soal CBT.",
  },
  updateQuestion: {
    title: "Memperbarui soal...",
    description: "Sedang menyimpan perubahan butir soal CBT.",
  },
  deleteQuestion: {
    title: "Menghapus soal...",
    description: "Sedang menghapus butir soal dari Bank Soal CBT.",
  },
  createExam: {
    title: "Membuat paket ujian...",
    description: "Sedang menyimpan konfigurasi ujian CBT.",
  },
  updateExam: {
    title: "Memperbarui paket ujian...",
    description: "Sedang menyimpan perubahan konfigurasi ujian CBT.",
  },
  startExam: {
    title: "Menyiapkan ruang ujian CBT...",
    description: "Sedang membuat sesi ujian dan memuat daftar soal.",
  },
  submitExamSession: {
    title: "Mengumpulkan ujian CBT...",
    description: "Sedang memproses akhir sesi dan menghitung hasil ujian.",
  },
  gradeExamSession: {
    title: "Menyimpan nilai ujian...",
    description: "Sedang memperbarui hasil penilaian sesi CBT.",
  },
  issueCertificate: {
    title: "Menerbitkan e-sertifikat...",
    description: "Sedang membuat nomor sertifikat dan QR verifikasi unik.",
  },
  revokeCertificate: {
    title: "Mencabut e-sertifikat...",
    description: "Sedang memperbarui status validitas sertifikat.",
  },
  startAssessment: {
    title: "Memulai asesmen karier...",
    description: "Sedang menyiapkan instrumen dan daftar pertanyaan.",
  },
  submitAssessment: {
    title: "Memproses hasil asesmen...",
    description: "Sedang menghitung profil minat dan rekomendasi karier.",
  },
  reviewCareerResult: {
    title: "Menyimpan tinjauan konselor...",
    description: "Sedang memperbarui catatan tinjauan karier peserta.",
  },
  upsertCareerReference: {
    title: "Menyimpan referensi karier...",
    description: "Sedang memperbarui basis data referensi profesi.",
  },
  upsertMyAlumniProfile: {
    title: "Menyimpan profil alumni...",
    description: "Sedang memperbarui informasi karier dan biodata Anda.",
  },
  setAlumniVisibility: {
    title: "Memperbarui privasi profil...",
    description: "Sedang menyimpan pengaturan visibilitas direktori alumni.",
  },
  createPortfolio: {
    title: "Menyimpan portofolio...",
    description: "Sedang menambahkan karya baru ke profil alumni Anda.",
  },
  updatePortfolio: {
    title: "Memperbarui portofolio...",
    description: "Sedang menyimpan perubahan karya portofolio.",
  },
  deletePortfolio: {
    title: "Menghapus portofolio...",
    description: "Sedang menghapus karya dari profil alumni.",
  },
  recordConsent: {
    title: "Menyimpan persetujuan privasi...",
    description: "Sedang mencatat persetujuan pengelolaan data (UU PDP).",
  },
  createJob: {
    title: "Mempublikasikan lowongan...",
    description: "Sedang menambahkan informasi peluang kerja baru.",
  },
  updateJob: {
    title: "Memperbarui lowongan...",
    description: "Sedang menyimpan perubahan detail lowongan kerja.",
  },
  applyToJob: {
    title: "Mengirim lamaran kerja...",
    description: "Sedang menyampaikan profil dan lamaran Anda ke rekruter.",
  },
  updateApplicationStatus: {
    title: "Memperbarui status lamaran...",
    description: "Sedang menyimpan tahapan seleksi pelamar.",
  },
  createQuote: {
    title: "Menyimpan kutipan inspirasi...",
    description: "Sedang menambahkan kutipan ke kanal inspirasi.",
  },
  updateQuote: {
    title: "Memperbarui kutipan...",
    description: "Sedang menyimpan perubahan kutipan inspirasi.",
  },
  createStory: {
    title: "Menyimpan kisah sukses...",
    description: "Sedang menambahkan cerita inspiratif ke sistem.",
  },
  updateStory: {
    title: "Memperbarui kisah sukses...",
    description: "Sedang menyimpan perubahan cerita inspiratif.",
  },
  createChallenge: {
    title: "Menyimpan tantangan mingguan...",
    description: "Sedang menambahkan tantangan baru bagi peserta.",
  },
  updateChallenge: {
    title: "Memperbarui tantangan...",
    description: "Sedang menyimpan perubahan tantangan mingguan.",
  },
  createReflection: {
    title: "Menyimpan jurnal refleksi...",
    description: "Sedang mencatat refleksi dan memperbarui poin Anda.",
  },
  createReport: {
    title: "Mengirim laporan konten...",
    description: "Sedang meneruskan laporan Anda ke tim moderator.",
  },
  resolveReport: {
    title: "Menyelesaikan laporan...",
    description: "Sedang menyimpan keputusan moderasi laporan konten.",
  },
  reindexKnowledge: {
    title: "Mengindeks ulang materi kursus...",
    description: "Sedang memperbarui basis pengetahuan RAG GEN-Bot.",
  },
  interpretCareerWithAi: {
    title: "Menyusun interpretasi AI...",
    description: "Sedang menganalisis hasil asesmen karier dengan GEN-Bot.",
  },
  assistContentWithAi: {
    title: "Membuat draf konten AI...",
    description: "Sedang menyiapkan saran teks inspirasi dari GEN-Bot.",
  },
  createEssayDraft: {
    title: "Membuat draf penilaian AI...",
    description: "Sedang menyiapkan evaluasi awal jawaban esai.",
  },
  reviewEssayDraft: {
    title: "Menyimpan nilai final esai...",
    description: "Sedang mencatat keputusan dan umpan balik mentor.",
  },
  updateRoleMatrix: {
    title: "Menyimpan matrix RBAC...",
    description: "Sedang memperbarui izin CRUD menu untuk peran terkait.",
  },
  createRbacRole: {
    title: "Membuat peran baru...",
    description: "Sedang menambahkan definisi peran RBAC ke database.",
  },
  updateRbacRole: {
    title: "Memperbarui peran...",
    description: "Sedang menyimpan perubahan informasi peran RBAC.",
  },
  deleteRbacRole: {
    title: "Menghapus peran...",
    description: "Sedang menghapus peran dari konfigurasi RBAC.",
  },
  createRbacMenu: {
    title: "Menyimpan menu baru...",
    description: "Sedang menambahkan navigasi menu ke database RBAC.",
  },
  updateRbacMenu: {
    title: "Memperbarui menu...",
    description: "Sedang menyimpan perubahan navigasi menu RBAC.",
  },
  deleteRbacMenu: {
    title: "Menghapus menu...",
    description: "Sedang menghapus menu dari konfigurasi RBAC.",
  },
  updateUserRoles: {
    title: "Memperbarui peran pengguna...",
    description: "Sedang menyimpan penugasan akses pengguna.",
  },
};

export function GlobalActivityPlaceholder() {
  const hasPendingQuery = useAppSelector((s) =>
    Object.values(s[baseApi.reducerPath].queries).some((q) => q?.status === "pending"),
  );

  const activeMutationEndpoint = useAppSelector((s) => {
    const entries = Object.values(s[baseApi.reducerPath].mutations);
    for (const item of entries) {
      if (
        item?.status === "pending" &&
        item.endpointName &&
        !SILENT_MUTATIONS.has(item.endpointName)
      ) {
        return item.endpointName;
      }
    }
    return null;
  });

  const manualSubmitLabel = useAppSelector((s) => s.ui.pendingSubmitLabel);

  const showSubmitOverlay = Boolean(activeMutationEndpoint || manualSubmitLabel);
  const showTopBar = hasPendingQuery || showSubmitOverlay;

  const meta = activeMutationEndpoint
    ? (MUTATION_LABELS[activeMutationEndpoint] ?? DEFAULT_SUBMIT_META)
    : DEFAULT_SUBMIT_META;

  const overlayTitle = manualSubmitLabel || meta.title;
  const overlayDescription = manualSubmitLabel
    ? "Mohon tunggu sebentar, halaman sedang disiapkan."
    : meta.description;

  return (
    <>
      {showTopBar && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 right-0 left-0 z-[90] h-[3px] overflow-hidden bg-slate-200/60 dark:bg-slate-800/60"
        >
          <div className="genmatika-progress-bar" />
        </div>
      )}
      <SubmitPlaceholderOverlay
        open={showSubmitOverlay}
        title={overlayTitle}
        description={overlayDescription}
      />
    </>
  );
}
