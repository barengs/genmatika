use chrono::{DateTime, Datelike, Utc};
use qrcode::render::svg;
use qrcode::{EcLevel, QrCode};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, TransactionTrait};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    dto::{PaginationMeta, TableQuery},
    error::{AppError, AppResult},
    middlewares::{AuthUser, require_any_role},
};

fn public_app_url() -> String {
    std::env::var("PUBLIC_APP_URL")
        .unwrap_or_else(|_| "http://localhost:3000".to_string())
        .trim_end_matches('/')
        .to_string()
}

fn is_certificate_manager(user: &AuthUser) -> bool {
    user.has_role("super_admin")
        || user.has_any_role(&["admin", "exam_manager", "course_manager"])
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CertificateDto {
    pub id: Uuid,
    pub certificate_number: String,
    pub verification_code: String,
    pub title: String,
    pub description: String,
    pub user_id: Uuid,
    pub user_name: String,
    pub course_id: Option<Uuid>,
    pub course_title: Option<String>,
    pub exam_id: Option<Uuid>,
    pub exam_title: Option<String>,
    pub score: Option<f64>,
    pub issued_at: DateTime<Utc>,
    pub revoked_at: Option<DateTime<Utc>>,
    pub is_valid: bool,
    pub file_id: Option<Uuid>,
    pub verification_url: String,
    pub qr_svg_url: String,
    pub pdf_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PublicCertificateVerificationDto {
    pub valid: bool,
    pub revoked: bool,
    pub certificate_number: String,
    pub verification_code: String,
    pub holder_name: String,
    pub title: String,
    pub description: String,
    pub course_title: Option<String>,
    pub exam_title: Option<String>,
    pub score: Option<f64>,
    pub issued_at: DateTime<Utc>,
    pub revoked_at: Option<DateTime<Utc>>,
    pub issuer: String,
    pub verification_url: String,
    pub qr_svg_url: String,
    pub pdf_url: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct IssueCertificateRequest {
    pub user_id: Uuid,
    pub course_id: Option<Uuid>,
    pub exam_id: Option<Uuid>,
    pub title: Option<String>,
    pub description: Option<String>,
    pub score: Option<f64>,
}

struct CertificateRow {
    dto: CertificateDto,
}

fn map_certificate_row(row: &sea_orm::QueryResult) -> AppResult<CertificateRow> {
    let revoked_at: Option<DateTime<Utc>> = row.try_get("", "revoked_at")?;
    let verification_code: String = row.try_get("", "verification_code")?;
    let base = public_app_url();
    let verify_url = format!("{base}/verify/{verification_code}");
    Ok(CertificateRow {
        dto: CertificateDto {
            id: row.try_get("", "id")?,
            certificate_number: row.try_get("", "certificate_number")?,
            verification_code: verification_code.clone(),
            title: row.try_get("", "title")?,
            description: row.try_get("", "description")?,
            user_id: row.try_get("", "user_id")?,
            user_name: row.try_get("", "user_name")?,
            course_id: row.try_get("", "course_id")?,
            course_title: row.try_get("", "course_title")?,
            exam_id: row.try_get("", "exam_id")?,
            exam_title: row.try_get("", "exam_title")?,
            score: row.try_get("", "score")?,
            issued_at: row.try_get("", "issued_at")?,
            revoked_at,
            is_valid: revoked_at.is_none(),
            file_id: row.try_get("", "file_id")?,
            verification_url: verify_url,
            qr_svg_url: format!("/api/v1/public/certificates/verify/{verification_code}/qr.svg"),
            pdf_url: format!("/api/v1/public/certificates/verify/{verification_code}/pdf"),
        },
    })
}

const CERTIFICATE_SELECT: &str = r#"
    SELECT
        c.id, c.user_id, u.full_name AS user_name,
        c.course_id, co.title AS course_title,
        c.exam_id, e.title AS exam_title,
        c.certificate_number, c.verification_code,
        c.title, c.description, c.score::float8 AS score,
        c.issued_at, c.revoked_at, c.file_id
    FROM certificates c
    INNER JOIN users u ON u.id = c.user_id
    LEFT JOIN courses co ON co.id = c.course_id
    LEFT JOIN exams e ON e.id = c.exam_id
"#;

async fn fetch_certificate_row(db: &DatabaseConnection, certificate_id: Uuid) -> AppResult<CertificateRow> {
    let sql = format!("{CERTIFICATE_SELECT} WHERE c.id = $1 LIMIT 1");
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            sql,
            [certificate_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Sertifikat tidak ditemukan".to_string()))?;
    map_certificate_row(&row)
}

pub async fn get_certificate_by_exam(
    db: &DatabaseConnection,
    user_id: Uuid,
    exam_id: Uuid,
) -> AppResult<Option<CertificateDto>> {
    let sql = format!(
        "{CERTIFICATE_SELECT} WHERE c.user_id = $1 AND c.exam_id = $2 AND c.revoked_at IS NULL ORDER BY c.issued_at DESC LIMIT 1"
    );
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            sql,
            [user_id.into(), exam_id.into()],
        ))
        .await?;
    match row {
        Some(r) => Ok(Some(map_certificate_row(&r)?.dto)),
        None => Ok(None),
    }
}

pub async fn fetch_certificate_by_code_row(
    db: &DatabaseConnection,
    verification_code: &str,
) -> AppResult<CertificateDto> {
    let sql = format!("{CERTIFICATE_SELECT} WHERE c.verification_code = $1 LIMIT 1");
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            sql,
            [verification_code.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Kode verifikasi sertifikat tidak ditemukan".to_string()))?;
    Ok(map_certificate_row(&row)?.dto)
}

fn default_certificate_title(course_title: Option<&str>, exam_title: Option<&str>) -> String {
    if let Some(t) = course_title {
        return format!("Sertifikat Kompetensi: {t}");
    }
    if let Some(t) = exam_title {
        return format!("Sertifikat Kompetensi: {t}");
    }
    "Sertifikat Kompetensi GENMATIKA".to_string()
}

async fn issue_internal(
    db: &DatabaseConnection,
    user_id: Uuid,
    course_id: Option<Uuid>,
    exam_id: Option<Uuid>,
    title_override: Option<String>,
    description_override: Option<String>,
    score: Option<f64>,
) -> AppResult<CertificateDto> {
    // Idempotent: return existing active certificate for the same user + exam/course.
    let existing = if let Some(eid) = exam_id {
        db.query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("{CERTIFICATE_SELECT} WHERE c.user_id = $1 AND c.exam_id = $2 AND c.revoked_at IS NULL ORDER BY c.issued_at DESC LIMIT 1"),
            [user_id.into(), eid.into()],
        ))
        .await?
    } else if let Some(cid) = course_id {
        db.query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("{CERTIFICATE_SELECT} WHERE c.user_id = $1 AND c.course_id = $2 AND c.exam_id IS NULL AND c.revoked_at IS NULL ORDER BY c.issued_at DESC LIMIT 1"),
            [user_id.into(), cid.into()],
        ))
        .await?
    } else {
        None
    };
    if let Some(row) = existing {
        return Ok(map_certificate_row(&row)?.dto);
    }

    // Validate owner user
    let user_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, full_name FROM users WHERE id = $1",
            [user_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Pengguna penerima sertifikat tidak ditemukan".to_string()))?;
    let holder_name: String = user_row.try_get("", "full_name")?;

    // Resolve course & exam titles
    let mut course_title: Option<String> = None;
    let mut resolved_course_id = course_id;
    if let Some(cid) = course_id {
        if let Some(crow) = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT title FROM courses WHERE id = $1",
                [cid.into()],
            ))
            .await?
        {
            course_title = Some(crow.try_get("", "title")?);
        } else {
            return Err(AppError::NotFound("Course tidak ditemukan untuk penerbitan sertifikat".to_string()));
        }
    }

    let mut exam_title: Option<String> = None;
    if let Some(eid) = exam_id {
        if let Some(erow) = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT title, course_id FROM exams WHERE id = $1",
                [eid.into()],
            ))
            .await?
        {
            exam_title = Some(erow.try_get("", "title")?);
            let exam_course_id: Option<Uuid> = erow.try_get("", "course_id")?;
            if resolved_course_id.is_none() {
                resolved_course_id = exam_course_id;
                if let Some(cid) = resolved_course_id {
                    if let Some(crow) = db
                        .query_one_raw(Statement::from_sql_and_values(
                            DbBackend::Postgres,
                            "SELECT title FROM courses WHERE id = $1",
                            [cid.into()],
                        ))
                        .await?
                    {
                        course_title = Some(crow.try_get("", "title")?);
                    }
                }
            }
        } else {
            return Err(AppError::NotFound("Ujian tidak ditemukan untuk penerbitan sertifikat".to_string()));
        }
    }

    let title = title_override
        .filter(|t| !t.trim().is_empty())
        .unwrap_or_else(|| default_certificate_title(course_title.as_deref(), exam_title.as_deref()));
    let description = description_override.unwrap_or_else(|| {
        if let Some(ref et) = exam_title {
            format!("Diterbitkan atas kelulusan ujian CBT: {et}.")
        } else {
            "Diterbitkan atas penyelesaian program pembelajaran GENMATIKA.".to_string()
        }
    });

    let issued_at = Utc::now();
    let year = issued_at.year();

    // Sequential certificate number from PostgreSQL sequence
    let seq_row = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT nextval('certificate_number_seq')::bigint AS seq".to_string(),
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal membuat nomor sertifikat".to_string()))?;
    let seq: i64 = seq_row.try_get("", "seq")?;
    let certificate_number = format!("GM-{year}-{seq:06}");

    let verification_code = format!(
        "GM-VERIFY-{}",
        Uuid::new_v4().simple().to_string()[..12].to_uppercase()
    );

    let verify_url = format!("{}/verify/{verification_code}", public_app_url());
    let pdf_bytes = build_certificate_pdf(
        &holder_name,
        &title,
        &certificate_number,
        &verification_code,
        issued_at,
        &verify_url,
    );

    let file_id = Uuid::now_v7();
    let storage_key = format!("certificates/{verification_code}.pdf");
    let file_name = format!("Sertifikat-{certificate_number}.pdf");

    // Insert file metadata + certificate in one transaction
    let txn = db.begin().await?;
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO files (id, owner_id, bucket, storage_key, original_name, mime_type, file_size_bytes, visibility)
        VALUES ($1, $2, 'certificates', $3, $4, 'application/pdf', $5, 'public')
        "#,
        [
            file_id.into(),
            user_id.into(),
            storage_key.into(),
            file_name.into(),
            (pdf_bytes.len() as i64).into(),
        ],
    ))
    .await?;

    let cert_id = Uuid::now_v7();
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO certificates
            (id, user_id, course_id, exam_id, certificate_number, verification_code, issued_at, file_id, title, description, score)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        "#,
        [
            cert_id.into(),
            user_id.into(),
            resolved_course_id.into(),
            exam_id.into(),
            certificate_number.into(),
            verification_code.into(),
            issued_at.into(),
            file_id.into(),
            title.into(),
            description.into(),
            score.into(),
        ],
    ))
    .await?;
    txn.commit().await?;

    Ok(fetch_certificate_row(db, cert_id).await?.dto)
}

/// Issue (idempotently) a certificate when a learner completes a course.
pub async fn issue_for_course(
    db: &DatabaseConnection,
    user_id: Uuid,
    course_id: Uuid,
) -> AppResult<Option<CertificateDto>> {
    match issue_internal(db, user_id, Some(course_id), None, None, None, None).await {
        Ok(c) => Ok(Some(c)),
        Err(AppError::NotFound(_)) => Ok(None),
        Err(e) => Err(e),
    }
}

/// Issue (idempotently) a certificate when a learner passes an exam.
pub async fn issue_for_exam(
    db: &DatabaseConnection,
    user_id: Uuid,
    exam_id: Uuid,
    score: f64,
) -> AppResult<Option<CertificateDto>> {
    match issue_internal(db, user_id, None, Some(exam_id), None, None, Some(score)).await {
        Ok(c) => Ok(Some(c)),
        Err(AppError::NotFound(_)) => Ok(None),
        Err(e) => Err(e),
    }
}

pub async fn issue_manual(
    db: &DatabaseConnection,
    actor: &AuthUser,
    req: IssueCertificateRequest,
) -> AppResult<CertificateDto> {
    require_any_role(actor, &["super_admin", "admin", "exam_manager", "course_manager"])?;
    if req.course_id.is_none() && req.exam_id.is_none() {
        return Err(AppError::Validation(
            "Sertifikat manual memerlukan course_id atau exam_id".to_string(),
        ));
    }
    issue_internal(
        db,
        req.user_id,
        req.course_id,
        req.exam_id,
        req.title,
        req.description,
        req.score,
    )
    .await
}

pub async fn list_certificates(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    query: &TableQuery,
    include_all: bool,
) -> AppResult<(Vec<CertificateDto>, PaginationMeta)> {
    let can_view_all = include_all && is_certificate_manager(viewer);
    let mut where_clauses: Vec<String> = Vec::new();
    let mut params: Vec<sea_orm::Value> = Vec::new();

    if !can_view_all {
        params.push(viewer.user_id.into());
        where_clauses.push(format!("c.user_id = ${}", params.len()));
    }

    if let Some(ref search) = query.search {
        let trimmed = search.trim();
        if !trimmed.is_empty() {
            params.push(format!("%{trimmed}%").into());
            let idx = params.len();
            where_clauses.push(format!(
                "(c.certificate_number ILIKE ${idx} OR c.verification_code ILIKE ${idx} OR c.title ILIKE ${idx} OR u.full_name ILIKE ${idx})"
            ));
        }
    }

    if let Some(ref status) = query.status {
        match status.as_str() {
            "valid" | "active" => where_clauses.push("c.revoked_at IS NULL".to_string()),
            "revoked" => where_clauses.push("c.revoked_at IS NOT NULL".to_string()),
            _ => {}
        }
    }

    let where_sql = if where_clauses.is_empty() {
        "1=1".to_string()
    } else {
        where_clauses.join(" AND ")
    };

    let count_sql = format!(
        "SELECT COUNT(*)::bigint AS total FROM certificates c INNER JOIN users u ON u.id = c.user_id WHERE {where_sql}"
    );
    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            count_sql,
            params.clone(),
        ))
        .await?;
    let total: i64 = count_row.map(|r| r.try_get("", "total").unwrap_or(0)).unwrap_or(0);

    params.push((query.normalized_per_page() as i64).into());
    let limit_idx = params.len();
    params.push((query.offset() as i64).into());
    let offset_idx = params.len();

    let sql = format!(
        "{CERTIFICATE_SELECT} WHERE {where_sql} ORDER BY c.issued_at DESC LIMIT ${limit_idx} OFFSET ${offset_idx}"
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, params))
        .await?;

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(map_certificate_row(&row)?.dto);
    }

    let meta = PaginationMeta::new(query.normalized_page(), query.normalized_per_page(), total as u64);
    Ok((items, meta))
}

pub async fn get_certificate_for_viewer(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    certificate_id: Uuid,
) -> AppResult<CertificateDto> {
    let dto = fetch_certificate_row(db, certificate_id).await?.dto;
    if dto.user_id != viewer.user_id && !is_certificate_manager(viewer) {
        return Err(AppError::Forbidden(
            "Anda tidak berhak mengakses sertifikat pengguna lain".to_string(),
        ));
    }
    Ok(dto)
}

pub async fn verify_public(
    db: &DatabaseConnection,
    verification_code: &str,
) -> AppResult<PublicCertificateVerificationDto> {
    let dto = fetch_certificate_by_code_row(db, verification_code).await?;
    Ok(PublicCertificateVerificationDto {
        valid: dto.revoked_at.is_none(),
        revoked: dto.revoked_at.is_some(),
        certificate_number: dto.certificate_number,
        verification_code: dto.verification_code,
        holder_name: dto.user_name,
        title: dto.title,
        description: dto.description,
        course_title: dto.course_title,
        exam_title: dto.exam_title,
        score: dto.score,
        issued_at: dto.issued_at,
        revoked_at: dto.revoked_at,
        issuer: "GENMATIKA — Generasi Terampil AI & TIK".to_string(),
        verification_url: dto.verification_url,
        qr_svg_url: dto.qr_svg_url,
        pdf_url: dto.pdf_url,
    })
}

pub async fn revoke_certificate(
    db: &DatabaseConnection,
    actor: &AuthUser,
    certificate_id: Uuid,
) -> AppResult<CertificateDto> {
    require_any_role(actor, &["super_admin", "admin", "exam_manager", "course_manager"])?;
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE certificates SET revoked_at = COALESCE(revoked_at, NOW()) WHERE id = $1 RETURNING id",
            [certificate_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Sertifikat tidak ditemukan".to_string()))?;
    let _: Uuid = row.try_get("", "id")?;
    Ok(fetch_certificate_row(db, certificate_id).await?.dto)
}

pub async fn certificate_pdf_by_code(
    db: &DatabaseConnection,
    verification_code: &str,
) -> AppResult<(String, Vec<u8>)> {
    let dto = fetch_certificate_by_code_row(db, verification_code).await?;
    let bytes = build_certificate_pdf(
        &dto.user_name,
        &dto.title,
        &dto.certificate_number,
        &dto.verification_code,
        dto.issued_at,
        &dto.verification_url,
    );
    Ok((format!("Sertifikat-{}.pdf", dto.certificate_number), bytes))
}

pub async fn certificate_pdf_for_viewer(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    certificate_id: Uuid,
) -> AppResult<(String, Vec<u8>)> {
    let dto = get_certificate_for_viewer(db, viewer, certificate_id).await?;
    let bytes = build_certificate_pdf(
        &dto.user_name,
        &dto.title,
        &dto.certificate_number,
        &dto.verification_code,
        dto.issued_at,
        &dto.verification_url,
    );
    Ok((format!("Sertifikat-{}.pdf", dto.certificate_number), bytes))
}

pub async fn certificate_qr_svg_by_code(
    db: &DatabaseConnection,
    verification_code: &str,
) -> AppResult<String> {
    let dto = fetch_certificate_by_code_row(db, verification_code).await?;
    let qr = QrCode::with_error_correction_level(dto.verification_url.as_bytes(), EcLevel::M)
        .map_err(|e| AppError::Internal(format!("Gagal membuat QR code: {e}")))?;
    let svg_doc = qr
        .render::<svg::Color>()
        .min_dimensions(240, 240)
        .quiet_zone(true)
        .dark_color(svg::Color("#0B2857"))
        .build();
    Ok(svg_doc)
}

// =========================================================
// Minimal pure-Rust PDF 1.4 generator (A4 Landscape) + QR matrix
// =========================================================

fn pdf_escape(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '(' => out.push_str("\\("),
            ')' => out.push_str("\\)"),
            '\\' => out.push_str("\\\\"),
            '\n' | '\r' | '\t' => out.push(' '),
            c if c.is_ascii() => out.push(c),
            _ => out.push('?'),
        }
    }
    out
}

fn wrap_text(text: &str, max_chars: usize) -> Vec<String> {
    let mut lines = Vec::new();
    let mut current = String::new();
    for word in text.split_whitespace() {
        if current.is_empty() {
            current.push_str(word);
        } else if current.len() + 1 + word.len() <= max_chars {
            current.push(' ');
            current.push_str(word);
        } else {
            lines.push(current.clone());
            current.clear();
            current.push_str(word);
        }
    }
    if !current.is_empty() {
        lines.push(current);
    }
    if lines.is_empty() {
        lines.push(String::new());
    }
    lines
}

fn centered_text(content: &mut String, text: &str, font: &str, size: f64, y: f64) {
    let approx_width = text.chars().count() as f64 * size * 0.52;
    let x = ((842.0 - approx_width) / 2.0).max(40.0);
    content.push_str(&format!(
        "BT /{font} {size:.1} Tf 0.043 0.157 0.341 rg 1 0 0 1 {x:.1} {y:.1} Tm ({}) Tj ET\n",
        pdf_escape(text)
    ));
}

pub fn build_certificate_pdf(
    holder_name: &str,
    title: &str,
    certificate_number: &str,
    verification_code: &str,
    issued_at: DateTime<Utc>,
    verify_url: &str,
) -> Vec<u8> {
    let mut content = String::new();

    // Background + premium navy/gold frame
    content.push_str("q 1 1 1 rg 0 0 842 595 re f Q\n");
    content.push_str("q 0.043 0.157 0.341 RG 5 w 26 26 790 543 re S Q\n");
    content.push_str("q 0.651 0.529 0.098 RG 1.5 w 36 36 770 523 re S Q\n");

    // Header brand
    centered_text(&mut content, "GENMATIKA", "F2", 17.0, 534.0);
    centered_text(&mut content, "Generasi Terampil AI & TIK", "F1", 9.5, 520.0);
    centered_text(&mut content, "SERTIFIKAT KOMPETENSI", "F2", 32.0, 456.0);
    centered_text(&mut content, "Diberikan dengan bangga kepada:", "F1", 11.5, 418.0);

    // Holder name with underline
    centered_text(&mut content, holder_name, "F2", 26.0, 372.0);
    content.push_str(
        "q 0.651 0.529 0.098 RG 1.2 w 221 358 m 621 358 l S Q\n",
    );

    // Certificate title (wrapped)
    let title_lines = wrap_text(title, 58);
    let mut y = 320.0;
    for (idx, line) in title_lines.iter().take(4).enumerate() {
        let font = if idx == 0 { "F2" } else { "F1" };
        let size = if idx == 0 { 14.5 } else { 12.0 };
        centered_text(&mut content, line, font, size, y);
        y -= 21.0;
    }

    // Metadata
    let issued_date = issued_at.format("%d %B %Y").to_string();
    centered_text(
        &mut content,
        &format!("Nomor Sertifikat: {certificate_number}   |   Diterbitkan: {issued_date}"),
        "F1",
        10.0,
        198.0,
    );
    centered_text(
        &mut content,
        &format!("Kode Verifikasi Publik: {verification_code}"),
        "F1",
        10.0,
        181.0,
    );
    centered_text(&mut content, verify_url, "F1", 8.5, 164.0);
    centered_text(
        &mut content,
        "Keaslian dokumen ini dapat diverifikasi melalui QR Code atau tautan resmi GENMATIKA.",
        "F1",
        8.5,
        146.0,
    );

    // Signature block (left) & QR (right)
    centered_text(&mut content, "Dr. Rofi Pratama", "F2", 11.0, 108.0);
    centered_text(&mut content, "Direktur Akademik GENMATIKA", "F1", 8.5, 94.0);

    // QR code matrix embedded directly as PDF rectangles
    if let Ok(qr) = QrCode::with_error_correction_level(verify_url.as_bytes(), EcLevel::M) {
        let width = qr.width();
        let colors = qr.to_colors();
        let target = 118.0_f64;
        let module = target / width as f64;
        let x0 = 664.0_f64;
        let y0 = 62.0_f64;
        content.push_str("q 0.043 0.157 0.341 rg\n");
        for row in 0..width {
            for col in 0..width {
                if colors[row * width + col] == qrcode::types::Color::Dark {
                    let x = x0 + col as f64 * module;
                    // PDF origin is bottom-left; QR row 0 is top
                    let y_pos = y0 + (width - 1 - row) as f64 * module;
                    content.push_str(&format!(
                        "{:.2} {:.2} {:.2} {:.2} re f\n",
                        x,
                        y_pos,
                        module + 0.05,
                        module + 0.05
                    ));
                }
            }
        }
        content.push_str("Q\n");
        centered_text(&mut content, "Scan QR untuk verifikasi", "F1", 7.5, 48.0);
    }

    let stream_bytes = content.as_bytes();
    let stream_obj = format!(
        "<< /Length {} >>\nstream\n{}\nendstream",
        stream_bytes.len(),
        content
    );

    let objects: Vec<String> = vec![
        "<< /Type /Catalog /Pages 2 0 R >>".to_string(),
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>".to_string(),
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>".to_string(),
        stream_obj,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".to_string(),
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>".to_string(),
    ];

    let mut pdf: Vec<u8> = Vec::new();
    pdf.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    let mut offsets: Vec<usize> = Vec::with_capacity(objects.len());
    for (idx, obj) in objects.iter().enumerate() {
        offsets.push(pdf.len());
        pdf.extend_from_slice(format!("{} 0 obj\n", idx + 1).as_bytes());
        pdf.extend_from_slice(obj.as_bytes());
        pdf.extend_from_slice(b"\nendobj\n");
    }
    let xref_pos = pdf.len();
    pdf.extend_from_slice(format!("xref\n0 {}\n", objects.len() + 1).as_bytes());
    pdf.extend_from_slice(b"0000000000 65535 f \n");
    for off in &offsets {
        pdf.extend_from_slice(format!("{off:010} 00000 n \n").as_bytes());
    }
    pdf.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{}\n%%EOF\n",
            objects.len() + 1,
            xref_pos
        )
        .as_bytes(),
    );
    pdf
}
