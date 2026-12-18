use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement};
use serde_json::json;
use uuid::Uuid;

use crate::error::AppResult;

static PHASE3_SEED_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn json_text(v: &serde_json::Value) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "[]".to_string())
}

type ItemSeed = (&'static str, bool);
type DimensionSeed = (&'static str, &'static str, &'static str, &'static [ItemSeed]);

pub async fn seed_phase3_data(db: &DatabaseConnection) -> AppResult<()> {
    let _guard = PHASE3_SEED_LOCK.lock().await;
    seed_assessments(db).await?;
    seed_career_references(db).await?;
    seed_alumni_showcase(db).await?;
    seed_jobs(db).await?;
    seed_inspire(db).await?;
    Ok(())
}

async fn seed_assessments(db: &DatabaseConnection) -> AppResult<()> {
    let riasec_dims: &[DimensionSeed] = &[
        (
            "R",
            "Realistic — Praktis & Teknis",
            "Minat bekerja dengan objek nyata, perangkat, dan keterampilan praktis.",
            &[
                (
                    "Saya menikmati kegiatan memperbaiki perangkat, merakit objek, atau bekerja dengan alat praktis.",
                    false,
                ),
                (
                    "Saya merasa cepat bosan ketika harus bekerja langsung dengan peralatan atau objek nyata.",
                    true,
                ),
            ],
        ),
        (
            "I",
            "Investigative — Analitis & Riset",
            "Minat meneliti, menganalisis data, dan memecahkan masalah kompleks.",
            &[
                (
                    "Saya menikmati menganalisis masalah, meneliti data, dan mencari pola.",
                    false,
                ),
                (
                    "Saya cenderung menghindari kegiatan riset atau eksperimen yang membutuhkan analisis mendalam.",
                    true,
                ),
            ],
        ),
        (
            "A",
            "Artistic — Kreatif & Ekspresif",
            "Minat menciptakan karya orisinal seperti desain, tulisan, dan konten digital.",
            &[
                (
                    "Saya senang membuat karya kreatif seperti desain, tulisan, atau konten digital.",
                    false,
                ),
                (
                    "Saya lebih suka mengikuti prosedur baku daripada mengekspresikan ide kreatif.",
                    true,
                ),
            ],
        ),
        (
            "S",
            "Social — Sosial & Kolaboratif",
            "Minat membantu, mengajar, dan berkolaborasi dengan orang lain.",
            &[
                (
                    "Saya senang membantu orang lain belajar dan bekerja sama dalam tim.",
                    false,
                ),
                (
                    "Saya merasa kurang nyaman ketika harus menjelaskan sesuatu kepada orang lain.",
                    true,
                ),
            ],
        ),
        (
            "E",
            "Enterprising — Wirausaha & Kepemimpinan",
            "Minat memimpin, bernegosiasi, dan mengembangkan peluang usaha.",
            &[
                (
                    "Saya tertarik memimpin proyek, bernegosiasi, dan mengembangkan usaha.",
                    false,
                ),
                (
                    "Saya lebih memilih menghindari tanggung jawab memimpin kelompok atau mengambil keputusan.",
                    true,
                ),
            ],
        ),
        (
            "C",
            "Conventional — Terstruktur & Data",
            "Minat mengelola data, jadwal, dan prosedur secara teliti dan teratur.",
            &[
                (
                    "Saya teliti dalam mengelola data, jadwal, dan prosedur secara terstruktur.",
                    false,
                ),
                (
                    "Saya sering mengabaikan detail administrasi dan lebih suka bekerja tanpa aturan tertulis.",
                    true,
                ),
            ],
        ),
    ];

    let digital_dims: &[DimensionSeed] = &[
        (
            "digital_literacy",
            "Literasi Digital",
            "Kemampuan menemukan, menilai, dan mengelola informasi digital.",
            &[
                (
                    "Saya mampu mencari, menilai, dan mengelola informasi digital secara efektif.",
                    false,
                ),
                (
                    "Saya kesulitan membedakan sumber informasi digital yang kredibel dan tidak.",
                    true,
                ),
            ],
        ),
        (
            "ai_literacy",
            "Literasi AI",
            "Pemahaman konsep dasar AI dan penggunaannya secara produktif.",
            &[
                (
                    "Saya memahami cara kerja dasar AI generatif dan batas kemampuannya.",
                    false,
                ),
                (
                    "Saya tidak tertarik mempelajari konsep dan penggunaan kecerdasan artifisial.",
                    true,
                ),
            ],
        ),
        (
            "digital_ethics",
            "Etika & Keamanan Digital",
            "Kesadaran privasi, hak cipta, dan etika bermedia digital.",
            &[
                (
                    "Saya mempertimbangkan privasi, hak cipta, dan etika saat menggunakan konten digital.",
                    false,
                ),
                (
                    "Saya menganggap etika digital tidak penting selama pekerjaan selesai cepat.",
                    true,
                ),
            ],
        ),
        (
            "digital_creativity",
            "Kreativitas Digital",
            "Kemampuan memanfaatkan teknologi untuk menciptakan solusi baru.",
            &[
                (
                    "Saya memanfaatkan teknologi digital untuk menciptakan solusi atau karya baru.",
                    false,
                ),
                (
                    "Saya hanya memakai teknologi yang ada tanpa pernah mencoba berkreasi dengannya.",
                    true,
                ),
            ],
        ),
    ];

    let learning_dims: &[DimensionSeed] = &[
        (
            "visual",
            "Visual",
            "Preferensi belajar melalui gambar, diagram, dan visualisasi.",
            &[
                (
                    "Saya lebih mudah memahami materi melalui diagram, video, dan visualisasi.",
                    false,
                ),
                (
                    "Saya sulit memahami informasi yang disajikan dalam bentuk gambar atau grafik.",
                    true,
                ),
            ],
        ),
        (
            "auditory",
            "Auditif",
            "Preferensi belajar melalui penjelasan lisan dan diskusi.",
            &[
                (
                    "Saya lebih mudah mengingat materi yang dijelaskan melalui diskusi atau audio.",
                    false,
                ),
                (
                    "Saya cenderung membutuhkan penjelasan tertulis dibandingkan mendengarkan penjelasan.",
                    true,
                ),
            ],
        ),
        (
            "kinesthetic",
            "Kinestetik",
            "Preferensi belajar melalui praktik dan pengalaman langsung.",
            &[
                (
                    "Saya belajar paling efektif dengan langsung mempraktikkan dan mencoba sendiri.",
                    false,
                ),
                (
                    "Saya lebih suka hanya membaca teori tanpa melakukan praktik langsung.",
                    true,
                ),
            ],
        ),
        (
            "reading_writing",
            "Membaca & Menulis",
            "Preferensi belajar melalui teks dan rangkuman tertulis.",
            &[
                (
                    "Saya belajar efektif dengan membaca dan menuliskan rangkuman materi.",
                    false,
                ),
                (
                    "Saya jarang membuat catatan atau rangkuman ketika mempelajari hal baru.",
                    true,
                ),
            ],
        ),
    ];

    let aspiration_dims: &[DimensionSeed] = &[
        (
            "higher_education",
            "Pendidikan Tinggi",
            "Aspirasi melanjutkan studi ke perguruan tinggi atau profesi bersertifikat.",
            &[
                (
                    "Saya berencana melanjutkan pendidikan ke perguruan tinggi atau profesi bersertifikat.",
                    false,
                ),
                (
                    "Saya tidak memiliki rencana untuk melanjutkan pendidikan setelah lulus.",
                    true,
                ),
            ],
        ),
        (
            "vocational",
            "Vokasi & Keterampilan Kerja",
            "Aspirasi mengasah keterampilan praktis yang langsung dibutuhkan industri.",
            &[
                (
                    "Saya tertarik mengasah keterampilan vokasi yang langsung dibutuhkan dunia kerja.",
                    false,
                ),
                (
                    "Saya menganggap pelatihan keterampilan praktis tidak perlu.",
                    true,
                ),
            ],
        ),
        (
            "entrepreneurship",
            "Kewirausahaan",
            "Aspirasi membangun usaha atau bekerja mandiri.",
            &[
                (
                    "Saya ingin membangun usaha atau bekerja mandiri di bidang yang saya kuasai.",
                    false,
                ),
                (
                    "Saya tidak tertarik menciptakan peluang usaha sendiri.",
                    true,
                ),
            ],
        ),
        (
            "public_service",
            "Layanan Publik & Dampak Sosial",
            "Aspirasi berkarya untuk pendidikan, layanan publik, atau masyarakat luas.",
            &[
                (
                    "Saya terdorong untuk berkarya di bidang pendidikan, layanan publik, atau dampak sosial.",
                    false,
                ),
                (
                    "Saya tidak tertarik bekerja untuk kepentingan masyarakat luas.",
                    true,
                ),
            ],
        ),
    ];

    struct TypeSeed {
        code: &'static str,
        name: &'static str,
        description: &'static str,
        dims: &'static [DimensionSeed],
    }
    let types: Vec<TypeSeed> = vec![
        TypeSeed {
            code: "riasec",
            name: "Asesmen Minat Karier RIASEC",
            description:
                "Memetakan enam tipe minat karier (Realistic, Investigative, Artistic, Social, Enterprising, Conventional) sebagai dasar eksplorasi jurusan dan karier.",
            dims: riasec_dims,
        },
        TypeSeed {
            code: "digital_ai",
            name: "Asesmen Literasi Digital & AI",
            description:
                "Mengukur kesiapan literasi digital, literasi AI, etika digital, dan kreativitas digital pelajar.",
            dims: digital_dims,
        },
        TypeSeed {
            code: "learning_preferences",
            name: "Asesmen Preferensi Gaya Belajar",
            description:
                "Mengenali preferensi belajar visual, auditif, kinestetik, serta membaca dan menulis.",
            dims: learning_dims,
        },
        TypeSeed {
            code: "education_career_aspirations",
            name: "Asesmen Aspirasi Pendidikan & Karier",
            description:
                "Mengeksplorasi aspirasi pendidikan tinggi, vokasi, kewirausahaan, dan layanan publik.",
            dims: aspiration_dims,
        },
    ];

    for t in types {
        let type_id: Uuid = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO assessment_types (id, code, name, description, instrument_version, status)
                VALUES ($1, $2, $3, $4, 'v1.0', 'active')
                ON CONFLICT (code) DO UPDATE
                SET name = EXCLUDED.name, description = EXCLUDED.description,
                    instrument_version = EXCLUDED.instrument_version, status = 'active',
                    updated_at = NOW()
                RETURNING id
                "#,
                [
                    Uuid::now_v7().into(),
                    t.code.into(),
                    t.name.into(),
                    t.description.into(),
                ],
            ))
            .await?
            .ok_or_else(|| crate::error::AppError::Internal("Gagal seed assessment_types".to_string()))?
            .try_get("", "id")?;

        for (dim_idx, (code, name, desc, items)) in t.dims.iter().enumerate() {
            let dim_id: Uuid = db
                .query_one_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    r#"
                    INSERT INTO assessment_dimensions (id, assessment_type_id, code, name, description, order_index)
                    VALUES ($1, $2, $3, $4, $5, $6)
                    ON CONFLICT (assessment_type_id, code) DO UPDATE
                    SET name = EXCLUDED.name, description = EXCLUDED.description,
                        order_index = EXCLUDED.order_index
                    RETURNING id
                    "#,
                    [
                        Uuid::now_v7().into(),
                        type_id.into(),
                        (*code).into(),
                        (*name).into(),
                        (*desc).into(),
                        ((dim_idx + 1) as i32).into(),
                    ],
                ))
                .await?
                .ok_or_else(|| {
                    crate::error::AppError::Internal("Gagal seed assessment_dimensions".to_string())
                })?
                .try_get("", "id")?;

            let count_row = db
                .query_one_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "SELECT COUNT(*)::bigint AS cnt FROM assessment_items WHERE dimension_id = $1",
                    [dim_id.into()],
                ))
                .await?;
            let existing: i64 = count_row
                .and_then(|r| r.try_get::<i64>("", "cnt").ok())
                .unwrap_or(0);
            if existing == 0 {
                for (item_idx, (question, reverse)) in items.iter().enumerate() {
                    let config = json!({
                        "scale_min": 1,
                        "scale_max": 5,
                        "reverse": *reverse
                    });
                    db.execute_raw(Statement::from_sql_and_values(
                        DbBackend::Postgres,
                        r#"
                        INSERT INTO assessment_items (id, dimension_id, question_text, response_type, scoring_config, order_index)
                        VALUES ($1, $2, $3, 'scale_1_5', $4::jsonb, $5)
                        "#,
                        [
                            Uuid::now_v7().into(),
                            dim_id.into(),
                            (*question).into(),
                            json_text(&config).into(),
                            ((item_idx + 1) as i32).into(),
                        ],
                    ))
                    .await?;
                }
            }
        }
    }
    Ok(())
}

async fn seed_career_references(db: &DatabaseConnection) -> AppResult<()> {
    let refs: &[(&str, &str, &str, &[&str], &[&str], &str)] = &[
        (
            "major",
            "Teknik Informatika",
            "Mempelajari algoritma, rekayasa perangkat lunak, basis data, dan sistem cerdas untuk membangun solusi digital.",
            &["Python", "Algoritma", "Basis Data"],
            &["I", "R", "ai_literacy", "digital_literacy"],
            "Kurikulum Pendidikan Tinggi & Kerangka Kompetensi Digital GENMATIKA",
        ),
        (
            "major",
            "Teknik Elektro & Otomasi",
            "Menggabungkan elektronika, sistem kendali, dan pemrograman untuk perangkat keras serta otomasi industri.",
            &["Elektronika", "Python", "IoT"],
            &["R", "I", "kinesthetic"],
            "Kerangka Kualifikasi Nasional Indonesia (KKNI) Bidang Teknik",
        ),
        (
            "major",
            "Sistem Informasi & Bisnis Digital",
            "Menjembatani teknologi informasi dengan proses bisnis, analisis kebutuhan, dan manajemen proyek digital.",
            &["Data Analysis", "Manajemen Proyek", "Komunikasi"],
            &["C", "E", "S", "digital_literacy"],
            "Asosiasi Sistem Informasi Indonesia & Referensi Kurikulum GENMATIKA",
        ),
        (
            "major",
            "Data Science & Kecerdasan Artifisial",
            "Fokus pada statistika, pembelajaran mesin, dan pengolahan data untuk pengambilan keputusan berbasis bukti.",
            &["Python", "Data Analysis", "Statistik"],
            &["I", "C", "ai_literacy"],
            "Peta Okupasi Nasional Bidang Data & AI",
        ),
        (
            "major",
            "Desain Komunikasi Visual & UI/UX",
            "Mengembangkan kemampuan visual, perancangan antarmuka, dan komunikasi pesan melalui media digital.",
            &["Desain", "UI/UX", "Komunikasi"],
            &["A", "S", "digital_creativity", "visual"],
            "Kerangka Kompetensi Desain Digital GENMATIKA",
        ),
        (
            "major",
            "Administrasi Bisnis & Kewirausahaan",
            "Membangun kompetensi manajemen, pemasaran digital, negosiasi, dan pengembangan usaha.",
            &["Manajemen Proyek", "Komunikasi", "Bisnis"],
            &["E", "C", "S", "entrepreneurship"],
            "Standar Kompetensi Kerja Nasional Indonesia (SKKNI) Bisnis",
        ),
        (
            "major",
            "Pendidikan Teknologi Informasi",
            "Menyiapkan pendidik dan instruktur yang menguasai teknologi digital serta mampu merancang pembelajaran bermakna.",
            &["Komunikasi", "Python", "Literasi Digital"],
            &["S", "I", "public_service", "auditory"],
            "Kerangka Kompetensi Guru Profesional GENMATIKA",
        ),
        (
            "occupation",
            "AI Engineer Junior",
            "Membangun, menguji, dan mengintegrasikan model kecerdasan artifisial ke dalam produk digital.",
            &["Python", "AI", "Data Analysis"],
            &["I", "R", "ai_literacy"],
            "Peta Okupasi Nasional Bidang Kecerdasan Artifisial",
        ),
        (
            "occupation",
            "Data Analyst",
            "Mengolah dan memvisualisasikan data untuk menghasilkan wawasan bagi keputusan organisasi.",
            &["Data Analysis", "Statistik", "Python"],
            &["C", "I", "digital_literacy"],
            "Peta Okupasi Nasional Bidang Analitik Data",
        ),
        (
            "occupation",
            "UI/UX Designer",
            "Merancang pengalaman dan antarmuka pengguna yang mudah dipahami serta menyenangkan.",
            &["Desain", "UI/UX", "Komunikasi"],
            &["A", "S", "digital_creativity", "visual"],
            "Kerangka Kompetensi Desain Produk Digital",
        ),
        (
            "occupation",
            "Digital Marketer & Content Creator",
            "Mengembangkan kampanye pemasaran digital dan konten kreatif yang relevan bagi audiens.",
            &["Komunikasi", "Desain", "Literasi Digital"],
            &["E", "A", "S", "digital_creativity"],
            "Kerangka Kompetensi Pemasaran Digital GENMATIKA",
        ),
        (
            "occupation",
            "Software Engineer",
            "Merancang dan membangun aplikasi perangkat lunak yang andal serta mudah dikembangkan.",
            &["Python", "Algoritma", "Basis Data"],
            &["I", "R", "C"],
            "Kerangka Kompetensi Rekayasa Perangkat Lunak",
        ),
        (
            "occupation",
            "Cybersecurity Analyst",
            "Memantau, mendeteksi, dan melindungi sistem digital dari ancaman keamanan siber.",
            &["Jaringan", "Etika Digital", "Python"],
            &["I", "C", "digital_ethics"],
            "Kerangka Kompetensi Keamanan Siber Nasional",
        ),
        (
            "occupation",
            "Guru / Trainer Digital",
            "Merancang dan memfasilitasi pembelajaran literasi digital serta keterampilan AI bagi pelajar.",
            &["Komunikasi", "Literasi Digital", "Prompt Engineering"],
            &["S", "A", "public_service", "digital_literacy"],
            "Kerangka Kompetensi Pendidik Digital GENMATIKA",
        ),
        (
            "career_field",
            "Teknologi Informasi & AI",
            "Bidang yang berkembang pesat dengan peran rekayasa perangkat lunak, data, AI, dan keamanan siber.",
            &["Python", "AI", "Data Analysis"],
            &["I", "R", "C", "ai_literacy"],
            "Laporan Tren Talenta Digital Indonesia",
        ),
        (
            "career_field",
            "Industri Kreatif Digital",
            "Bidang desain, konten, animasi, dan produk kreatif berbasis teknologi.",
            &["Desain", "UI/UX", "Komunikasi"],
            &["A", "E", "digital_creativity"],
            "Peta Ekonomi Kreatif Indonesia",
        ),
        (
            "career_field",
            "Bisnis & Kewirausahaan Digital",
            "Bidang pemasaran digital, operasi bisnis, dan wirausaha berbasis teknologi.",
            &["Bisnis", "Komunikasi", "Literasi Digital"],
            &["E", "S", "C", "entrepreneurship"],
            "Kerangka Kewirausahaan Digital GENMATIKA",
        ),
        (
            "career_field",
            "Pendidikan & Pelayanan Publik",
            "Bidang yang berfokus pada pengembangan manusia, literasi digital, dan dampak sosial.",
            &["Komunikasi", "Literasi Digital"],
            &["S", "public_service"],
            "Peta Karier Sektor Publik & Pendidikan",
        ),
        (
            "education_pathway",
            "SMK → Diploma Vokasi → Sertifikasi Industri",
            "Jalur vokasi terapan dengan pengalaman praktik kerja dan sertifikasi kompetensi industri.",
            &["Praktik", "Sertifikasi"],
            &["R", "kinesthetic", "vocational"],
            "Peta Jalan Pendidikan Vokasi Indonesia",
        ),
        (
            "education_pathway",
            "SMA → Perguruan Tinggi → Magang",
            "Jalur akademik dengan penguatan riset, analisis, dan pengalaman magang profesional.",
            &["Riset", "Analisis"],
            &["I", "higher_education", "reading_writing"],
            "Peta Jalan Pendidikan Tinggi Indonesia",
        ),
        (
            "education_pathway",
            "Bootcamp & Portofolio Proyek Digital",
            "Jalur percepatan keterampilan melalui proyek nyata dan portofolio yang dapat diverifikasi.",
            &["Python", "Desain", "Portofolio"],
            &["A", "E", "digital_creativity", "vocational"],
            "Kerangka Pembelajaran Berbasis Proyek GENMATIKA",
        ),
        (
            "education_pathway",
            "Pelatihan Vokasi + Wirausaha Mandiri",
            "Menggabungkan keterampilan praktis dengan kemampuan membangun usaha mandiri.",
            &["Bisnis", "Praktik"],
            &["E", "R", "vocational", "entrepreneurship"],
            "Kerangka Kewirausahaan Vokasi GENMATIKA",
        ),
    ];

    for (ref_type, title, desc, skills, codes, citation) in refs {
        let skills_json = json_text(&json!(skills));
        let codes_json = json_text(&json!(codes));
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO career_references
                (id, ref_type, title, description, required_skills, dimension_codes, source_citation)
            VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)
            ON CONFLICT (ref_type, title) DO UPDATE
            SET description = EXCLUDED.description,
                required_skills = EXCLUDED.required_skills,
                dimension_codes = EXCLUDED.dimension_codes,
                source_citation = EXCLUDED.source_citation,
                updated_at = NOW()
            "#,
            [
                Uuid::now_v7().into(),
                (*ref_type).into(),
                (*title).into(),
                (*desc).into(),
                skills_json.into(),
                codes_json.into(),
                (*citation).into(),
            ],
        ))
        .await?;
    }
    Ok(())
}

async fn seed_alumni_showcase(db: &DatabaseConnection) -> AppResult<()> {
    let Some(alumni_row) = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM users WHERE email = 'alumni@genmatika.id' LIMIT 1".to_string(),
        ))
        .await?
    else {
        return Ok(());
    };
    let alumni_id: Uuid = alumni_row.try_get("", "id")?;

    // Ensure demo alumni is an adult and has explicit PDP opt-in consent for public showcase.
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "UPDATE users SET birth_date = DATE '2002-05-14' WHERE id = $1 AND birth_date IS NULL",
        [alumni_id.into()],
    ))
    .await?;

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO alumni_profiles
            (id, user_id, graduation_batch, headline, current_role_title, company_or_campus,
             city, bio, skills, linkedin_url, github_url, website_url,
             is_open_to_work, is_public_profile, verified_alumni_at)
        VALUES ($1, $2, 2025, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, TRUE, TRUE, NOW())
        ON CONFLICT (user_id) DO NOTHING
        "#,
        [
            Uuid::now_v7().into(),
            alumni_id.into(),
            "Junior AI Engineer & Alumni DKV Digital".into(),
            "AI Engineer Intern".into(),
            "PT Nusantara AI Solusi".into(),
            "Bandung".into(),
            "Alumni SMK Telkom Digital Jakarta yang membangun portofolio proyek AI dan desain produk digital. Aktif berbagi pengalaman belajar melalui GM-INSPIRE.".into(),
            json_text(&json!(["Python", "Prompt Engineering", "UI/UX", "Data Analysis"])).into(),
            "https://www.linkedin.com/in/dimas-prakoso".into(),
            "https://github.com/dimasprakoso".into(),
            "https://dimasprakoso.example.com".into(),
        ],
    ))
    .await?;

    let profile_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM alumni_profiles WHERE user_id = $1",
            [alumni_id.into()],
        ))
        .await?
        .ok_or_else(|| crate::error::AppError::Internal("Gagal seed alumni profile".to_string()))?;
    let profile_id: Uuid = profile_row.try_get("", "id")?;

    let consent_count = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM user_consents WHERE user_id = $1 AND consent_type = 'alumni_public_showcase'",
            [alumni_id.into()],
        ))
        .await?
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0);
    if consent_count == 0 {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO user_consents (id, user_id, consent_type, policy_version, is_granted)
            VALUES ($1, $2, 'alumni_public_showcase', 'v2.1', TRUE)
            "#,
            [Uuid::now_v7().into(), alumni_id.into()],
        ))
        .await?;
    }

    let portfolio_count = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM alumni_portfolios WHERE alumni_profile_id = $1",
            [profile_id.into()],
        ))
        .await?
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0);
    if portfolio_count == 0 {
        let portfolios: &[(&str, &str, &str, &[&str], Option<&str>, Option<&str>, Option<&str>, bool)] = &[
            (
                "Asisten Belajar AI Berbasis Prompt",
                "Aplikasi bantu belajar yang memandu siswa menyusun prompt terstruktur dan memverifikasi jawaban.",
                "ai_product",
                &["Python", "Streamlit", "Prompt Engineering"],
                Some("https://github.com/dimasprakoso/asisten-belajar-ai"),
                Some("https://github.com/dimasprakoso/asisten-belajar-ai"),
                Some("https://www.youtube.com/watch?v=aircAruvnKk"),
                true,
            ),
            (
                "Redesign Dasbor Literasi Digital Sekolah",
                "Perancangan ulang dasbor pemantauan literasi digital dengan pendekatan design thinking dan pengujian pengguna.",
                "design",
                &["Figma", "UI/UX", "Design System"],
                Some("https://example.com/demo-dasbor-literasi"),
                None,
                None,
                false,
            ),
        ];
        for (title, summary, category, stack, project_url, repo_url, youtube_url, featured) in portfolios {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO alumni_portfolios
                    (id, alumni_profile_id, title, summary, category, tech_stack,
                     project_url, repo_url, youtube_demo_url, thumbnail_url, is_featured)
                VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, NULL, $10)
                "#,
                [
                    Uuid::now_v7().into(),
                    profile_id.into(),
                    (*title).into(),
                    (*summary).into(),
                    (*category).into(),
                    json_text(&json!(stack)).into(),
                    project_url.map(|s| s.to_string()).into(),
                    repo_url.map(|s| s.to_string()).into(),
                    youtube_url.map(|s| s.to_string()).into(),
                    (*featured).into(),
                ],
            ))
            .await?;
        }
    }
    Ok(())
}

async fn seed_jobs(db: &DatabaseConnection) -> AppResult<()> {
    let recruiter_row = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM users WHERE email = 'recruiter@genmatika.id' LIMIT 1".to_string(),
        ))
        .await?;
    let Some(recruiter_row) = recruiter_row else {
        return Ok(());
    };
    let recruiter_id: Uuid = recruiter_row.try_get("", "id")?;

    let partners: &[(&str, &str, &str, Option<&str>, &str, bool)] = &[
        (
            "PT Nusantara AI Solusi",
            "Teknologi Informasi & AI",
            "Bandung",
            Some("https://nusantara-ai.example.com"),
            "Perusahaan pengembang solusi AI untuk pendidikan dan UMKM.",
            true,
        ),
        (
            "Kreatif Digital Studio",
            "Industri Kreatif Digital",
            "Jakarta",
            Some("https://kreatifdigital.example.com"),
            "Studio desain produk digital dan konten kreatif.",
            true,
        ),
        (
            "Bank Cakrawala Digital",
            "Financial Technology",
            "Surabaya",
            Some("https://cakrawala-digital.example.com"),
            "Layanan keuangan digital dengan fokus literasi dan inklusi keuangan.",
            true,
        ),
    ];
    for (name, sector, city, website, desc, verified) in partners {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO industry_partners
                (id, company_name, industry_sector, website_url, city, is_verified, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            ON CONFLICT (company_name) DO UPDATE
            SET industry_sector = EXCLUDED.industry_sector,
                city = EXCLUDED.city,
                website_url = COALESCE(EXCLUDED.website_url, industry_partners.website_url),
                is_verified = industry_partners.is_verified OR EXCLUDED.is_verified,
                updated_at = NOW()
            "#,
            [
                Uuid::now_v7().into(),
                (*name).into(),
                (*sector).into(),
                website.map(|s| s.to_string()).into(),
                (*city).into(),
                (*verified).into(),
                recruiter_id.into(),
            ],
        ))
        .await?;
        // description is stored in jobs, not partner table; keep variable used
        let _ = desc;
    }

    let job_count = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM job_postings".to_string(),
        ))
        .await?
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0);
    if job_count > 0 {
        return Ok(());
    }

    let jobs: &[(&str, &str, &str, &str, &str, &str, &[&str], i64)] = &[
        (
            "PT Nusantara AI Solusi",
            "Magang AI Engineer (Hybrid)",
            "internship",
            "hybrid",
            "Bandung",
            "Bergabung dengan tim produk AI untuk membangun asisten pembelajaran berbasis LLM. Cocok bagi pelajar/alumni yang aktif membuat proyek Python dan prompt engineering.",
            &["Python", "Prompt Engineering", "Data Analysis"],
            30,
        ),
        (
            "Kreatif Digital Studio",
            "Junior UI/UX Designer (Remote)",
            "full_time",
            "remote",
            "Jakarta (Remote)",
            "Merancang alur pengguna dan antarmuka aplikasi edukasi bersama tim produk lintas disiplin. Kirim tautan portofolio desain terbaik Anda.",
            &["Figma", "UI/UX", "Desain"],
            21,
        ),
        (
            "Bank Cakrawala Digital",
            "Freelance Data Dashboard Developer",
            "freelance",
            "remote",
            "Surabaya (Remote)",
            "Membangun dasbor analitik interaktif untuk program literasi keuangan pelajar dengan data anonim.",
            &["Python", "Data Analysis", "SQL"],
            14,
        ),
    ];
    for (partner_name, title, job_type, work_mode, location, description, skills, deadline_days) in jobs {
        let partner_row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM industry_partners WHERE company_name = $1",
                [(*partner_name).into()],
            ))
            .await?
            .ok_or_else(|| crate::error::AppError::Internal("Gagal seed partner".to_string()))?;
        let partner_id: Uuid = partner_row.try_get("", "id")?;
        let deadline_expr = format!("NOW() + INTERVAL '{deadline_days} days'");
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!(
                r#"
                INSERT INTO job_postings
                    (id, partner_id, posted_by, title, job_type, work_mode, location,
                     description, required_skills, deadline_at, status)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, {deadline_expr}, 'open')
                "#
            ),
            [
                Uuid::now_v7().into(),
                partner_id.into(),
                recruiter_id.into(),
                (*title).into(),
                (*job_type).into(),
                (*work_mode).into(),
                (*location).into(),
                (*description).into(),
                json_text(&json!(skills)).into(),
            ],
        ))
        .await?;
    }
    Ok(())
}

async fn seed_inspire(db: &DatabaseConnection) -> AppResult<()> {
    let editor_row = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM users WHERE email = 'admin@genmatika.id' LIMIT 1".to_string(),
        ))
        .await?;
    let created_by: Option<Uuid> = editor_row.and_then(|r| r.try_get::<Uuid>("", "id").ok());

    // Ensure demo content_editor account exists (password: password123)
    let editor_count = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM users WHERE email = 'content_editor@genmatika.id'".to_string(),
        ))
        .await?
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0);
    if editor_count == 0 {
        let hash = crate::middlewares::hash_password("password123")?;
        let editor_id = Uuid::now_v7();
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO users (id, full_name, email, password_hash, status, email_verified_at)
            VALUES ($1, $2, $3, $4, 'active', NOW())
            ON CONFLICT (email) DO NOTHING
            "#,
            [
                editor_id.into(),
                "Sekar Inspirasi".into(),
                "content_editor@genmatika.id".into(),
                hash.into(),
            ],
        ))
        .await?;
        let actual = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM users WHERE email = $1",
                ["content_editor@genmatika.id".into()],
            ))
            .await?
            .unwrap();
        let actual_id: Uuid = actual.try_get("", "id")?;
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO user_roles (user_id, role_id)
            SELECT $1, id FROM roles WHERE code = 'content_editor'
            ON CONFLICT DO NOTHING
            "#,
            [actual_id.into()],
        ))
        .await?;
    }

    let motivation_count = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM motivations".to_string(),
        ))
        .await?
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0);
    if motivation_count == 0 {
        let quotes: &[(&str, &str, &str, bool)] = &[
            (
                "Belajar hari ini adalah investasi yang tidak pernah merugi.",
                "GENMATIKA",
                "motivasi",
                true,
            ),
            (
                "Kesalahan saat mencoba adalah data berharga untuk langkah berikutnya.",
                "Dr. Rofi Pratama",
                "growth_mindset",
                true,
            ),
            (
                "Teknologi paling canggih lahir dari rasa ingin tahu yang sederhana.",
                "Dewi Lestari, S.Psi",
                "teknologi",
                false,
            ),
            (
                "Konsistensi kecil setiap hari mengalahkan semangat yang hanya sesaat.",
                "Hendra Wijaya, M.T",
                "disiplin",
                false,
            ),
            (
                "Gunakan AI sebagai mitra berpikir, bukan pengganti kejujuran akademik.",
                "GENMATIKA",
                "etika_digital",
                false,
            ),
        ];
        for (content, author, theme, featured) in quotes {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO motivations
                    (id, type, theme_category, content, author_name, is_featured, published_at, status, created_by)
                VALUES ($1, 'quote', $2, $3, $4, $5, NOW(), 'published', $6)
                "#,
                [
                    Uuid::now_v7().into(),
                    (*theme).into(),
                    (*content).into(),
                    (*author).into(),
                    (*featured).into(),
                    created_by.into(),
                ],
            ))
            .await?;
        }
        let stories: &[(&str, &str, &str, &str, &str, bool)] = &[
            (
                "Dari Kelas X RPL ke Magang AI Engineer di Bandung",
                "Dimas mulai membangun portofolio proyek AI sejak kelas XI. Melalui kursus Python, prompt engineering, dan sertifikasi CBT GENMATIKA, ia mendapat kesempatan magang di perusahaan teknologi. Dalam kisah ini ia berbagi cara menjaga konsistensi belajar dan membangun portofolio yang jujur.",
                "Tim Inspire GENMATIKA",
                "kisah_alumni",
                "https://www.youtube.com/watch?v=aircAruvnKk",
                true,
            ),
            (
                "Membangun Portofolio UI/UX Pertama dari Masalah Sekolah",
                "Aulia memulai dari masalah nyata di sekolah: jadwal dan informasi literasi yang tersebar. Bersama teman sekelasnya, ia melakukan wawancara pengguna, membuat prototipe, dan menguji desainnya. Kini karya tersebut menjadi portofolio unggulan di Alumni Showcase.",
                "Aulia Azzahra",
                "kisah_siswa",
                "https://www.youtube.com/watch?v=kYB8IZa5AuE",
                false,
            ),
            (
                "Menjadi Data Analyst Tanpa Berhenti Belajar",
                "Perjalanan Farhan menunjukkan bahwa keterampilan data dapat dipelajari secara bertahap: dasar statistik, Python, visualisasi, lalu proyek nyata. Ia menekankan pentingnya rasa ingin tahu dan kebiasaan mendokumentasikan proses belajar.",
                "Farhan Ramadhan",
                "kisah_alumni",
                "https://www.youtube.com/watch?v=rfscVS0vtbw",
                false,
            ),
        ];
        for (title, content, author, theme, youtube_url, featured) in stories {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO motivations
                    (id, type, theme_category, title, content, author_name,
                     video_embed_url, is_featured, published_at, status, created_by)
                VALUES ($1, 'success_story', $2, $3, $4, $5, $6, $7, NOW(), 'published', $8)
                "#,
                [
                    Uuid::now_v7().into(),
                    (*theme).into(),
                    (*title).into(),
                    (*content).into(),
                    (*author).into(),
                    (*youtube_url).into(),
                    (*featured).into(),
                    created_by.into(),
                ],
            ))
            .await?;
        }
    }

    let challenges: &[(&str, &str, i32, i64, i64, &str)] = &[
        (
            "Tantangan 7 Hari Jurnal Refleksi Diri",
            "Tuliskan satu refleksi singkat setiap hari selama 7 hari: apa yang dipelajari, apa yang menantang, dan langkah berikutnya.",
            50,
            -1,
            7,
            "active",
        ),
        (
            "Tantangan Literasi AI Harian",
            "Gunakan satu teknik prompt terstruktur untuk belajar satu topik, lalu catat hasil dan evaluasi kritis Anda dalam jurnal refleksi.",
            30,
            -1,
            7,
            "active",
        ),
        (
            "Tantangan Portofolio Proyek Mini",
            "Selesaikan satu proyek mini dan unggah tautan karya atau demo video Anda ke portofolio.",
            75,
            0,
            14,
            "active",
        ),
    ];
    for (title, description, points, start_offset_days, end_offset_days, status) in challenges {
        let start_expr = if *start_offset_days == 0 {
            "NOW()".to_string()
        } else {
            format!("NOW() + INTERVAL '{} days'", start_offset_days)
        };
        let end_expr = format!("NOW() + INTERVAL '{} days'", end_offset_days);
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!(
                r#"
                INSERT INTO challenges
                    (id, title, description, start_date, end_date, points_reward, status, created_by)
                VALUES ($1, $2, $3, {start_expr}, {end_expr}, $4, $5, $6)
                ON CONFLICT (title) DO NOTHING
                "#
            ),
            [
                Uuid::now_v7().into(),
                (*title).into(),
                (*description).into(),
                (*points).into(),
                (*status).into(),
                created_by.into(),
            ],
        ))
        .await?;
    }

    let achievements: &[(&str, &str, &str, &str, i32)] = &[
        (
            "first_reflection",
            "Langkah Pertama",
            "Menulis refleksi pertama di Jurnal Inspire.",
            "sparkles",
            20,
        ),
        (
            "challenge_complete",
            "Penantang Diri",
            "Menyelesaikan satu tantangan mingguan dengan refleksi.",
            "target",
            30,
        ),
        (
            "reflection_streak_3",
            "Konsisten 3 Hari",
            "Menjaga kebiasaan refleksi 3 hari berturut-turut.",
            "flame",
            50,
        ),
        (
            "reflection_streak_7",
            "Jurnal 7 Hari",
            "Menjaga kebiasaan refleksi 7 hari berturut-turut.",
            "trophy",
            100,
        ),
        (
            "career_explorer",
            "Penjelajah Karier",
            "Menyelesaikan asesmen karier pertamanya.",
            "compass",
            40,
        ),
    ];
    for (code, name, desc, icon, points) in achievements {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO achievements (id, code, name, description, icon_url, points)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (code) DO UPDATE
            SET name = EXCLUDED.name, description = EXCLUDED.description,
                icon_url = EXCLUDED.icon_url, points = EXCLUDED.points
            "#,
            [
                Uuid::now_v7().into(),
                (*code).into(),
                (*name).into(),
                (*desc).into(),
                (*icon).into(),
                (*points).into(),
            ],
        ))
        .await?;
    }

    Ok(())
}
