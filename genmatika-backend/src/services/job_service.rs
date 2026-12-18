use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, Value};
use serde::{Deserialize, Serialize};
use serde_json::{Value as JsonValue, json};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    dto::{PaginationMeta, TableQuery},
    error::{AppError, AppResult},
    middlewares::{AuthUser, require_any_role},
    services::alumni_service,
};

pub const JOB_TYPES: &[&str] = &["internship", "full_time", "part_time", "freelance"];
pub const WORK_MODES: &[&str] = &["onsite", "hybrid", "remote"];
pub const JOB_STATUSES: &[&str] = &["draft", "open", "closed"];
pub const APPLICATION_STATUSES: &[&str] = &[
    "applied",
    "shortlisted",
    "interview",
    "accepted",
    "rejected",
];

fn json_text(v: &JsonValue) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "[]".to_string())
}

fn parse_string_vec(value: JsonValue) -> Vec<String> {
    serde_json::from_value(value).unwrap_or_default()
}

fn opt_trim(value: Option<String>) -> Option<String> {
    value.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct IndustryPartnerDto {
    pub id: Uuid,
    pub company_name: String,
    pub industry_sector: String,
    pub website_url: Option<String>,
    pub logo_url: Option<String>,
    pub city: String,
    pub is_verified: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct JobPostingDto {
    pub id: Uuid,
    pub partner_id: Uuid,
    pub company_name: String,
    pub industry_sector: String,
    pub company_city: String,
    pub company_website: Option<String>,
    pub posted_by: Uuid,
    pub posted_by_name: String,
    pub title: String,
    pub job_type: String,
    pub work_mode: String,
    pub location: String,
    pub description: String,
    pub required_skills: Vec<String>,
    pub deadline_at: Option<DateTime<Utc>>,
    pub status: String,
    pub applications_count: i64,
    pub has_applied: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateJobRequest {
    #[serde(default)]
    pub partner_id: Option<Uuid>,
    #[serde(default)]
    pub company_name: Option<String>,
    #[serde(default)]
    pub industry_sector: Option<String>,
    #[serde(default)]
    pub company_city: Option<String>,
    #[serde(default)]
    pub website_url: Option<String>,
    pub title: String,
    pub job_type: String,
    pub work_mode: String,
    pub location: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub required_skills: Vec<String>,
    #[serde(default)]
    pub deadline_at: Option<DateTime<Utc>>,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpdateJobRequest {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub job_type: Option<String>,
    #[serde(default)]
    pub work_mode: Option<String>,
    #[serde(default)]
    pub location: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub required_skills: Option<Vec<String>>,
    #[serde(default)]
    pub deadline_at: Option<DateTime<Utc>>,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct ApplyJobRequest {
    #[serde(default)]
    pub cover_note: Option<String>,
    #[serde(default)]
    pub resume_file_id: Option<Uuid>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct JobApplicationDto {
    pub id: Uuid,
    pub job_posting_id: Uuid,
    pub job_title: String,
    pub company_name: String,
    pub applicant_id: Uuid,
    pub applicant_name: String,
    pub cover_note: String,
    pub resume_file_id: Option<Uuid>,
    pub status: String,
    pub applied_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub applicant_headline: Option<String>,
    pub applicant_city: Option<String>,
    pub applicant_skills: Vec<String>,
    pub applicant_public_profile_id: Option<Uuid>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpdateApplicationStatusRequest {
    pub status: String,
    #[serde(default)]
    pub note: Option<String>,
}

fn validate_job_fields(
    job_type: &str,
    work_mode: &str,
    status: &str,
    title: &str,
    location: &str,
) -> AppResult<()> {
    if title.trim().is_empty() {
        return Err(AppError::Validation("Judul lowongan wajib diisi".to_string()));
    }
    if !JOB_TYPES.contains(&job_type) {
        return Err(AppError::Validation(
            "Tipe pekerjaan harus internship, full_time, part_time, atau freelance".to_string(),
        ));
    }
    if !WORK_MODES.contains(&work_mode) {
        return Err(AppError::Validation(
            "Mode kerja harus onsite, hybrid, atau remote".to_string(),
        ));
    }
    if !JOB_STATUSES.contains(&status) {
        return Err(AppError::Validation(
            "Status lowongan harus draft, open, atau closed".to_string(),
        ));
    }
    if location.trim().is_empty() {
        return Err(AppError::Validation("Lokasi lowongan wajib diisi".to_string()));
    }
    Ok(())
}

const JOB_SELECT: &str = r#"
SELECT j.id, j.partner_id, p.company_name, p.industry_sector,
       p.city AS company_city, p.website_url AS company_website,
       j.posted_by, u.full_name AS posted_by_name, j.title, j.job_type,
       j.work_mode, j.location, j.description, j.required_skills,
       j.deadline_at, j.status, j.created_at, j.updated_at,
       (SELECT COUNT(*) FROM job_applications a WHERE a.job_posting_id = j.id)::bigint AS applications_count
FROM job_postings j
INNER JOIN industry_partners p ON p.id = j.partner_id
INNER JOIN users u ON u.id = j.posted_by
"#;

async fn map_job_row(
    db: &DatabaseConnection,
    row: &sea_orm::QueryResult,
    viewer: Option<&AuthUser>,
) -> AppResult<JobPostingDto> {
    let id: Uuid = row.try_get("", "id")?;
    let has_applied = if let Some(v) = viewer {
        let r = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT EXISTS (SELECT 1 FROM job_applications WHERE job_posting_id = $1 AND applicant_id = $2) AS applied",
                [id.into(), v.user_id.into()],
            ))
            .await?;
        r.and_then(|x| x.try_get::<bool>("", "applied").ok())
            .unwrap_or(false)
    } else {
        false
    };
    Ok(JobPostingDto {
        id,
        partner_id: row.try_get("", "partner_id")?,
        company_name: row.try_get("", "company_name")?,
        industry_sector: row.try_get("", "industry_sector")?,
        company_city: row.try_get("", "company_city")?,
        company_website: row.try_get("", "company_website")?,
        posted_by: row.try_get("", "posted_by")?,
        posted_by_name: row.try_get("", "posted_by_name")?,
        title: row.try_get("", "title")?,
        job_type: row.try_get("", "job_type")?,
        work_mode: row.try_get("", "work_mode")?,
        location: row.try_get("", "location")?,
        description: row.try_get("", "description")?,
        required_skills: parse_string_vec(row.try_get::<JsonValue>("", "required_skills")?),
        deadline_at: row.try_get("", "deadline_at")?,
        status: row.try_get("", "status")?,
        applications_count: row
            .try_get::<i64>("", "applications_count")
            .unwrap_or(0),
        has_applied,
        created_at: row.try_get("", "created_at")?,
        updated_at: row.try_get("", "updated_at")?,
    })
}

async fn load_job(
    db: &DatabaseConnection,
    job_id: Uuid,
    viewer: Option<&AuthUser>,
) -> AppResult<Option<JobPostingDto>> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("{JOB_SELECT} WHERE j.id = $1"),
            [job_id.into()],
        ))
        .await?;
    match row {
        Some(r) => Ok(Some(map_job_row(db, &r, viewer).await?)),
        None => Ok(None),
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct JobSearchFilter {
    pub job_type: Option<String>,
    pub work_mode: Option<String>,
    pub status: Option<String>,
    pub location: Option<String>,
    pub mine: Option<bool>,
}

pub async fn list_jobs(
    db: &DatabaseConnection,
    viewer: Option<&AuthUser>,
    table: &TableQuery,
    filter: &JobSearchFilter,
) -> AppResult<(Vec<JobPostingDto>, PaginationMeta)> {
    let can_manage = viewer
        .map(|u| u.has_any_role(&["recruiter", "admin"]))
        .unwrap_or(false);
    let page = table.normalized_page();
    let per_page = table.normalized_per_page();
    let mut conditions: Vec<String> = Vec::new();
    let mut values: Vec<Value> = Vec::new();
    let mut idx = 1;

    if let Some(mine) = filter.mine {
        if mine {
            if !can_manage {
                return Err(AppError::Forbidden(
                    "Fitur lowongan milik saya hanya untuk Recruiter".to_string(),
                ));
            }
            let uid = viewer.map(|u| u.user_id).ok_or_else(|| {
                AppError::Unauthorized("Autentikasi diperlukan".to_string())
            })?;
            conditions.push(format!("j.posted_by = ${idx}"));
            values.push(uid.into());
            idx += 1;
        }
    }
    let requested_status = filter
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    if let Some(st) = requested_status {
        if !JOB_STATUSES.contains(&st) {
            return Err(AppError::Validation(
                "Status lowongan harus draft, open, atau closed".to_string(),
            ));
        }
        if !can_manage {
            conditions.push(format!("j.status = ${idx}"));
            values.push("open".to_string().into());
            idx += 1;
        } else {
            conditions.push(format!("j.status = ${idx}"));
            values.push(st.to_string().into());
            idx += 1;
        }
    } else if !filter.mine.unwrap_or(false) {
        conditions.push(format!("j.status = ${idx}"));
        values.push("open".to_string().into());
        idx += 1;
    }
    if let Some(jt) = filter.job_type.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        if !JOB_TYPES.contains(&jt) {
            return Err(AppError::Validation(
                "Tipe pekerjaan harus internship, full_time, part_time, atau freelance".to_string(),
            ));
        }
        conditions.push(format!("j.job_type = ${idx}"));
        values.push(jt.to_string().into());
        idx += 1;
    }
    if let Some(wm) = filter.work_mode.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        if !WORK_MODES.contains(&wm) {
            return Err(AppError::Validation(
                "Mode kerja harus onsite, hybrid, atau remote".to_string(),
            ));
        }
        conditions.push(format!("j.work_mode = ${idx}"));
        values.push(wm.to_string().into());
        idx += 1;
    }
    if let Some(loc) = filter.location.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!("j.location ILIKE ${idx}"));
        values.push(format!("%{loc}%").into());
        idx += 1;
    }
    if let Some(search) = table.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!(
            "(j.title ILIKE ${idx} OR j.description ILIKE ${idx} OR p.company_name ILIKE ${idx} OR j.required_skills::text ILIKE ${idx})"
        ));
        values.push(format!("%{search}%").into());
        idx += 1;
    }
    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!(" WHERE {}", conditions.join(" AND "))
    };
    let count_sql = format!(
        "SELECT COUNT(*)::bigint AS cnt FROM job_postings j INNER JOIN industry_partners p ON p.id = j.partner_id{where_clause}"
    );
    let total = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            count_sql,
            values.clone(),
        ))
        .await?
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0) as u64;
    let limit_idx = idx;
    let offset_idx = idx + 1;
    values.push((per_page as i64).into());
    values.push((table.offset() as i64).into());
    let sql = format!(
        "{JOB_SELECT}{where_clause} ORDER BY j.created_at DESC LIMIT ${limit_idx} OFFSET ${offset_idx}"
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, values))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(map_job_row(db, &row, viewer).await?);
    }
    Ok((items, PaginationMeta::new(page, per_page, total)))
}

pub async fn get_job(
    db: &DatabaseConnection,
    viewer: Option<&AuthUser>,
    job_id: Uuid,
) -> AppResult<JobPostingDto> {
    let job = load_job(db, job_id, viewer).await?.ok_or_else(|| {
        AppError::NotFound("Lowongan pekerjaan tidak ditemukan".to_string())
    })?;
    if job.status != "open" {
        let allowed = viewer
            .map(|u| {
                u.has_any_role(&["admin", "super_admin"])
                    || (u.has_role("recruiter") && job.posted_by == u.user_id)
            })
            .unwrap_or(false);
        if !allowed {
            return Err(AppError::NotFound(
                "Lowongan pekerjaan tidak ditemukan atau sudah ditutup".to_string(),
            ));
        }
    }
    Ok(job)
}

async fn resolve_partner(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: &CreateJobRequest,
) -> AppResult<Uuid> {
    if let Some(pid) = req.partner_id {
        let row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM industry_partners WHERE id = $1",
                [pid.into()],
            ))
            .await?;
        if row.is_none() {
            return Err(AppError::NotFound(
                "Mitra industri tidak ditemukan".to_string(),
            ));
        }
        return Ok(pid);
    }
    let company_name = opt_trim(req.company_name.clone()).ok_or_else(|| {
        AppError::Validation(
            "partner_id atau company_name wajib diisi untuk lowongan baru".to_string(),
        )
    })?;
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO industry_partners (id, company_name, industry_sector, website_url, city, created_by)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (company_name) DO UPDATE
            SET industry_sector = CASE WHEN EXCLUDED.industry_sector <> '' THEN EXCLUDED.industry_sector ELSE industry_partners.industry_sector END,
                website_url = COALESCE(EXCLUDED.website_url, industry_partners.website_url),
                city = CASE WHEN EXCLUDED.city <> '' THEN EXCLUDED.city ELSE industry_partners.city END,
                updated_at = NOW()
            RETURNING id
            "#,
            [
                Uuid::now_v7().into(),
                company_name.into(),
                req.industry_sector
                    .clone()
                    .unwrap_or_default()
                    .trim()
                    .to_string()
                    .into(),
                opt_trim(req.website_url.clone()).into(),
                req.company_city
                    .clone()
                    .unwrap_or_default()
                    .trim()
                    .to_string()
                    .into(),
                auth.user_id.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal menyiapkan mitra industri".to_string()))?;
    row.try_get("", "id").map_err(Into::into)
}

pub async fn create_job(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: CreateJobRequest,
) -> AppResult<JobPostingDto> {
    require_any_role(auth, &["recruiter", "admin"])?;
    let status = req
        .status
        .as_deref()
        .unwrap_or("open")
        .trim()
        .to_string();
    validate_job_fields(
        req.job_type.trim(),
        req.work_mode.trim(),
        &status,
        &req.title,
        &req.location,
    )?;
    if let Some(deadline) = req.deadline_at {
        if deadline < Utc::now() {
            return Err(AppError::Validation(
                "Batas waktu pendaftaran lowongan tidak boleh di masa lalu".to_string(),
            ));
        }
    }
    let partner_id = resolve_partner(db, auth, &req).await?;
    let skills_json = json_text(&serde_json::to_value(&req.required_skills).unwrap_or_else(|_| json!([])));
    let job_id = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO job_postings
            (id, partner_id, posted_by, title, job_type, work_mode, location,
             description, required_skills, deadline_at, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
        "#,
        [
            job_id.into(),
            partner_id.into(),
            auth.user_id.into(),
            req.title.trim().to_string().into(),
            req.job_type.trim().to_string().into(),
            req.work_mode.trim().to_string().into(),
            req.location.trim().to_string().into(),
            req.description.trim().to_string().into(),
            skills_json.into(),
            req.deadline_at.into(),
            status.into(),
        ],
    ))
    .await?;
    load_job(db, job_id, Some(auth))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal memuat lowongan baru".to_string()))
}

pub async fn update_job(
    db: &DatabaseConnection,
    auth: &AuthUser,
    job_id: Uuid,
    req: UpdateJobRequest,
) -> AppResult<JobPostingDto> {
    require_any_role(auth, &["recruiter", "admin"])?;
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT posted_by, title, job_type, work_mode, location, description, required_skills, deadline_at, status FROM job_postings WHERE id = $1",
            [job_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Lowongan pekerjaan tidak ditemukan".to_string()))?;
    let owner: Uuid = row.try_get("", "posted_by")?;
    if owner != auth.user_id && !auth.has_any_role(&["admin", "super_admin"]) {
        return Err(AppError::Forbidden(
            "Anda hanya dapat mengubah lowongan yang Anda publikasikan".to_string(),
        ));
    }
    let title = req
        .title
        .unwrap_or_else(|| row.try_get("", "title").unwrap_or_default());
    let job_type = req
        .job_type
        .unwrap_or_else(|| row.try_get("", "job_type").unwrap_or_default());
    let work_mode = req
        .work_mode
        .unwrap_or_else(|| row.try_get("", "work_mode").unwrap_or_default());
    let status = req
        .status
        .unwrap_or_else(|| row.try_get("", "status").unwrap_or_default());
    let location = req
        .location
        .unwrap_or_else(|| row.try_get("", "location").unwrap_or_default());
    validate_job_fields(&job_type, &work_mode, &status, &title, &location)?;
    let description = req
        .description
        .unwrap_or_else(|| row.try_get("", "description").unwrap_or_default());
    let skills = match req.required_skills {
        Some(s) => s,
        None => parse_string_vec(
            row.try_get::<JsonValue>("", "required_skills")
                .unwrap_or_else(|_| json!([])),
        ),
    };
    let deadline_at: Option<DateTime<Utc>> = match req.deadline_at {
        Some(d) => Some(d),
        None => row.try_get("", "deadline_at")?,
    };
    let skills_json = json_text(&serde_json::to_value(&skills).unwrap_or_else(|_| json!([])));
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE job_postings
        SET title = $1, job_type = $2, work_mode = $3, location = $4,
            description = $5, required_skills = $6::jsonb, deadline_at = $7,
            status = $8, updated_at = NOW()
        WHERE id = $9
        "#,
        [
            title.trim().to_string().into(),
            job_type.trim().to_string().into(),
            work_mode.trim().to_string().into(),
            location.trim().to_string().into(),
            description.trim().to_string().into(),
            skills_json.into(),
            deadline_at.into(),
            status.trim().to_string().into(),
            job_id.into(),
        ],
    ))
    .await?;
    load_job(db, job_id, Some(auth))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal memuat lowongan".to_string()))
}

pub async fn list_partners(db: &DatabaseConnection) -> AppResult<Vec<IndustryPartnerDto>> {
    let rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id, company_name, industry_sector, website_url, logo_url, city, is_verified, created_at FROM industry_partners ORDER BY is_verified DESC, company_name ASC".to_string(),
        ))
        .await?;
    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        out.push(IndustryPartnerDto {
            id: row.try_get("", "id")?,
            company_name: row.try_get("", "company_name")?,
            industry_sector: row.try_get("", "industry_sector")?,
            website_url: row.try_get("", "website_url")?,
            logo_url: row.try_get("", "logo_url")?,
            city: row.try_get("", "city")?,
            is_verified: row.try_get("", "is_verified")?,
            created_at: row.try_get("", "created_at")?,
        });
    }
    Ok(out)
}

pub async fn apply_to_job(
    db: &DatabaseConnection,
    auth: &AuthUser,
    job_id: Uuid,
    req: ApplyJobRequest,
) -> AppResult<JobApplicationDto> {
    if auth.has_role("recruiter") && !auth.has_any_role(&["admin", "super_admin"]) {
        return Err(AppError::Forbidden(
            "Akun Recruiter tidak dapat melamar lowongan".to_string(),
        ));
    }
    let job = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT title, status, deadline_at FROM job_postings WHERE id = $1",
            [job_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Lowongan pekerjaan tidak ditemukan".to_string()))?;
    let status: String = job.try_get("", "status")?;
    if status != "open" {
        return Err(AppError::BadRequest(
            "Lowongan ini sedang tidak menerima lamaran".to_string(),
        ));
    }
    let deadline: Option<DateTime<Utc>> = job.try_get("", "deadline_at")?;
    if let Some(d) = deadline {
        if d < Utc::now() {
            return Err(AppError::BadRequest(
                "Batas waktu lamaran lowongan ini telah berakhir".to_string(),
            ));
        }
    }
    if let Some(file_id) = req.resume_file_id {
        let f = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM files WHERE id = $1",
                [file_id.into()],
            ))
            .await?;
        if f.is_none() {
            return Err(AppError::NotFound("Berkas resume tidak ditemukan".to_string()));
        }
    }
    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM job_applications WHERE job_posting_id = $1 AND applicant_id = $2",
            [job_id.into(), auth.user_id.into()],
        ))
        .await?;
    if existing.is_some() {
        return Err(AppError::Conflict(
            "Anda sudah melamar lowongan ini sebelumnya".to_string(),
        ));
    }
    let app_id = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO job_applications (id, job_posting_id, applicant_id, cover_note, resume_file_id, status)
        VALUES ($1, $2, $3, $4, $5, 'applied')
        "#,
        [
            app_id.into(),
            job_id.into(),
            auth.user_id.into(),
            req.cover_note
                .unwrap_or_default()
                .trim()
                .to_string()
                .into(),
            req.resume_file_id.into(),
        ],
    ))
    .await?;
    load_application(db, app_id, true).await
}

const APPLICATION_SELECT: &str = r#"
SELECT a.id, a.job_posting_id, j.title AS job_title, p.company_name,
       a.applicant_id, u.full_name AS applicant_name, a.cover_note,
       a.resume_file_id, a.status, a.applied_at, a.updated_at
FROM job_applications a
INNER JOIN job_postings j ON j.id = a.job_posting_id
INNER JOIN industry_partners p ON p.id = j.partner_id
INNER JOIN users u ON u.id = a.applicant_id
"#;

async fn load_application(
    db: &DatabaseConnection,
    app_id: Uuid,
    include_visible_profile: bool,
) -> AppResult<JobApplicationDto> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("{APPLICATION_SELECT} WHERE a.id = $1"),
            [app_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Lamaran tidak ditemukan".to_string()))?;
    let applicant_id: Uuid = row.try_get("", "applicant_id")?;
    let (headline, city, skills, public_profile_id) = if include_visible_profile {
        match alumni_service::get_visible_public_profile_by_user(db, applicant_id).await? {
            Some(p) => (
                if p.headline.is_empty() {
                    None
                } else {
                    Some(p.headline)
                },
                if p.city.is_empty() { None } else { Some(p.city) },
                p.skills,
                Some(p.id),
            ),
            None => (None, None, Vec::new(), None),
        }
    } else {
        (None, None, Vec::new(), None)
    };
    Ok(JobApplicationDto {
        id: row.try_get("", "id")?,
        job_posting_id: row.try_get("", "job_posting_id")?,
        job_title: row.try_get("", "job_title")?,
        company_name: row.try_get("", "company_name")?,
        applicant_id,
        applicant_name: row.try_get("", "applicant_name")?,
        cover_note: row.try_get("", "cover_note")?,
        resume_file_id: row.try_get("", "resume_file_id")?,
        status: row.try_get("", "status")?,
        applied_at: row.try_get("", "applied_at")?,
        updated_at: row.try_get("", "updated_at")?,
        applicant_headline: headline,
        applicant_city: city,
        applicant_skills: skills,
        applicant_public_profile_id: public_profile_id,
    })
}

pub async fn list_applications(
    db: &DatabaseConnection,
    auth: &AuthUser,
    table: &TableQuery,
    status: Option<&str>,
    job_posting_id: Option<Uuid>,
) -> AppResult<(Vec<JobApplicationDto>, PaginationMeta)> {
    let is_recruiter = auth.has_any_role(&["recruiter", "admin"]);
    let page = table.normalized_page();
    let per_page = table.normalized_per_page();
    let mut conditions: Vec<String> = Vec::new();
    let mut values: Vec<Value> = Vec::new();
    let mut idx = 1;
    if is_recruiter {
        if !auth.has_any_role(&["admin", "super_admin"]) {
            conditions.push(format!("j.posted_by = ${idx}"));
            values.push(auth.user_id.into());
            idx += 1;
        }
    } else {
        conditions.push(format!("a.applicant_id = ${idx}"));
        values.push(auth.user_id.into());
        idx += 1;
    }
    if let Some(st) = status.map(str::trim).filter(|s| !s.is_empty()) {
        if !APPLICATION_STATUSES.contains(&st) {
            return Err(AppError::Validation(
                "Status lamaran tidak valid".to_string(),
            ));
        }
        conditions.push(format!("a.status = ${idx}"));
        values.push(st.to_string().into());
        idx += 1;
    }
    if let Some(jid) = job_posting_id {
        conditions.push(format!("a.job_posting_id = ${idx}"));
        values.push(jid.into());
        idx += 1;
    }
    if let Some(search) = table.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!(
            "(u.full_name ILIKE ${idx} OR j.title ILIKE ${idx} OR p.company_name ILIKE ${idx})"
        ));
        values.push(format!("%{search}%").into());
        idx += 1;
    }
    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!(" WHERE {}", conditions.join(" AND "))
    };
    let count_sql = format!(
        "SELECT COUNT(*)::bigint AS cnt FROM job_applications a INNER JOIN job_postings j ON j.id = a.job_posting_id INNER JOIN industry_partners p ON p.id = j.partner_id INNER JOIN users u ON u.id = a.applicant_id{where_clause}"
    );
    let total = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            count_sql,
            values.clone(),
        ))
        .await?
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0) as u64;
    let limit_idx = idx;
    let offset_idx = idx + 1;
    values.push((per_page as i64).into());
    values.push((table.offset() as i64).into());
    let sql = format!(
        "{APPLICATION_SELECT}{where_clause} ORDER BY a.applied_at DESC LIMIT ${limit_idx} OFFSET ${offset_idx}"
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, values))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let app_id: Uuid = row.try_get("", "id")?;
        // Only recruiter/admin viewers get the opt-in public profile snapshot.
        items.push(load_application(db, app_id, is_recruiter).await?);
    }
    Ok((items, PaginationMeta::new(page, per_page, total)))
}

pub async fn update_application_status(
    db: &DatabaseConnection,
    auth: &AuthUser,
    application_id: Uuid,
    req: UpdateApplicationStatusRequest,
) -> AppResult<JobApplicationDto> {
    require_any_role(auth, &["recruiter", "admin"])?;
    let status = req.status.trim().to_string();
    if !APPLICATION_STATUSES.contains(&status.as_str()) {
        return Err(AppError::Validation(
            "Status lamaran harus applied, shortlisted, interview, accepted, atau rejected"
                .to_string(),
        ));
    }
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT a.id, j.posted_by
            FROM job_applications a
            INNER JOIN job_postings j ON j.id = a.job_posting_id
            WHERE a.id = $1
            "#,
            [application_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Lamaran tidak ditemukan".to_string()))?;
    let posted_by: Uuid = row.try_get("", "posted_by")?;
    if posted_by != auth.user_id && !auth.has_any_role(&["admin", "super_admin"]) {
        return Err(AppError::Forbidden(
            "Anda hanya dapat memperbarui lamaran pada lowongan milik Anda".to_string(),
        ));
    }
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "UPDATE job_applications SET status = $1, updated_at = NOW() WHERE id = $2",
        [status.into(), application_id.into()],
    ))
    .await?;
    let _ = req.note;
    load_application(db, application_id, true).await
}
