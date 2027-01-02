use loco_rs::environment::Environment;
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement};
use serde_json::json;
use uuid::Uuid;

static PHASE2_SEED_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

pub const DEMO_DEFAULT_PASSWORD: &str = "password123";

pub const DEMO_USERS_SEED: &[(&str, &str, &str, &str)] = &[
    ("Dr. Rofi Pratama", "admin@genmatika.id", "super_admin", "active"),
    ("Siti Rahmawati, M.Pd", "admin.sman1@genmatika.id", "school_admin", "active"),
    ("Budi Santoso, S.Kom", "admin.smk2@genmatika.id", "school_admin", "active"),
    ("Hendra Wijaya, M.T", "mentor@genmatika.id", "mentor", "active"),
    ("Nadia Kusuma", "siswa@genmatika.id", "student", "active"),
    ("Farhan Ramadhan", "farhan.siswa@genmatika.id", "student", "active"),
    ("Aulia Azzahra", "aulia.siswa@genmatika.id", "student", "active"),
    ("Dimas Prakoso", "alumni@genmatika.id", "alumni", "active"),
    ("Rina Putri", "recruiter@genmatika.id", "recruiter", "active"),
    ("Dewi Lestari, S.Psi", "advisor@genmatika.id", "career_advisor", "active"),
];

pub fn is_seed_demo_enabled(raw: Option<&str>) -> bool {
    matches!(
        raw.map(|v| v.trim().to_ascii_lowercase()).as_deref(),
        Some("true" | "1" | "yes")
    )
}

pub fn should_seed_demo_data(environment: &Environment, raw_flag: Option<&str>) -> bool {
    *environment == Environment::Development || is_seed_demo_enabled(raw_flag)
}

use crate::{
    error::AppResult,
    middlewares::{AuthUser, hash_password},
    services::exam_service::{
        self, CreateExamRequest, CreateQuestionRequest, ExamQuestionInput, QuestionOptionInput,
    },
};

const ROLES: &[(&str, &str, &str)] = &[
    ("super_admin", "Super Admin", "Kontrol penuh sistem, konfigurasi global, role/permission, audit log, dan tata kelola AI."),
    ("admin", "Admin Operasional", "Manajemen pengguna, persetujuan sekolah mitra, moderasi konten, laporan lintas sekolah."),
    ("content_editor", "Content Editor", "Membuat, menyunting, dan menjadwalkan berita (GM-NEWS) serta konten inspirasi (GM-INSPIRE)."),
    ("course_manager", "Course Manager", "Manajemen katalog course, learning path, modul, lesson, tugas, rubrik, dan sertifikat."),
    ("exam_manager", "Exam Manager", "Manajemen Bank Soal terpusat, paket ujian CBT, jadwal, passing grade, dan analitik ujian."),
    ("career_advisor", "Career Advisor", "Pengelolaan instrumen asesmen karier, peninjauan hasil asesmen siswa, dan konsultasi."),
    ("school_admin", "School Admin", "Mengelola profil sekolah sendiri, kelas, import/verifikasi siswa & guru (terisolasi per school_id)."),
    ("mentor", "Guru / Instruktur / Mentor", "Memantau siswa di kelas binaan, menilai tugas/esai berbasis rubrik, dan forum Q&A."),
    ("student", "Siswa / Peserta", "Mengikuti course, mengerjakan kuis/tugas/ujian CBT, asesmen karier, dan mengunduh sertifikat."),
    ("alumni", "Alumni", "Akses peserta + mengelola profil alumni, portofolio proyek, dan Direktori Alumni (opt-in)."),
    ("recruiter", "Mitra Industri / Recruiter", "Mengakses direktori alumni opt-in, filter talenta, dan publikasi lowongan/magang."),
];

const PERMISSIONS: &[(&str, &str, &str)] = &[
    ("dashboard:view", "dashboard", "Melihat ringkasan dashboard"),
    ("users:read", "identity", "Melihat daftar pengguna"),
    ("users:manage", "identity", "Mengelola pengguna & peran"),
    ("school:read", "organization", "Melihat data sekolah & kelas"),
    ("school:manage", "organization", "Membuat & mengubah data sekolah"),
    ("school:manage_students", "organization", "Mengelola siswa & kelas di sekolah sendiri"),
    ("course:manage", "learning", "Mengelola katalog course & kurikulum"),
    ("exam:manage", "exam", "Mengelola bank soal & paket ujian CBT"),
    ("exam:grade", "exam", "Menilai tugas & esai ujian"),
    ("career:review", "career", "Meninjau hasil asesmen karier"),
    ("news:manage", "news", "Mengelola berita & agenda"),
];

pub async fn seed_core_rbac(db: &DatabaseConnection) -> AppResult<()> {
    for (code, name, desc) in ROLES {
        let id = Uuid::now_v7();
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO roles (id, code, name, description)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description
            "#,
            [id.into(), (*code).into(), (*name).into(), (*desc).into()],
        ))
        .await?;
    }

    for (code, module, desc) in PERMISSIONS {
        let id = Uuid::now_v7();
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO permissions (id, code, module, description)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (code) DO UPDATE SET module = EXCLUDED.module, description = EXCLUDED.description
            "#,
            [id.into(), (*code).into(), (*module).into(), (*desc).into()],
        ))
        .await?;
    }

    // Bind core role permissions idempotently
    let bindings: &[(&str, &[&str])] = &[
        ("super_admin", &["dashboard:view", "users:read", "users:manage", "school:read", "school:manage", "school:manage_students", "course:manage", "exam:manage", "exam:grade", "career:review", "news:manage"]),
        ("admin", &["dashboard:view", "users:read", "users:manage", "school:read", "school:manage", "school:manage_students", "news:manage"]),
        ("school_admin", &["dashboard:view", "school:read", "school:manage_students", "users:read"]),
        ("mentor", &["dashboard:view", "school:read", "exam:grade"]),
        ("course_manager", &["dashboard:view", "course:manage"]),
        ("exam_manager", &["dashboard:view", "exam:manage", "exam:grade"]),
        ("career_advisor", &["dashboard:view", "career:review"]),
        ("content_editor", &["dashboard:view", "news:manage"]),
        ("student", &["dashboard:view"]),
        ("alumni", &["dashboard:view"]),
        ("recruiter", &["dashboard:view"]),
    ];

    for (role_code, perms) in bindings {
        for perm_code in *perms {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO role_permissions (role_id, permission_id)
                SELECT r.id, p.id FROM roles r, permissions p
                WHERE r.code = $1 AND p.code = $2
                ON CONFLICT DO NOTHING
                "#,
                [(*role_code).into(), (*perm_code).into()],
            ))
            .await?;
        }
    }


    crate::services::rbac_service::seed_rbac_menus(db).await?;

    Ok(())
}

pub async fn ensure_demo_users(db: &DatabaseConnection) -> AppResult<Vec<(String, Uuid)>> {
    let demo_hash = hash_password(DEMO_DEFAULT_PASSWORD)?;
    let mut user_ids = Vec::with_capacity(DEMO_USERS_SEED.len());

    for (full_name, email, role_code, status) in DEMO_USERS_SEED {
        let uid = Uuid::now_v7();
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO users (id, full_name, email, password_hash, status, email_verified_at)
            VALUES ($1, $2, $3, $4, $5, NOW())
            ON CONFLICT (email) DO NOTHING
            "#,
            [
                uid.into(),
                (*full_name).into(),
                (*email).into(),
                demo_hash.clone().into(),
                (*status).into(),
            ],
        ))
        .await?;

        let actual_row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id, password_hash, status FROM users WHERE email = $1",
                [(*email).into()],
            ))
            .await?
            .ok_or_else(|| {
                crate::error::AppError::Internal(format!("Gagal memastikan akun demo {email}"))
            })?;

        let actual_id: Uuid = actual_row.try_get("", "id")?;
        let existing_hash: Option<String> = actual_row.try_get("", "password_hash").ok().flatten();
        let existing_status: String = actual_row.try_get("", "status").unwrap_or_default();

        if existing_hash.as_deref().unwrap_or("").trim().is_empty() || existing_status != "active" {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                UPDATE users
                SET password_hash = CASE
                        WHEN password_hash IS NULL OR BTRIM(password_hash) = '' THEN $2
                        ELSE password_hash
                    END,
                    status = 'active',
                    email_verified_at = COALESCE(email_verified_at, NOW())
                WHERE id = $1
                "#,
                [actual_id.into(), demo_hash.clone().into()],
            ))
            .await?;
        }

        user_ids.push((email.to_string(), actual_id));

        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO user_roles (user_id, role_id)
            SELECT $1, id FROM roles WHERE code = $2
            ON CONFLICT DO NOTHING
            "#,
            [actual_id.into(), (*role_code).into()],
        ))
        .await?;
    }

    Ok(user_ids)
}

async fn ensure_demo_school_memberships(
    db: &DatabaseConnection,
    user_ids: &[(String, Uuid)],
) -> AppResult<()> {
    let find_uid = |email: &str| -> Option<Uuid> {
        user_ids.iter().find(|(e, _)| e == email).map(|(_, id)| *id)
    };

    let mut school_map: Vec<(&str, Uuid)> = Vec::new();
    for npsn in ["20219271", "20107241"] {
        if let Some(row) = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM schools WHERE npsn = $1 LIMIT 1",
                [npsn.into()],
            ))
            .await?
        {
            if let Ok(id) = row.try_get::<Uuid>("", "id") {
                school_map.push((npsn, id));
            }
        }
    }

    let find_school = |npsn: &str| -> Option<Uuid> {
        school_map.iter().find(|(n, _)| *n == npsn).map(|(_, id)| *id)
    };

    let memberships: &[(&str, &str, &str, &str)] = &[
        ("20219271", "admin.sman1@genmatika.id", "school_admin", "198504122010012004"),
        ("20219271", "mentor@genmatika.id", "mentor", "199002152015031002"),
        ("20219271", "siswa@genmatika.id", "student", "0081234561"),
        ("20219271", "farhan.siswa@genmatika.id", "student", "0081234562"),
        ("20107241", "admin.smk2@genmatika.id", "school_admin", "198709212012011009"),
        ("20107241", "aulia.siswa@genmatika.id", "student", "0089876543"),
    ];

    for (npsn, email, mrole, nisn) in memberships {
        if let (Some(sid), Some(uid)) = (find_school(npsn), find_uid(email)) {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO school_members (id, school_id, user_id, member_role, nisn_or_nip, status)
                VALUES ($1, $2, $3, $4, $5, 'active')
                ON CONFLICT (school_id, user_id) DO NOTHING
                "#,
                [Uuid::now_v7().into(), sid.into(), uid.into(), (*mrole).into(), (*nisn).into()],
            ))
            .await?;
        }
    }

    Ok(())
}

pub async fn seed_demo_data(db: &DatabaseConnection) -> AppResult<()> {
    seed_core_rbac(db).await?;

    // 1. Selalu pastikan seluruh akun demo & role assignment-nya ada (idempoten, tidak terhalang early-return schools)
    let user_ids = ensure_demo_users(db).await?;

    let get_uid = |email: &str| -> Uuid {
        user_ids
            .iter()
            .find(|(e, _)| e == email)
            .map(|(_, id)| *id)
            .unwrap()
    };

    // Jika tabel schools sudah terisi, lewati duplikasi data sekolah/course/exam/certificate awal
    // tetapi tetap pastikan membership demo & seed fase 1-4 berjalan idempoten.
    let existing = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM schools".to_string(),
        ))
        .await?;
    if let Some(row) = existing {
        let cnt: i64 = row.try_get("", "cnt").unwrap_or(0);
        if cnt > 0 {
            ensure_demo_school_memberships(db, &user_ids).await?;
            seed_phase1_data(db).await?;
            seed_phase2_data(db).await?;
            crate::services::seed_phase3::seed_phase3_data(db).await?;
            crate::services::seed_ai::seed_ai_data(db).await?;
            return Ok(());
        }
    }

    // 2. Demo Schools across Indonesia
    let schools_seed: &[(&str, &str, &str, &str, &str, &str, &str)] = &[
        ("SMAN 1 Nusantara Bandung", "20219271", "sma", "Jawa Barat", "Bandung", "info@sman1nusantara.sch.id", "active"),
        ("SMK Telkom Digital Jakarta", "20107241", "smk", "DKI Jakarta", "Jakarta Selatan", "admin@smktelkom-jkt.sch.id", "active"),
        ("SMAN 3 Cendekia Surabaya", "20532248", "sma", "Jawa Timur", "Surabaya", "kontak@sman3sby.sch.id", "active"),
        ("MAN Insan Cendekia Sleman", "20401132", "ma", "DI Yogyakarta", "Sleman", "humas@manicsleman.sch.id", "active"),
        ("SMK Informatika Makassar", "40312015", "smk", "Sulawesi Selatan", "Makassar", "info@smkinformatika-mks.sch.id", "active"),
        ("SMAN 2 Harapan Medan", "10210877", "sma", "Sumatera Utara", "Medan", "admin@sman2medan.sch.id", "pending"),
    ];

    let mut school_ids = Vec::new();
    for (name, npsn, level, province, city, email, status) in schools_seed {
        let sid = Uuid::now_v7();
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO schools (id, name, npsn, level, province, city, email, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (npsn) DO NOTHING
            "#,
            [
                sid.into(),
                (*name).into(),
                (*npsn).into(),
                (*level).into(),
                (*province).into(),
                (*city).into(),
                (*email).into(),
                (*status).into(),
            ],
        ))
        .await?;
        let actual_row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM schools WHERE npsn = $1 LIMIT 1",
                [(*npsn).into()],
            ))
            .await?;
        let actual_sid = actual_row
            .and_then(|r| r.try_get::<Uuid>("", "id").ok())
            .unwrap_or(sid);
        school_ids.push((npsn.to_string(), actual_sid));
    }

    let sman1_id = school_ids[0].1;
    let smk2_id = school_ids[1].1;
    let sman3_id = school_ids[2].1;

    // 3. School Memberships (Multi-School Isolation)
    ensure_demo_school_memberships(db, &user_ids).await?;

    // 4. Demo Classes
    let classes_seed: &[(Uuid, &str, &str, &str, &str)] = &[
        (sman1_id, "XI IPA 1 — AI Literacy", "XI", "2026/2027", "GM-SMAN1-XI1"),
        (sman1_id, "XII IPA 2 — Prompt & Python", "XII", "2026/2027", "GM-SMAN1-XII2"),
        (smk2_id, "XI RPL A — Fullstack & AI", "XI", "2026/2027", "GM-SMK2-RPLA"),
        (sman3_id, "X Merdeka 3 — Digital Literacy", "X", "2026/2027", "GM-SMAN3-X3"),
    ];
    let mut class_ids = Vec::new();
    for (sid, name, grade, year, code) in classes_seed {
        let cid = Uuid::now_v7();
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO classes (id, school_id, name, grade_level, academic_year, join_code, is_active)
            VALUES ($1, $2, $3, $4, $5, $6, TRUE)
            ON CONFLICT (join_code) DO NOTHING
            "#,
            [cid.into(), (*sid).into(), (*name).into(), (*grade).into(), (*year).into(), (*code).into()],
        ))
        .await?;
        class_ids.push(cid);
    }

    // Class Members
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO class_members (id, class_id, student_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        [Uuid::now_v7().into(), class_ids[0].into(), get_uid("siswa@genmatika.id").into()],
    ))
    .await?;
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO class_members (id, class_id, student_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        [Uuid::now_v7().into(), class_ids[0].into(), get_uid("farhan.siswa@genmatika.id").into()],
    ))
    .await?;
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO class_members (id, class_id, student_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        [Uuid::now_v7().into(), class_ids[2].into(), get_uid("aulia.siswa@genmatika.id").into()],
    ))
    .await?;

    // 5. Course Categories & Courses
    let cat_ai = Uuid::now_v7();
    let cat_coding = Uuid::now_v7();
    let cat_data = Uuid::now_v7();
    let cat_creative = Uuid::now_v7();

    for (cid, name, slug) in [
        (cat_ai, "AI Literacy & Generative AI", "ai-literacy"),
        (cat_coding, "Coding & Programming", "coding-programming"),
        (cat_data, "Data Literacy & Analytics", "data-literacy"),
        (cat_creative, "Creative Digital & UI/UX", "creative-digital"),
    ] {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO course_categories (id, name, slug) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING",
            [cid.into(), name.into(), slug.into()],
        ))
        .await?;
    }

    let admin_id = get_uid("admin@genmatika.id");
    let courses_seed: &[(Uuid, &str, &str, &str, i32, &str)] = &[
        (cat_ai, "Fondasi AI Literacy & Etika Digital", "fondasi-ai-literacy", "beginner", 12, "published"),
        (cat_ai, "Prompt Engineering untuk Pelajar & Kreator", "prompt-engineering-pelajar", "intermediate", 10, "published"),
        (cat_coding, "Python Dasar hingga Automasi Cerdas", "python-dasar-automasi", "beginner", 16, "published"),
        (cat_data, "Data Literacy & Visualisasi Interaktif", "data-literacy-visualisasi", "intermediate", 14, "published"),
        (cat_creative, "Desain Produk Digital & AI Prototyping", "desain-produk-digital-ai", "advanced", 18, "published"),
    ];

    let mut course_ids = Vec::new();
    for (cat_id, title, slug, level, hours, status) in courses_seed {
        let cid = Uuid::now_v7();
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO courses (id, category_id, created_by, title, slug, level, duration_hours, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (slug) DO NOTHING
            "#,
            [
                cid.into(),
                (*cat_id).into(),
                admin_id.into(),
                (*title).into(),
                (*slug).into(),
                (*level).into(),
                (*hours).into(),
                (*status).into(),
            ],
        ))
        .await?;
        course_ids.push(cid);
    }

    // Enrollments
    let enrolls: &[(Uuid, Uuid, f64, &str)] = &[
        (get_uid("siswa@genmatika.id"), course_ids[0], 100.0, "completed"),
        (get_uid("siswa@genmatika.id"), course_ids[1], 72.5, "active"),
        (get_uid("farhan.siswa@genmatika.id"), course_ids[0], 85.0, "active"),
        (get_uid("farhan.siswa@genmatika.id"), course_ids[2], 100.0, "completed"),
        (get_uid("aulia.siswa@genmatika.id"), course_ids[1], 100.0, "completed"),
        (get_uid("aulia.siswa@genmatika.id"), course_ids[3], 64.0, "active"),
        (get_uid("alumni@genmatika.id"), course_ids[4], 100.0, "completed"),
    ];
    for (uid, cid, prog, st) in enrolls {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO enrollments (id, user_id, course_id, progress_percentage, status, completed_at)
            VALUES ($1, $2, $3, $4, $5, CASE WHEN $5 = 'completed' THEN NOW() ELSE NULL END)
            ON CONFLICT (user_id, course_id) DO NOTHING
            "#,
            [Uuid::now_v7().into(), (*uid).into(), (*cid).into(), (*prog).into(), (*st).into()],
        ))
        .await?;
    }

    // Exams & Exam Sessions
    let exam1 = Uuid::now_v7();
    let exam2 = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO exams (id, course_id, title, exam_type, duration_minutes, passing_score, status) VALUES ($1, $2, $3, 'certification', 90, 75.0, 'published')",
        [exam1.into(), course_ids[0].into(), "Sertifikasi AI Literacy Nasional Batch 4".into()],
    ))
    .await?;
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO exams (id, course_id, title, exam_type, duration_minutes, passing_score, status) VALUES ($1, $2, $3, 'final', 60, 75.0, 'published')",
        [exam2.into(), course_ids[1].into(), "Evaluasi Akhir Prompt Engineering".into()],
    ))
    .await?;

    let sessions: &[(Uuid, Uuid, f64, &str)] = &[
        (exam1, get_uid("siswa@genmatika.id"), 92.5, "graded"),
        (exam1, get_uid("farhan.siswa@genmatika.id"), 86.0, "graded"),
        (exam2, get_uid("aulia.siswa@genmatika.id"), 94.0, "graded"),
        (exam2, get_uid("alumni@genmatika.id"), 88.5, "graded"),
    ];
    for (eid, uid, score, st) in sessions {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO exam_sessions (id, exam_id, user_id, started_at, server_deadline_at, submitted_at, total_score, status)
            VALUES ($1, $2, $3, NOW() - INTERVAL '2 hours', NOW() - INTERVAL '30 minutes', NOW() - INTERVAL '45 minutes', $4, $5)
            "#,
            [Uuid::now_v7().into(), (*eid).into(), (*uid).into(), (*score).into(), (*st).into()],
        ))
        .await?;
    }

    // Certificates
    let certs: &[(Uuid, Uuid, Uuid, &str, &str)] = &[
        (get_uid("siswa@genmatika.id"), course_ids[0], exam1, "GM-2026-000101", "VERIFY-GM-AI-101"),
        (get_uid("farhan.siswa@genmatika.id"), course_ids[2], exam1, "GM-2026-000102", "VERIFY-GM-PY-102"),
        (get_uid("aulia.siswa@genmatika.id"), course_ids[1], exam2, "GM-2026-000103", "VERIFY-GM-PE-103"),
        (get_uid("alumni@genmatika.id"), course_ids[4], exam2, "GM-2026-000104", "VERIFY-GM-UX-104"),
    ];
    for (uid, cid, eid, num, code) in certs {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO certificates (id, user_id, course_id, exam_id, certificate_number, verification_code)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (certificate_number) DO NOTHING
            "#,
            [Uuid::now_v7().into(), (*uid).into(), (*cid).into(), (*eid).into(), (*num).into(), (*code).into()],
        ))
        .await?;
    }

    // Activity Logs
    let logs: &[(Uuid, &str, &str, &str)] = &[
        (get_uid("siswa@genmatika.id"), "Menyelesaikan Sertifikasi AI Literacy Nasional (Skor 92.5)", "GM-EXAM", "exam_session"),
        (get_uid("aulia.siswa@genmatika.id"), "Menerbitkan E-Sertifikat GM-2026-000103", "GM-LEARN", "certificate"),
        (get_uid("admin.sman1@genmatika.id"), "Membuka kelas baru XI IPA 1 — AI Literacy", "ORGANIZATION", "class"),
        (get_uid("farhan.siswa@genmatika.id"), "Menyelesaikan Course Python Dasar hingga Automasi", "GM-LEARN", "enrollment"),
        (get_uid("alumni@genmatika.id"), "Memperbarui portofolio proyek di Alumni Showcase", "GM-CAREER", "alumni_profile"),
    ];
    for (uid, action, module, entity_type) in logs {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO activity_logs (id, user_id, action, module, entity_type)
            VALUES ($1, $2, $3, $4, $5)
            "#,
            [Uuid::now_v7().into(), (*uid).into(), (*action).into(), (*module).into(), (*entity_type).into()],
        ))
        .await?;
    }

    seed_phase1_data(db).await?;
    seed_phase2_data(db).await?;
    crate::services::seed_phase3::seed_phase3_data(db).await?;
    crate::services::seed_ai::seed_ai_data(db).await?;

    Ok(())
}

pub async fn seed_phase1_data(db: &DatabaseConnection) -> AppResult<()> {
    // Check if Phase 1 articles already exist
    let existing = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM articles".to_string(),
        ))
        .await?;
    let has_articles = existing
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0)
        > 0;

    let admin_row = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM users WHERE email = 'admin@genmatika.id' LIMIT 1".to_string(),
        ))
        .await?;
    let Some(admin_row) = admin_row else {
        return Ok(());
    };
    let admin_id: Uuid = admin_row.try_get("", "id")?;

    let siswa_id: Option<Uuid> = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM users WHERE email = 'siswa@genmatika.id' LIMIT 1".to_string(),
        ))
        .await?
        .and_then(|r| r.try_get("", "id").ok());

    let mentor_id: Option<Uuid> = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM users WHERE email = 'mentor@genmatika.id' LIMIT 1".to_string(),
        ))
        .await?
        .and_then(|r| r.try_get("", "id").ok());

    if !has_articles {
        // 1. News Categories
        let cat_ai = Uuid::now_v7();
        let cat_lit = Uuid::now_v7();
        let cat_bea = Uuid::now_v7();
        let cat_agd = Uuid::now_v7();
        for (id, name, slug, desc) in [
            (cat_ai, "AI & Inovasi", "ai-inovasi", "Perkembangan terbaru kecerdasan buatan dan teknologi masa depan."),
            (cat_lit, "Literasi Digital", "literasi-digital", "Panduan aman, etis, dan produktif di ruang digital."),
            (cat_bea, "Beasiswa & Prestasi", "beasiswa-prestasi", "Informasi beasiswa, olimpiade TIK, dan prestasi pelajar."),
            (cat_agd, "Agenda GENMATIKA", "agenda-genmatika", "Berita kegiatan bootcamp, webinar, dan kolaborasi sekolah mitra."),
        ] {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO news_categories (id, name, slug, description) VALUES ($1, $2, $3, $4) ON CONFLICT (slug) DO NOTHING",
                [id.into(), name.into(), slug.into(), desc.into()],
            ))
            .await?;
        }

        // 2. Tags
        let tag_gen = Uuid::now_v7();
        let tag_prompt = Uuid::now_v7();
        let tag_smk = Uuid::now_v7();
        let tag_python = Uuid::now_v7();
        for (id, name, slug) in [
            (tag_gen, "Generative AI", "generative-ai"),
            (tag_prompt, "Prompt Engineering", "prompt-engineering"),
            (tag_smk, "SMK & SMA", "smk-sma"),
            (tag_python, "Python", "python"),
        ] {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO tags (id, name, slug) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING",
                [id.into(), name.into(), slug.into()],
            ))
            .await?;
        }

        // 3. Published Articles
        let art1 = Uuid::now_v7();
        let art2 = Uuid::now_v7();
        let art3 = Uuid::now_v7();
        let articles_seed: &[(Uuid, Uuid, &str, &str, &str, &str, Option<&str>, i32)] = &[
            (
                art1,
                cat_ai,
                "Panduan Praktis Prompt Engineering untuk Pelajar SMA & SMK di Era AI",
                "panduan-prompt-engineering-pelajar-era-ai",
                "Pelajari kerangka menyusun prompt terstruktur agar AI menjadi mitra belajar produktif tanpa menghilangkan daya kritis.",
                "## Mengapa Prompt Engineering Penting?\n\nDi era Generative AI, kemampuan merumuskan pertanyaan yang tepat sama pentingnya dengan kemampuan mencari jawaban. Melalui kerangka **RTF (Role, Task, Format)** dan **Chain-of-Thought**, pelajar dapat memanfaatkan AI sebagai tutor interaktif.\n\n### 3 Prinsip Utama\n1. **Tetapkan Peran & Konteks:** Jelaskan jenjang pendidikan dan tujuan belajar Anda.\n2. **Minta Penjelasan Bertahap:** Jangan hanya meminta jawaban akhir, minta langkah penyelesaian.\n3. **Verifikasi Fakta:** Selalu bandingkan keluaran AI dengan buku ajar dan sumber tepercaya.\n\n```text\nRole: Tutor Matematika SMA\nTask: Jelaskan konsep turunan fungsi aljabar dengan analogi kecepatan kendaraan\nFormat: 3 poin singkat + 2 latihan soal\n```",
                Some("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
                342,
            ),
            (
                art2,
                cat_lit,
                "Etika Digital & Perlindungan Data Pribadi (UU PDP) bagi Generasi Muda",
                "etika-digital-perlindungan-data-pribadi-uu-pdp",
                "Memahami hak privasi pelajar di internet, cara menjaga jejak digital, serta penerapan aman teknologi AI di sekolah.",
                "## Menjaga Jejak Digital Sejak Dini\n\nUndang-Undang No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP) menegaskan pentingnya persetujuan eksplisit sebelum data pribadi dibagikan secara publik.\n\n### Kebiasaan Aman di Ruang Digital\n- Jangan pernah mengunggah NIK, NISN, atau data sensitif ke layanan AI publik.\n- Gunakan autentikasi dua faktor dan kata sandi kuat.\n- Pahami perbedaan portofolio karya publik vs data pribadi.",
                None,
                218,
            ),
            (
                art3,
                cat_bea,
                "GENMATIKA Gelar Pilot Nasional AI & TIK Bersama 6 Sekolah Mitra",
                "genmatika-gelar-pilot-nasional-ai-tik-sekolah-mitra",
                "Kolaborasi lintas provinsi menghadirkan kurikulum berbasis proyek, CBT anti-cheat, dan pendampingan karier siswa.",
                "## Kolaborasi Pendidikan Digital Lintas Provinsi\n\nProgram pilot GENMATIKA resmi dimulai dengan melibatkan SMA, SMK, dan MA mitra di Jawa Barat, DKI Jakarta, Jawa Timur, DI Yogyakarta, Sulawesi Selatan, dan Sumatera Utara.\n\nSetiap sekolah memperoleh ruang kelola terisolasi (*SchoolScope*), bank materi terkurasi, serta sesi mentoring langsung bersama praktisi industri.",
                None,
                489,
            ),
        ];

        for (aid, cat_id, title, slug, excerpt, content, video_url, views) in articles_seed {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO articles (id, category_id, author_id, title, slug, excerpt, content, video_embed_url, status, views_count, published_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'published', $9, NOW())
                ON CONFLICT (slug) DO NOTHING
                "#,
                [
                    (*aid).into(),
                    (*cat_id).into(),
                    admin_id.into(),
                    (*title).into(),
                    (*slug).into(),
                    (*excerpt).into(),
                    (*content).into(),
                    (*video_url).into(),
                    (*views).into(),
                ],
            ))
            .await?;
        }

        // Tag links
        for (aid, tid) in [(art1, tag_gen), (art1, tag_prompt), (art2, tag_smk), (art3, tag_smk), (art3, tag_python)] {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO article_tags (article_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
                [aid.into(), tid.into()],
            ))
            .await?;
        }

        if let Some(sid) = siswa_id {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO article_comments (id, article_id, user_id, body, status) VALUES ($1, $2, $3, $4, 'visible')",
                [
                    Uuid::now_v7().into(),
                    art1.into(),
                    sid.into(),
                    "Kerangka RTF sangat membantu saat menyusun ringkasan belajar informatika di kelas!".into(),
                ],
            ))
            .await?;
        }
    }

    // 4. Upcoming Events (checked independently for idempotency)
    let events_check = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM events".to_string(),
        ))
        .await?;
    let has_events = events_check
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0)
        > 0;

    if !has_events {
        let events_seed: &[(&str, &str, &str, &str, i32)] = &[
            (
                "Webinar Nasional: Membangun Asisten Belajar AI yang Etis",
                "webinar-asisten-belajar-ai-etis",
                "Sesi interaktif bersama praktisi AI & guru informatika tentang pemanfaatan LLM secara bertanggung jawab.",
                "webinar",
                5,
            ),
            (
                "Bootcamp Python & Data Literacy Batch 5",
                "bootcamp-python-data-literacy-batch-5",
                "Pelatihan intensif 4 pekan berbasis proyek nyata dengan e-sertifikat QR terverifikasi.",
                "bootcamp",
                14,
            ),
            (
                "GENMATIKA AI Innovation Challenge 2026",
                "genmatika-ai-innovation-challenge-2026",
                "Kompetisi inovasi solusi digital tingkat SMA/SMK/MA se-Indonesia.",
                "competition",
                28,
            ),
        ];
        for (title, slug, desc, etype, days_ahead) in events_seed {
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO events (id, title, slug, description, event_type, start_at, end_at, registration_url, status)
                VALUES ($1, $2, $3, $4, $5, NOW() + ($6 || ' days')::interval, NOW() + ($7 || ' days')::interval, 'https://genmatika.id/daftar', 'published')
                ON CONFLICT (slug) DO NOTHING
                "#,
                [
                    Uuid::now_v7().into(),
                    (*title).into(),
                    (*slug).into(),
                    (*desc).into(),
                    (*etype).into(),
                    days_ahead.to_string().into(),
                    (days_ahead + 1).to_string().into(),
                ],
            ))
            .await?;
        }
    }

    // 5. Phase 1 LMS Curriculum (Modules, Lessons, Discussions, Rubric, Assignments, Basic Quiz)
    let mod_check = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM course_modules".to_string(),
        ))
        .await?;
    let has_modules = mod_check
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0)
        > 0;

    if !has_modules {
        let course_row = db
            .query_one_raw(Statement::from_string(
                DbBackend::Postgres,
                "SELECT id FROM courses WHERE slug = 'fondasi-ai-literacy' LIMIT 1".to_string(),
            ))
            .await?;

        if let Some(crow) = course_row {
            let course_id: Uuid = crow.try_get("", "id")?;

            // Learning Path
            let lp_id = Uuid::now_v7();
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO learning_paths (id, title, slug, description, is_published) VALUES ($1, $2, $3, $4, TRUE) ON CONFLICT (slug) DO NOTHING",
                [
                    lp_id.into(),
                    "Jalur AI Literacy & Prompt Engineering Pelajar".into(),
                    "jalur-ai-literacy-pelajar".into(),
                    "Mulai dari dasar cara kerja AI, etika digital, hingga merancang proyek AI produktif.".into(),
                ],
            ))
            .await?;
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO learning_path_courses (learning_path_id, course_id, order_index) VALUES ($1, $2, 1) ON CONFLICT DO NOTHING",
                [lp_id.into(), course_id.into()],
            ))
            .await?;

            // Module 1 & Module 2
            let mod1 = Uuid::now_v7();
            let mod2 = Uuid::now_v7();
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO course_modules (id, course_id, title, description, order_index) VALUES ($1, $2, $3, $4, 1)",
                [
                    mod1.into(),
                    course_id.into(),
                    "Modul 1: Mengenal Ekosistem AI & Cara Kerja LLM".into(),
                    "Memahami sejarah ringkas AI, perbedaan machine learning & generative AI, serta batasan model bahasa.".into(),
                ],
            ))
            .await?;
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO course_modules (id, course_id, title, description, order_index) VALUES ($1, $2, $3, $4, 2)",
                [
                    mod2.into(),
                    course_id.into(),
                    "Modul 2: Etika Digital, Verifikasi Fakta & Proyek Akhir".into(),
                    "Menerapkan prinsip etika AI, menghindari halusinasi, dan menyelesaikan proyek studi kasus sekolah.".into(),
                ],
            ))
            .await?;

            // Lessons (YouTube Video, Article, PDF, Live Class)
            let lesson1 = Uuid::now_v7();
            let lesson2 = Uuid::now_v7();
            let lesson3 = Uuid::now_v7();
            let lesson4 = Uuid::now_v7();

            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO lessons (id, module_id, title, lesson_type, content_markdown, video_provider, video_external_id, video_url, duration_minutes, order_index, is_preview)
                VALUES ($1, $2, $3, 'youtube_video', $4, 'youtube', 'aircAruvnKk', 'https://www.youtube.com/watch?v=aircAruvnKk', 18, 1, TRUE)
                "#,
                [
                    lesson1.into(),
                    mod1.into(),
                    "Video: Bagaimana Neural Network & AI Belajar?".into(),
                    "Tonton video pengantar visual mengenai cara kerja jaringan saraf tiruan dan catat 3 konsep utama yang Anda temukan.".into(),
                ],
            ))
            .await?;

            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO lessons (id, module_id, title, lesson_type, content_markdown, duration_minutes, order_index, is_preview)
                VALUES ($1, $2, $3, 'article', $4, 12, 2, FALSE)
                "#,
                [
                    lesson2.into(),
                    mod1.into(),
                    "Bacaan: Membedakan AI Prediktif vs Generative AI".into(),
                    "### Ringkasan Materi\n\n- **AI Prediktif** memprediksi angka atau kategori (misal rekomendasi materi atau deteksi spam).\n- **Generative AI** menghasilkan konten baru seperti teks, kode program, diagram, atau ringkasan.\n\n**Catatan Kritis:** Model bahasa memprediksi token berikutnya berdasarkan pola statistik, sehingga pengguna wajib melakukan *fact-checking*.".into(),
                ],
            ))
            .await?;

            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO lessons (id, module_id, title, lesson_type, content_markdown, pdf_url, duration_minutes, order_index, is_preview)
                VALUES ($1, $2, $3, 'pdf', $4, 'https://genmatika.id/assets/panduan-etika-ai-pelajar.pdf', 15, 1, FALSE)
                "#,
                [
                    lesson3.into(),
                    mod2.into(),
                    "Handout PDF: Checklist Etika AI & Privasi UU PDP".into(),
                    "Unduh dan pelajari lembar kerja evaluasi etika penggunaan AI untuk tugas sekolah dan kolaborasi proyek.".into(),
                ],
            ))
            .await?;

            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO lessons (id, module_id, title, lesson_type, content_markdown, live_meeting_url, duration_minutes, order_index, is_preview)
                VALUES ($1, $2, $3, 'live_link', $4, 'https://meet.google.com/genmatika-live-ai', 45, 2, FALSE)
                "#,
                [
                    lesson4.into(),
                    mod2.into(),
                    "Live Session: Klinik Proyek & Tanya Jawab Mentor".into(),
                    "Sesi sinkron mingguan bersama mentor GENMATIKA untuk membedah proyek akhir peserta.".into(),
                ],
            ))
            .await?;

            // Weighted Rubric + Criteria
            let rubric_id = Uuid::now_v7();
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO rubrics (id, name, description, version, created_by) VALUES ($1, $2, $3, 1, $4)",
                [
                    rubric_id.into(),
                    "Rubrik Proyek AI Literacy & Etika Digital".into(),
                    "Penilaian berbobot untuk proyek studi kasus pemanfaatan AI oleh pelajar.".into(),
                    admin_id.into(),
                ],
            ))
            .await?;

            let crit1 = Uuid::now_v7();
            let crit2 = Uuid::now_v7();
            let crit3 = Uuid::now_v7();
            for (cid, name, weight, desc, idx) in [
                (crit1, "Pemahaman Konsep AI", 40.0, "Ketepatan menjelaskan cara kerja dan batasan AI.", 1),
                (crit2, "Kualitas & Struktur Prompt", 35.0, "Kejelasan peran, konteks, dan iterasi perbaikan prompt.", 2),
                (crit3, "Etika & Verifikasi Sumber", 25.0, "Kepatuhan privasi data (tanpa PII) dan verifikasi fakta.", 3),
            ] {
                db.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "INSERT INTO rubric_criteria (id, rubric_id, criterion_name, weight, max_points, description, order_index) VALUES ($1, $2, $3, $4, 100.0, $5, $6)",
                    [cid.into(), rubric_id.into(), name.into(), weight.into(), desc.into(), idx.into()],
                ))
                .await?;
            }

            // Assignment
            let assign_id = Uuid::now_v7();
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO assignments (id, course_id, module_id, rubric_id, title, description, deadline_at, max_score)
                VALUES ($1, $2, $3, $4, $5, $6, NOW() + INTERVAL '14 days', 100.0)
                "#,
                [
                    assign_id.into(),
                    course_id.into(),
                    mod2.into(),
                    rubric_id.into(),
                    "Proyek Akhir: Merancang Panduan Belajar Berbantuan AI".into(),
                    "Buat 3 contoh prompt terstruktur untuk mata pelajaran pilihan Anda beserta dokumentasi verifikasi faktanya. Lampirkan tautan dokumen/repositori karya Anda.".into(),
                ],
            ))
            .await?;

            // Sample Submission & Forum Discussion
            if let Some(sid) = siswa_id {
                db.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    r#"
                    INSERT INTO submissions (id, assignment_id, user_id, submission_text, repo_or_demo_url, status)
                    VALUES ($1, $2, $3, $4, 'https://github.com/genmatika-student/ai-study-guide', 'submitted')
                    ON CONFLICT (assignment_id, user_id) DO NOTHING
                    "#,
                    [
                        Uuid::now_v7().into(),
                        assign_id.into(),
                        sid.into(),
                        "Saya menyusun 3 template prompt RTF untuk Fisika & Informatika kelas XI beserta tabel cek fakta terhadap buku Kemdikbud.".into(),
                    ],
                ))
                .await?;

                let disc1 = Uuid::now_v7();
                db.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "INSERT INTO course_discussions (id, course_id, lesson_id, user_id, body, is_resolved) VALUES ($1, $2, $3, $4, $5, TRUE)",
                    [
                        disc1.into(),
                        course_id.into(),
                        lesson1.into(),
                        sid.into(),
                        "Pak/Bu Mentor, bagaimana cara mudah membedakan halusinasi AI saat membuat ringkasan materi sejarah?".into(),
                    ],
                ))
                .await?;

                if let Some(mid) = mentor_id {
                    db.execute_raw(Statement::from_sql_and_values(
                        DbBackend::Postgres,
                        "INSERT INTO course_discussions (id, course_id, lesson_id, user_id, parent_id, body) VALUES ($1, $2, $3, $4, $5, $6)",
                        [
                            Uuid::now_v7().into(),
                            course_id.into(),
                            lesson1.into(),
                            mid.into(),
                            disc1.into(),
                            "Selalu minta AI menyertakan poin fakta spesifik (tahun, tokoh, sumber) lalu lakukan verifikasi silang minimal ke 2 referensi primer.".into(),
                        ],
                    ))
                    .await?;
                }
            }

            // Basic LMS Quiz
            let quiz_id = Uuid::now_v7();
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO lms_quizzes (id, course_id, module_id, title, description, passing_score, time_limit_minutes) VALUES ($1, $2, $3, $4, $5, 75.0, 10)",
                [
                    quiz_id.into(),
                    course_id.into(),
                    mod1.into(),
                    "Kuis Dasar: Literasi & Etika AI".into(),
                    "Uji pemahaman awal Anda sebelum melanjutkan ke proyek akhir.".into(),
                ],
            ))
            .await?;

            let quiz_qs: &[(&str, &str, i32, &str, i32)] = &[
                (
                    "Apa fungsi utama menetapkan 'Role' (Peran) dalam sebuah prompt AI?",
                    r#"["Membatasi panjang teks menjadi 1 kalimat","Mengarahkan gaya bahasa, sudut pandang, dan tingkat kedalaman penjelasan AI","Menghapus kebutuhan verifikasi fakta","Mengubah model bahasa menjadi database SQL"]"#,
                    1,
                    "Role memberi konteks perspektif agar jawaban AI selaras dengan audiens atau bidang studi.",
                    1,
                ),
                (
                    "Manakah tindakan yang PALING SESUAI dengan prinsip UU PDP saat memakai AI publik?",
                    r#"["Menyalin daftar lengkap NISN dan nomor HP siswa ke prompt","Menyamarkan/menghapus data pribadi (PII) sebelum memasukkan teks ke AI","Mengunggah kartu pelajar agar AI mengenali sekolah","Membagikan akun login ke seluruh kelas"]"#,
                    1,
                    "Data pribadi (PII) tidak boleh dikirim ke layanan AI eksternal tanpa penyamaran.",
                    2,
                ),
                (
                    "Apa yang dimaksud dengan 'halusinasi' pada Generative AI?",
                    r#"["AI menolak menjawab pertanyaan","AI menghasilkan informasi yang tampak meyakinkan namun keliru secara faktual","AI berjalan terlalu lambat","AI hanya mendukung bahasa Inggris"]"#,
                    1,
                    "Model generatif memprediksi pola bahasa, sehingga tetap bisa memproduksi klaim yang tidak akurat.",
                    3,
                ),
                (
                    "Pada arsitektur LMS GENMATIKA, kapan sebuah video lesson otomatis ditandai selesai?",
                    r#"["Saat video baru dibuka 1 detik","Saat progres tontonan mencapai ambang batas (≥ 85% durasi) atau ditandai selesai","Hanya setelah mengunduh file MP4","Setelah meninggalkan komentar"]"#,
                    1,
                    "Progres tontonan dilacak secara berkala melalui YouTube IFrame Player API.",
                    4,
                ),
            ];

            for (qtext, opts, correct_idx, expl, order_idx) in quiz_qs {
                db.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "INSERT INTO lms_quiz_questions (id, quiz_id, question_text, options_json, correct_option_index, explanation, order_index) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)",
                    [
                        Uuid::now_v7().into(),
                        quiz_id.into(),
                        (*qtext).into(),
                        (*opts).into(),
                        (*correct_idx).into(),
                        (*expl).into(),
                        (*order_idx).into(),
                    ],
                ))
                .await?;
            }
        }
    }

    Ok(())
}

fn seed_opt(label: &str, text: &str, correct: bool) -> QuestionOptionInput {
    QuestionOptionInput {
        option_label: Some(label.to_string()),
        option_text: text.to_string(),
        is_correct: Some(correct),
        match_pair_key: None,
        order_index: None,
    }
}

fn seed_match_opt(label: &str, text: &str, pair_key: &str) -> QuestionOptionInput {
    QuestionOptionInput {
        option_label: Some(label.to_string()),
        option_text: text.to_string(),
        is_correct: Some(false),
        match_pair_key: Some(pair_key.to_string()),
        order_index: None,
    }
}

fn seed_q_input(qid: Uuid, points: f64, order: i32) -> ExamQuestionInput {
    ExamQuestionInput {
        question_id: qid,
        points: Some(points),
        order_index: Some(order),
    }
}

/// Phase 2 idempotent seed: Exam Manager demo account, 6-type Question Bank,
/// GM-EXAM packages (global tryout, certification with essay, school-scoped).
pub async fn seed_phase2_data(db: &DatabaseConnection) -> AppResult<()> {
    let _seed_guard = PHASE2_SEED_LOCK.lock().await;

    // 1. Ensure demo exam_manager account exists (password: password123)
    let existing_mgr = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM users WHERE email = 'exammgr@genmatika.id' LIMIT 1".to_string(),
        ))
        .await?;
    if existing_mgr.is_none() {
        let mgr_id = Uuid::now_v7();
        let mgr_hash = hash_password("password123")?;
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO users (id, full_name, email, password_hash, status, email_verified_at)
            VALUES ($1, $2, $3, $4, 'active', NOW())
            ON CONFLICT (email) DO NOTHING
            "#,
            [
                mgr_id.into(),
                "Rangga Mahendra, S.Kom".into(),
                "exammgr@genmatika.id".into(),
                mgr_hash.into(),
            ],
        ))
        .await?;
        let mgr_row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM users WHERE email = $1",
                ["exammgr@genmatika.id".into()],
            ))
            .await?
            .unwrap();
        let actual_mgr_id: Uuid = mgr_row.try_get("", "id")?;
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO user_roles (user_id, role_id)
            SELECT $1, id FROM roles WHERE code = 'exam_manager'
            ON CONFLICT DO NOTHING
            "#,
            [actual_mgr_id.into()],
        ))
        .await?;
    }

    // 2. Only seed bank/exams once
    let q_count_row = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM questions".to_string(),
        ))
        .await?;
    let q_count: i64 = q_count_row
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0);

    if q_count == 0 {
        let admin_row = db
            .query_one_raw(Statement::from_string(
                DbBackend::Postgres,
                "SELECT id FROM users WHERE email = 'admin@genmatika.id' LIMIT 1".to_string(),
            ))
            .await?;
        let Some(admin_row) = admin_row else {
            return Ok(());
        };
        let admin_id: Uuid = admin_row.try_get("", "id")?;
        let admin = AuthUser {
            user_id: admin_id,
            full_name: "Dr. Rofi Pratama".to_string(),
            email: "admin@genmatika.id".to_string(),
            roles: vec!["super_admin".to_string()],
            permissions: vec![],
        };

        // Q1 — multiple_choice
        let q_mc = exam_service::create_question(
            db,
            &admin,
            CreateQuestionRequest {
                category_code: Some("ai-literacy".to_string()),
                competency_tag: Some("Literasi AI".to_string()),
                difficulty: Some("easy".to_string()),
                question_type: "multiple_choice".to_string(),
                question_text: "Apa fungsi utama menetapkan 'Role' (Peran) dalam sebuah prompt AI?"
                    .to_string(),
                answer_key_json: Some(json!({})),
                explanation: Some(
                    "Role memberi konteks perspektif agar jawaban AI selaras dengan audiens atau bidang studi."
                        .to_string(),
                ),
                rubric_id: None,
                options: Some(vec![
                    seed_opt("A", "Membatasi panjang teks menjadi 1 kalimat", false),
                    seed_opt(
                        "B",
                        "Mengarahkan gaya bahasa, sudut pandang, dan tingkat kedalaman penjelasan AI",
                        true,
                    ),
                    seed_opt("C", "Menghapus kebutuhan verifikasi fakta", false),
                    seed_opt("D", "Mengubah model bahasa menjadi database SQL", false),
                ]),
            },
        )
        .await?;

        // Q2 — true_false
        let q_tf = exam_service::create_question(
            db,
            &admin,
            CreateQuestionRequest {
                category_code: Some("ai-literacy".to_string()),
                competency_tag: Some("Etika & Verifikasi".to_string()),
                difficulty: Some("easy".to_string()),
                question_type: "true_false".to_string(),
                question_text: "Model generatif selalu menghasilkan informasi faktual yang 100% akurat tanpa perlu verifikasi."
                    .to_string(),
                answer_key_json: Some(json!({})),
                explanation: Some(
                    "Model generatif memprediksi pola bahasa sehingga tetap dapat menghasilkan klaim yang keliru (halusinasi)."
                        .to_string(),
                ),
                rubric_id: None,
                options: Some(vec![
                    seed_opt("Benar", "Benar", false),
                    seed_opt("Salah", "Salah", true),
                ]),
            },
        )
        .await?;

        // Q3 — complex_multiple_choice
        let q_complex = exam_service::create_question(
            db,
            &admin,
            CreateQuestionRequest {
                category_code: Some("digital-ethics".to_string()),
                competency_tag: Some("Etika Digital".to_string()),
                difficulty: Some("medium".to_string()),
                question_type: "complex_multiple_choice".to_string(),
                question_text: "Manakah tindakan yang sesuai dengan prinsip UU PDP saat menggunakan layanan AI publik? (Pilih lebih dari satu)"
                    .to_string(),
                answer_key_json: Some(json!({})),
                explanation: Some(
                    "Data pribadi (PII) harus disamarkan atau dihapus sebelum dikirim ke layanan AI eksternal."
                        .to_string(),
                ),
                rubric_id: None,
                options: Some(vec![
                    seed_opt("A", "Menyamarkan data pribadi (PII) sebelum dimasukkan ke prompt", true),
                    seed_opt("B", "Membagikan akun login kepada seluruh kelas", false),
                    seed_opt("C", "Menghapus NISN dan nomor HP dari teks yang diunggah", true),
                    seed_opt("D", "Mengunggah kartu pelajar agar AI mengenali sekolah", false),
                ]),
            },
        )
        .await?;

        // Q4 — short_answer
        let q_short = exam_service::create_question(
            db,
            &admin,
            CreateQuestionRequest {
                category_code: Some("ai-literacy".to_string()),
                competency_tag: Some("Literasi AI".to_string()),
                difficulty: Some("easy".to_string()),
                question_type: "short_answer".to_string(),
                question_text: "Sebutkan singkatan 3 huruf dalam bahasa Inggris untuk model bahasa besar yang menjadi dasar ChatGPT."
                    .to_string(),
                answer_key_json: Some(json!({
                    "accepted_answers": ["LLM", "Large Language Model"],
                    "case_sensitive": false
                })),
                explanation: Some(
                    "LLM adalah singkatan dari Large Language Model (Model Bahasa Besar).".to_string(),
                ),
                rubric_id: None,
                options: None,
            },
        )
        .await?;

        // Q5 — matching
        let q_match = exam_service::create_question(
            db,
            &admin,
            CreateQuestionRequest {
                category_code: Some("ai-literacy".to_string()),
                competency_tag: Some("Kolaborasi & Peran Digital".to_string()),
                difficulty: Some("medium".to_string()),
                question_type: "matching".to_string(),
                question_text: "Jodohkan peran dalam alur kerja AI dengan contoh tugasnya."
                    .to_string(),
                answer_key_json: Some(json!({})),
                explanation: Some(
                    "Prompt Engineer merancang instruksi; Data Analyst mengolah data menjadi visualisasi."
                        .to_string(),
                ),
                rubric_id: None,
                options: Some(vec![
                    seed_match_opt("L1", "Prompt Engineer", "pair_prompt"),
                    seed_match_opt(
                        "R1",
                        "Merancang instruksi & konteks agar output AI terarah",
                        "pair_prompt",
                    ),
                    seed_match_opt("L2", "Data Analyst", "pair_data"),
                    seed_match_opt(
                        "R2",
                        "Membersihkan data dan menyusun visualisasi interaktif",
                        "pair_data",
                    ),
                ]),
            },
        )
        .await?;

        // Q6 — essay
        let q_essay = exam_service::create_question(
            db,
            &admin,
            CreateQuestionRequest {
                category_code: Some("digital-ethics".to_string()),
                competency_tag: Some("Etika & Verifikasi".to_string()),
                difficulty: Some("hard".to_string()),
                question_type: "essay".to_string(),
                question_text: "Jelaskan langkah-langkah verifikasi fakta ketika Anda menggunakan AI generatif untuk menyusun rangkuman materi pelajaran. Sertakan minimal 3 langkah konkret."
                    .to_string(),
                answer_key_json: Some(json!({
                    "guidelines": "Minimal 3 langkah: cek sumber primer, cross-check 2 referensi, verifikasi angka/tanggal/nama, dan catat keterbatasan AI."
                })),
                explanation: Some(
                    "Jawaban kuat memuat langkah verifikasi konkret dan kesadaran atas keterbatasan model generatif."
                        .to_string(),
                ),
                rubric_id: None,
                options: None,
            },
        )
        .await?;

        // Q7 — multiple_choice (Python)
        let q_python = exam_service::create_question(
            db,
            &admin,
            CreateQuestionRequest {
                category_code: Some("coding".to_string()),
                competency_tag: Some("Pemrograman Python".to_string()),
                difficulty: Some("easy".to_string()),
                question_type: "multiple_choice".to_string(),
                question_text: "Manakah sintaks Python yang tepat untuk mengulang sebuah blok kode sebanyak 5 kali?"
                    .to_string(),
                answer_key_json: Some(json!({})),
                explanation: Some("Python menggunakan `for i in range(5):` untuk iterasi 5 kali.".to_string()),
                rubric_id: None,
                options: Some(vec![
                    seed_opt("A", "for i in range(5):", true),
                    seed_opt("B", "loop 5 times:", false),
                    seed_opt("C", "repeat (5) {}", false),
                    seed_opt("D", "foreach i = 0..5", false),
                ]),
            },
        )
        .await?;

        // Q8 — complex_multiple_choice (Data)
        let q_data = exam_service::create_question(
            db,
            &admin,
            CreateQuestionRequest {
                category_code: Some("data".to_string()),
                competency_tag: Some("Data & Visualisasi".to_string()),
                difficulty: Some("medium".to_string()),
                question_type: "complex_multiple_choice".to_string(),
                question_text: "Manakah prinsip visualisasi data yang baik? (Pilih lebih dari satu)"
                    .to_string(),
                answer_key_json: Some(json!({})),
                explanation: Some(
                    "Visualisasi yang baik memilih bentuk grafik sesuai data serta menyertakan label dan satuan yang jelas."
                        .to_string(),
                ),
                rubric_id: None,
                options: Some(vec![
                    seed_opt("A", "Gunakan grafik yang sesuai dengan jenis data", true),
                    seed_opt("B", "Maksimalkan warna mencolok di semua elemen", false),
                    seed_opt("C", "Sertakan label dan satuan yang jelas", true),
                    seed_opt("D", "Hilangkan judul agar tampilan bersih", false),
                ]),
            },
        )
        .await?;

        // Resolve course & school references
        let course_id: Option<Uuid> = db
            .query_one_raw(Statement::from_string(
                DbBackend::Postgres,
                "SELECT id FROM courses WHERE slug = 'fondasi-ai-literacy' LIMIT 1".to_string(),
            ))
            .await?
            .and_then(|r| r.try_get("", "id").ok());
        let sman1_id: Option<Uuid> = db
            .query_one_raw(Statement::from_string(
                DbBackend::Postgres,
                "SELECT id FROM schools WHERE npsn = '20219271' LIMIT 1".to_string(),
            ))
            .await?
            .and_then(|r| r.try_get("", "id").ok());

        // Exam 1 — Global Tryout (objective only)
        exam_service::create_exam(
            db,
            &admin,
            CreateExamRequest {
                title: "Tryout Nasional Literasi AI & TIK 2026".to_string(),
                description: Some(
                    "Simulasi CBT nasional lintas sekolah: 7 soal objektif dengan timer server, anti-cheat, dan analitik kompetensi."
                        .to_string(),
                ),
                course_id: None,
                school_id: None,
                exam_type: Some("tryout".to_string()),
                duration_minutes: Some(45),
                passing_score: Some(75.0),
                max_attempts: Some(3),
                is_randomized: Some(true),
                strict_anticheat: Some(true),
                max_cheat_warnings: Some(3),
                start_time: None,
                end_time: None,
                status: Some("published".to_string()),
                questions: vec![
                    seed_q_input(q_mc.id, 10.0, 1),
                    seed_q_input(q_tf.id, 10.0, 2),
                    seed_q_input(q_complex.id, 15.0, 3),
                    seed_q_input(q_short.id, 10.0, 4),
                    seed_q_input(q_match.id, 20.0, 5),
                    seed_q_input(q_python.id, 15.0, 6),
                    seed_q_input(q_data.id, 20.0, 7),
                ],
            },
        )
        .await?;

        // Exam 2 — Certification CBT (all 6 types incl. essay, strict anti-cheat)
        exam_service::create_exam(
            db,
            &admin,
            CreateExamRequest {
                title: "Ujian Sertifikasi Kompetensi AI Literacy (CBT)".to_string(),
                description: Some(
                    "Ujian sertifikasi resmi mencakup 6 tipe soal termasuk esai. Anti-cheat ketat aktif; kelulusan otomatis menerbitkan E-Sertifikat ber-QR Code."
                        .to_string(),
                ),
                course_id,
                school_id: None,
                exam_type: Some("certification".to_string()),
                duration_minutes: Some(90),
                passing_score: Some(75.0),
                max_attempts: Some(1),
                is_randomized: Some(true),
                strict_anticheat: Some(true),
                max_cheat_warnings: Some(3),
                start_time: None,
                end_time: None,
                status: Some("published".to_string()),
                questions: vec![
                    seed_q_input(q_mc.id, 15.0, 1),
                    seed_q_input(q_tf.id, 10.0, 2),
                    seed_q_input(q_complex.id, 15.0, 3),
                    seed_q_input(q_short.id, 10.0, 4),
                    seed_q_input(q_match.id, 20.0, 5),
                    seed_q_input(q_essay.id, 30.0, 6),
                ],
            },
        )
        .await?;

        // Exam 3 — School-scoped exam (SMAN 1 Nusantara Bandung)
        if let Some(school_id) = sman1_id {
            exam_service::create_exam(
                db,
                &admin,
                CreateExamRequest {
                    title: "Asesmen Tengah Semester TIK — SMAN 1 Nusantara".to_string(),
                    description: Some(
                        "Paket asesmen khusus siswa SMAN 1 Nusantara Bandung (terisolasi SchoolScope)."
                            .to_string(),
                    ),
                    course_id: None,
                    school_id: Some(school_id),
                    exam_type: Some("midterm".to_string()),
                    duration_minutes: Some(30),
                    passing_score: Some(70.0),
                    max_attempts: Some(2),
                    is_randomized: Some(true),
                    strict_anticheat: Some(true),
                    max_cheat_warnings: Some(2),
                    start_time: None,
                    end_time: None,
                    status: Some("published".to_string()),
                    questions: vec![
                        seed_q_input(q_mc.id, 25.0, 1),
                        seed_q_input(q_tf.id, 25.0, 2),
                        seed_q_input(q_python.id, 25.0, 3),
                        seed_q_input(q_data.id, 25.0, 4),
                    ],
                },
            )
            .await?;
        }
    }

    // 3. Backfill Phase-2 metadata for pre-existing seeded certificates
    let _ = db
        .execute_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            UPDATE certificates c
            SET title = 'Sertifikat Kompetensi: ' || COALESCE(
                (SELECT title FROM courses WHERE id = c.course_id),
                (SELECT title FROM exams WHERE id = c.exam_id),
                'GENMATIKA'
            )
            WHERE c.title = ''
            "#.to_string(),
        ))
        .await;
    let _ = db
        .execute_raw(Statement::from_string(
            DbBackend::Postgres,
            "UPDATE certificates SET description = 'Diterbitkan oleh GENMATIKA — Generasi Terampil AI & TIK setelah peserta menyelesaikan program dan/atau ujian kompetensi.' WHERE description = ''".to_string(),
        ))
        .await;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_is_seed_demo_enabled_truthy_and_falsy_values() {
        for raw in ["true", "TRUE", "True", "  true  ", "1", "yes", "YES", "Yes"] {
            assert!(
                is_seed_demo_enabled(Some(raw)),
                "expected '{raw}' to be truthy"
            );
        }
        for raw in ["false", "FALSE", "0", "no", "", "   ", "enabled"] {
            assert!(
                !is_seed_demo_enabled(Some(raw)),
                "expected '{raw}' to be falsy"
            );
        }
        assert!(!is_seed_demo_enabled(None));
    }

    #[test]
    fn test_should_seed_demo_data_by_environment_and_flag() {
        assert!(should_seed_demo_data(&Environment::Development, None));
        assert!(should_seed_demo_data(&Environment::Development, Some("false")));
        assert!(!should_seed_demo_data(&Environment::Production, None));
        assert!(!should_seed_demo_data(&Environment::Production, Some("false")));
        assert!(should_seed_demo_data(&Environment::Production, Some("true")));
        assert!(should_seed_demo_data(&Environment::Production, Some("1")));
        assert!(should_seed_demo_data(&Environment::Production, Some("YES")));
        assert!(!should_seed_demo_data(&Environment::Test, None));
        assert!(should_seed_demo_data(&Environment::Test, Some("true")));
    }
}
