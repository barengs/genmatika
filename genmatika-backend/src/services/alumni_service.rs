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
};

fn json_text(v: &JsonValue) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "[]".to_string())
}

fn parse_string_vec(value: JsonValue) -> Vec<String> {
    serde_json::from_value(value).unwrap_or_default()
}

fn opt_trim(value: Option<String>) -> Option<String> {
    value.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

const PUBLIC_GATE_SQL: &str = r#"
ap.is_public_profile = TRUE
AND u.status = 'active'
AND u.deleted_at IS NULL
AND (
    EXISTS (
        SELECT 1 FROM user_roles ur
        INNER JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = u.id AND r.code = 'alumni'
    )
    OR (u.birth_date IS NOT NULL AND u.birth_date <= CURRENT_DATE - INTERVAL '18 years')
)
AND COALESCE((
    SELECT uc.is_granted FROM user_consents uc
    WHERE uc.user_id = u.id AND uc.consent_type = 'alumni_public_showcase'
    ORDER BY uc.granted_at DESC, uc.id DESC
    LIMIT 1
), FALSE) = TRUE
"#;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AlumniPortfolioDto {
    pub id: Uuid,
    pub alumni_profile_id: Uuid,
    pub title: String,
    pub summary: String,
    pub category: String,
    pub tech_stack: Vec<String>,
    pub project_url: Option<String>,
    pub repo_url: Option<String>,
    pub youtube_demo_url: Option<String>,
    pub thumbnail_url: Option<String>,
    pub is_featured: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AlumniCertificateDto {
    pub id: Uuid,
    pub certificate_number: String,
    pub verification_code: String,
    pub title: String,
    pub certificate_type: String,
    pub issued_at: DateTime<Utc>,
    pub verification_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AlumniProfileDto {
    pub id: Uuid,
    pub user_id: Uuid,
    pub full_name: String,
    pub avatar_url: Option<String>,
    pub graduation_batch: Option<i32>,
    pub headline: String,
    pub current_role: String,
    pub company_or_campus: String,
    pub city: String,
    pub bio: String,
    pub skills: Vec<String>,
    pub linkedin_url: Option<String>,
    pub github_url: Option<String>,
    pub website_url: Option<String>,
    pub is_open_to_work: bool,
    pub is_public_profile: bool,
    pub verified_alumni_at: Option<DateTime<Utc>>,
    pub eligible_for_public: bool,
    pub public_consent_granted: bool,
    pub portfolios: Vec<AlumniPortfolioDto>,
    pub verified_certificates: Vec<AlumniCertificateDto>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpsertAlumniProfileRequest {
    #[serde(default)]
    pub graduation_batch: Option<i32>,
    #[serde(default)]
    pub headline: Option<String>,
    #[serde(default)]
    pub current_role: Option<String>,
    #[serde(default)]
    pub company_or_campus: Option<String>,
    #[serde(default)]
    pub city: Option<String>,
    #[serde(default)]
    pub bio: Option<String>,
    #[serde(default)]
    pub skills: Option<Vec<String>>,
    #[serde(default)]
    pub linkedin_url: Option<String>,
    #[serde(default)]
    pub github_url: Option<String>,
    #[serde(default)]
    pub website_url: Option<String>,
    #[serde(default)]
    pub is_open_to_work: Option<bool>,
    #[serde(default)]
    pub is_public_profile: Option<bool>,
    #[serde(default)]
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct SetAlumniVisibilityRequest {
    pub is_public: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AlumniVisibilityDto {
    pub is_public_profile: bool,
    pub eligible_for_public: bool,
    pub public_consent_granted: bool,
    pub message: String,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpsertPortfolioRequest {
    pub title: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default = "default_portfolio_category")]
    pub category: String,
    #[serde(default)]
    pub tech_stack: Vec<String>,
    #[serde(default)]
    pub project_url: Option<String>,
    #[serde(default)]
    pub repo_url: Option<String>,
    #[serde(default)]
    pub youtube_demo_url: Option<String>,
    #[serde(default)]
    pub thumbnail_url: Option<String>,
    #[serde(default)]
    pub is_featured: bool,
}

fn default_portfolio_category() -> String {
    "project".to_string()
}

/// Returns (eligible_for_public, public_consent_granted) for a user.
pub async fn public_gate_status(
    db: &DatabaseConnection,
    user_id: Uuid,
) -> AppResult<(bool, bool)> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT
                (
                    EXISTS (
                        SELECT 1 FROM user_roles ur
                        INNER JOIN roles r ON r.id = ur.role_id
                        WHERE ur.user_id = $1 AND r.code = 'alumni'
                    )
                    OR EXISTS (
                        SELECT 1 FROM users u
                        WHERE u.id = $1 AND u.birth_date IS NOT NULL
                          AND u.birth_date <= CURRENT_DATE - INTERVAL '18 years'
                    )
                ) AS eligible,
                COALESCE((
                    SELECT is_granted FROM user_consents
                    WHERE user_id = $1 AND consent_type = 'alumni_public_showcase'
                    ORDER BY granted_at DESC, id DESC
                    LIMIT 1
                ), FALSE) AS consent_granted
            "#,
            [user_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Pengguna tidak ditemukan".to_string()))?;
    let eligible: bool = row.try_get("", "eligible")?;
    let consent: bool = row.try_get("", "consent_granted")?;
    Ok((eligible, consent))
}

async fn revoke_public_consent(db: &DatabaseConnection, user_id: Uuid) -> AppResult<()> {
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO user_consents (id, user_id, consent_type, policy_version, is_granted)
        VALUES ($1, $2, 'alumni_public_showcase', 'v2.1', FALSE)
        "#,
        [Uuid::now_v7().into(), user_id.into()],
    ))
    .await?;
    Ok(())
}

fn row_to_portfolio(row: &sea_orm::QueryResult) -> AppResult<AlumniPortfolioDto> {
    Ok(AlumniPortfolioDto {
        id: row.try_get("", "id")?,
        alumni_profile_id: row.try_get("", "alumni_profile_id")?,
        title: row.try_get("", "title")?,
        summary: row.try_get("", "summary")?,
        category: row.try_get("", "category")?,
        tech_stack: parse_string_vec(row.try_get::<JsonValue>("", "tech_stack")?),
        project_url: row.try_get("", "project_url")?,
        repo_url: row.try_get("", "repo_url")?,
        youtube_demo_url: row.try_get("", "youtube_demo_url")?,
        thumbnail_url: row.try_get("", "thumbnail_url")?,
        is_featured: row.try_get("", "is_featured")?,
        created_at: row.try_get("", "created_at")?,
        updated_at: row.try_get("", "updated_at")?,
    })
}

async fn load_portfolios(
    db: &DatabaseConnection,
    profile_id: Uuid,
) -> AppResult<Vec<AlumniPortfolioDto>> {
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT id, alumni_profile_id, title, summary, category, tech_stack,
                   project_url, repo_url, youtube_demo_url, thumbnail_url,
                   is_featured, created_at, updated_at
            FROM alumni_portfolios
            WHERE alumni_profile_id = $1
            ORDER BY is_featured DESC, created_at DESC
            "#,
            [profile_id.into()],
        ))
        .await?;
    rows.iter().map(row_to_portfolio).collect()
}

pub async fn load_verified_certificates(
    db: &DatabaseConnection,
    user_id: Uuid,
) -> AppResult<Vec<AlumniCertificateDto>> {
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT c.id, c.certificate_number, c.verification_code, c.issued_at,
                   COALESCE(co.title, e.title, 'Sertifikasi GENMATIKA') AS title,
                   CASE WHEN c.exam_id IS NOT NULL THEN 'exam' ELSE 'course' END AS certificate_type
            FROM certificates c
            LEFT JOIN courses co ON co.id = c.course_id
            LEFT JOIN exams e ON e.id = c.exam_id
            WHERE c.user_id = $1 AND c.revoked_at IS NULL
            ORDER BY c.issued_at DESC
            "#,
            [user_id.into()],
        ))
        .await?;
    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        let code: String = row.try_get("", "verification_code")?;
        out.push(AlumniCertificateDto {
            id: row.try_get("", "id")?,
            certificate_number: row.try_get("", "certificate_number")?,
            verification_code: code.clone(),
            title: row.try_get("", "title")?,
            certificate_type: row.try_get("", "certificate_type")?,
            issued_at: row.try_get("", "issued_at")?,
            verification_path: format!("/verify/{code}"),
        });
    }
    Ok(out)
}

const PROFILE_SELECT: &str = r#"
SELECT ap.id, ap.user_id, u.full_name, u.avatar_url, ap.graduation_batch, ap.headline,
       ap.current_role_title, ap.company_or_campus, ap.city, ap.bio, ap.skills,
       ap.linkedin_url, ap.github_url, ap.website_url, ap.is_open_to_work,
       ap.is_public_profile, ap.verified_alumni_at, ap.created_at, ap.updated_at
FROM alumni_profiles ap
INNER JOIN users u ON u.id = ap.user_id
"#;

fn row_to_profile(
    row: &sea_orm::QueryResult,
    eligible_for_public: bool,
    public_consent_granted: bool,
) -> AppResult<AlumniProfileDto> {
    Ok(AlumniProfileDto {
        id: row.try_get("", "id")?,
        user_id: row.try_get("", "user_id")?,
        full_name: row.try_get("", "full_name")?,
        avatar_url: row.try_get("", "avatar_url")?,
        graduation_batch: row.try_get("", "graduation_batch")?,
        headline: row.try_get("", "headline")?,
        current_role: row.try_get("", "current_role_title")?,
        company_or_campus: row.try_get("", "company_or_campus")?,
        city: row.try_get("", "city")?,
        bio: row.try_get("", "bio")?,
        skills: parse_string_vec(row.try_get::<JsonValue>("", "skills")?),
        linkedin_url: row.try_get("", "linkedin_url")?,
        github_url: row.try_get("", "github_url")?,
        website_url: row.try_get("", "website_url")?,
        is_open_to_work: row.try_get("", "is_open_to_work")?,
        is_public_profile: row.try_get("", "is_public_profile")?,
        verified_alumni_at: row.try_get("", "verified_alumni_at")?,
        eligible_for_public,
        public_consent_granted,
        portfolios: Vec::new(),
        verified_certificates: Vec::new(),
        created_at: row.try_get("", "created_at")?,
        updated_at: row.try_get("", "updated_at")?,
    })
}

async fn load_own_profile(
    db: &DatabaseConnection,
    auth: &AuthUser,
) -> AppResult<Option<AlumniProfileDto>> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("{PROFILE_SELECT} WHERE ap.user_id = $1"),
            [auth.user_id.into()],
        ))
        .await?;
    let Some(row) = row else {
        return Ok(None);
    };
    let (eligible, consent) = public_gate_status(db, auth.user_id).await?;
    let mut profile = row_to_profile(&row, eligible, consent)?;
    profile.portfolios = load_portfolios(db, profile.id).await?;
    profile.verified_certificates = load_verified_certificates(db, auth.user_id).await?;
    Ok(Some(profile))
}

pub async fn get_my_profile(
    db: &DatabaseConnection,
    auth: &AuthUser,
) -> AppResult<Option<AlumniProfileDto>> {
    load_own_profile(db, auth).await
}

async fn has_alumni_role(db: &DatabaseConnection, user_id: Uuid) -> AppResult<bool> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT EXISTS (
                SELECT 1 FROM user_roles ur
                INNER JOIN roles r ON r.id = ur.role_id
                WHERE ur.user_id = $1 AND r.code = 'alumni'
            ) AS is_alumni
            "#,
            [user_id.into()],
        ))
        .await?;
    Ok(row
        .and_then(|r| r.try_get::<bool>("", "is_alumni").ok())
        .unwrap_or(false))
}

pub async fn upsert_my_profile(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: UpsertAlumniProfileRequest,
) -> AppResult<AlumniProfileDto> {
    let (eligible, consent) = public_gate_status(db, auth.user_id).await?;
    let requested_avatar = match req.avatar_url.as_deref().map(str::trim) {
        Some(url) if !url.is_empty() => {
            if !(url.starts_with("http://") || url.starts_with("https://")) {
                return Err(AppError::Validation(
                    "avatar_url harus berupa tautan http:// atau https:// yang valid".to_string(),
                ));
            }
            Some(url.to_string())
        }
        Some(_) => Some(String::new()),
        None => None,
    };
    if !eligible {
        return Err(AppError::Forbidden(
            "Profil alumni hanya tersedia untuk alumni terverifikasi atau pengguna berusia minimal 18 tahun"
                .to_string(),
        ));
    }
    let alumni_role = has_alumni_role(db, auth.user_id).await?;
    let existing_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, graduation_batch, headline, current_role_title, company_or_campus, city, bio, skills, linkedin_url, github_url, website_url, is_open_to_work, is_public_profile, verified_alumni_at FROM alumni_profiles WHERE user_id = $1",
            [auth.user_id.into()],
        ))
        .await?;

    let existing = match &existing_row {
        Some(r) => Some((
            r.try_get::<Uuid>("", "id")?,
            r.try_get::<Option<i32>>("", "graduation_batch")?,
            r.try_get::<String>("", "headline")?,
            r.try_get::<String>("", "current_role_title")?,
            r.try_get::<String>("", "company_or_campus")?,
            r.try_get::<String>("", "city")?,
            r.try_get::<String>("", "bio")?,
            parse_string_vec(r.try_get::<JsonValue>("", "skills")?),
            r.try_get::<Option<String>>("", "linkedin_url")?,
            r.try_get::<Option<String>>("", "github_url")?,
            r.try_get::<Option<String>>("", "website_url")?,
            r.try_get::<bool>("", "is_open_to_work")?,
            r.try_get::<bool>("", "is_public_profile")?,
            r.try_get::<Option<DateTime<Utc>>>("", "verified_alumni_at")?,
        )),
        None => None,
    };

    let was_public = existing.as_ref().map(|e| e.12).unwrap_or(false);
    let requested_public = req.is_public_profile.unwrap_or(was_public);
    if requested_public && !was_public {
        if !consent {
            return Err(AppError::Forbidden(
                "Publikasi profil memerlukan persetujuan eksplisit alumni_public_showcase terlebih dahulu"
                    .to_string(),
            ));
        }
    }
    if req.is_public_profile == Some(false) && was_public {
        revoke_public_consent(db, auth.user_id).await?;
    }

    let graduation_batch = req
        .graduation_batch
        .or_else(|| existing.as_ref().and_then(|e| e.1));
    let headline = opt_trim(req.headline)
        .or_else(|| existing.as_ref().map(|e| e.2.clone()))
        .unwrap_or_default();
    let current_role = opt_trim(req.current_role)
        .or_else(|| existing.as_ref().map(|e| e.3.clone()))
        .unwrap_or_default();
    let company_or_campus = opt_trim(req.company_or_campus)
        .or_else(|| existing.as_ref().map(|e| e.4.clone()))
        .unwrap_or_default();
    let city = opt_trim(req.city)
        .or_else(|| existing.as_ref().map(|e| e.5.clone()))
        .unwrap_or_default();
    let bio = req
        .bio
        .map(|s| s.trim().to_string())
        .or_else(|| existing.as_ref().map(|e| e.6.clone()))
        .unwrap_or_default();
    let skills: Vec<String> = req
        .skills
        .map(|list| {
            list.into_iter()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_else(|| {
            existing
                .as_ref()
                .map(|e| e.7.clone())
                .unwrap_or_default()
        });
    let linkedin_url = if req.linkedin_url.is_some() {
        opt_trim(req.linkedin_url)
    } else {
        existing.as_ref().and_then(|e| e.8.clone())
    };
    let github_url = if req.github_url.is_some() {
        opt_trim(req.github_url)
    } else {
        existing.as_ref().and_then(|e| e.9.clone())
    };
    let website_url = if req.website_url.is_some() {
        opt_trim(req.website_url)
    } else {
        existing.as_ref().and_then(|e| e.10.clone())
    };
    let is_open_to_work = req
        .is_open_to_work
        .unwrap_or_else(|| existing.as_ref().map(|e| e.11).unwrap_or(false));
    let verified_alumni_at = existing
        .as_ref()
        .and_then(|e| e.13)
        .or_else(|| if alumni_role { Some(Utc::now()) } else { None });
    let skills_json = json_text(&serde_json::to_value(&skills).unwrap_or_else(|_| json!([])));

    if let Some(e) = &existing {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            UPDATE alumni_profiles
            SET graduation_batch = $1, headline = $2, current_role_title = $3,
                company_or_campus = $4, city = $5, bio = $6, skills = $7::jsonb,
                linkedin_url = $8, github_url = $9, website_url = $10,
                is_open_to_work = $11, is_public_profile = $12,
                verified_alumni_at = $13, updated_at = NOW()
            WHERE id = $14
            "#,
            [
                graduation_batch.into(),
                headline.into(),
                current_role.into(),
                company_or_campus.into(),
                city.into(),
                bio.into(),
                skills_json.into(),
                linkedin_url.into(),
                github_url.into(),
                website_url.into(),
                is_open_to_work.into(),
                requested_public.into(),
                verified_alumni_at.into(),
                e.0.into(),
            ],
        ))
        .await?;
    } else {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO alumni_profiles
                (id, user_id, graduation_batch, headline, current_role_title, company_or_campus,
                 city, bio, skills, linkedin_url, github_url, website_url,
                 is_open_to_work, is_public_profile, verified_alumni_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15)
            "#,
            [
                Uuid::now_v7().into(),
                auth.user_id.into(),
                graduation_batch.into(),
                headline.into(),
                current_role.into(),
                company_or_campus.into(),
                city.into(),
                bio.into(),
                skills_json.into(),
                linkedin_url.into(),
                github_url.into(),
                website_url.into(),
                is_open_to_work.into(),
                requested_public.into(),
                verified_alumni_at.into(),
            ],
        ))
        .await?;
    }

    if let Some(avatar) = requested_avatar {
        let avatar_value = if avatar.is_empty() { None } else { Some(avatar) };
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE users SET avatar_url = $1, updated_at = NOW() WHERE id = $2",
            [avatar_value.into(), auth.user_id.into()],
        ))
        .await?;
    }

    load_own_profile(db, auth)
        .await?
        .ok_or_else(|| AppError::Internal("Gagal memuat profil alumni".to_string()))
}

pub async fn set_visibility(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: SetAlumniVisibilityRequest,
) -> AppResult<AlumniVisibilityDto> {
    let (eligible, consent) = public_gate_status(db, auth.user_id).await?;
    let profile = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM alumni_profiles WHERE user_id = $1",
            [auth.user_id.into()],
        ))
        .await?;
    let Some(profile) = profile else {
        return Err(AppError::Validation(
            "Lengkapi profil alumni terlebih dahulu sebelum mengatur visibilitas".to_string(),
        ));
    };
    let profile_id: Uuid = profile.try_get("", "id")?;

    if req.is_public {
        if !eligible {
            return Err(AppError::Forbidden(
                "Visibilitas publik hanya untuk alumni atau pengguna berusia minimal 18 tahun"
                    .to_string(),
            ));
        }
        if !consent {
            return Err(AppError::Forbidden(
                "Persetujuan eksplisit alumni_public_showcase diperlukan sebelum menampilkan profil secara publik"
                    .to_string(),
            ));
        }
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE alumni_profiles SET is_public_profile = TRUE, updated_at = NOW() WHERE id = $1",
            [profile_id.into()],
        ))
        .await?;
    } else {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE alumni_profiles SET is_public_profile = FALSE, updated_at = NOW() WHERE id = $1",
            [profile_id.into()],
        ))
        .await?;
        revoke_public_consent(db, auth.user_id).await?;
    }
    let message = if req.is_public {
        "Profil alumni berhasil ditampilkan di Alumni Showcase"
    } else {
        "Profil alumni berhasil disembunyikan dan persetujuan publik dicabut"
    };
    Ok(AlumniVisibilityDto {
        is_public_profile: req.is_public,
        eligible_for_public: eligible,
        public_consent_granted: req.is_public && consent,
        message: message.to_string(),
    })
}

async fn profile_id_for_user(
    db: &DatabaseConnection,
    user_id: Uuid,
) -> AppResult<Option<Uuid>> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM alumni_profiles WHERE user_id = $1",
            [user_id.into()],
        ))
        .await?;
    Ok(row
        .map(|r| r.try_get::<Uuid>("", "id"))
        .transpose()?)
}

pub async fn list_my_portfolios(
    db: &DatabaseConnection,
    auth: &AuthUser,
) -> AppResult<Vec<AlumniPortfolioDto>> {
    let Some(profile_id) = profile_id_for_user(db, auth.user_id).await? else {
        return Ok(Vec::new());
    };
    load_portfolios(db, profile_id).await
}

fn validate_portfolio_request(req: &UpsertPortfolioRequest) -> AppResult<()> {
    if req.title.trim().is_empty() {
        return Err(AppError::Validation(
            "Judul portofolio wajib diisi".to_string(),
        ));
    }
    if req.title.trim().len() > 200 {
        return Err(AppError::Validation(
            "Judul portofolio maksimal 200 karakter".to_string(),
        ));
    }
    for (label, value) in [
        ("project_url", req.project_url.as_deref()),
        ("repo_url", req.repo_url.as_deref()),
        ("youtube_demo_url", req.youtube_demo_url.as_deref()),
        ("thumbnail_url", req.thumbnail_url.as_deref()),
    ] {
        if let Some(url) = value.map(str::trim).filter(|v| !v.is_empty()) {
            if !(url.starts_with("http://") || url.starts_with("https://")) {
                return Err(AppError::Validation(format!(
                    "{label} harus berupa tautan http:// atau https:// yang valid"
                )));
            }
        }
    }
    Ok(())
}

pub async fn create_portfolio(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: UpsertPortfolioRequest,
) -> AppResult<AlumniPortfolioDto> {
    validate_portfolio_request(&req)?;
    let Some(profile_id) = profile_id_for_user(db, auth.user_id).await? else {
        return Err(AppError::Validation(
            "Lengkapi profil alumni terlebih dahulu sebelum menambah portofolio".to_string(),
        ));
    };
    let tech_json = json_text(&serde_json::to_value(&req.tech_stack).unwrap_or_else(|_| json!([])));
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO alumni_portfolios
                (id, alumni_profile_id, title, summary, category, tech_stack,
                 project_url, repo_url, youtube_demo_url, thumbnail_url, is_featured)
            VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11)
            RETURNING id, alumni_profile_id, title, summary, category, tech_stack,
                      project_url, repo_url, youtube_demo_url, thumbnail_url,
                      is_featured, created_at, updated_at
            "#,
            [
                Uuid::now_v7().into(),
                profile_id.into(),
                req.title.trim().to_string().into(),
                req.summary.trim().to_string().into(),
                req.category.trim().to_string().into(),
                tech_json.into(),
                opt_trim(req.project_url).into(),
                opt_trim(req.repo_url).into(),
                opt_trim(req.youtube_demo_url).into(),
                opt_trim(req.thumbnail_url).into(),
                req.is_featured.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal menambahkan portofolio".to_string()))?;
    row_to_portfolio(&row)
}

async fn ensure_portfolio_owner(
    db: &DatabaseConnection,
    auth: &AuthUser,
    portfolio_id: Uuid,
) -> AppResult<Uuid> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT p.id FROM alumni_portfolios p
            INNER JOIN alumni_profiles ap ON ap.id = p.alumni_profile_id
            WHERE p.id = $1 AND ap.user_id = $2
            "#,
            [portfolio_id.into(), auth.user_id.into()],
        ))
        .await?;
    row.map(|r| r.try_get::<Uuid>("", "id"))
        .transpose()?
        .ok_or_else(|| {
            AppError::NotFound("Portofolio tidak ditemukan atau bukan milik Anda".to_string())
        })
}

pub async fn update_portfolio(
    db: &DatabaseConnection,
    auth: &AuthUser,
    portfolio_id: Uuid,
    req: UpsertPortfolioRequest,
) -> AppResult<AlumniPortfolioDto> {
    validate_portfolio_request(&req)?;
    let id = ensure_portfolio_owner(db, auth, portfolio_id).await?;
    let tech_json = json_text(&serde_json::to_value(&req.tech_stack).unwrap_or_else(|_| json!([])));
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            UPDATE alumni_portfolios
            SET title = $1, summary = $2, category = $3, tech_stack = $4::jsonb,
                project_url = $5, repo_url = $6, youtube_demo_url = $7,
                thumbnail_url = $8, is_featured = $9, updated_at = NOW()
            WHERE id = $10
            RETURNING id, alumni_profile_id, title, summary, category, tech_stack,
                      project_url, repo_url, youtube_demo_url, thumbnail_url,
                      is_featured, created_at, updated_at
            "#,
            [
                req.title.trim().to_string().into(),
                req.summary.trim().to_string().into(),
                req.category.trim().to_string().into(),
                tech_json.into(),
                opt_trim(req.project_url).into(),
                opt_trim(req.repo_url).into(),
                opt_trim(req.youtube_demo_url).into(),
                opt_trim(req.thumbnail_url).into(),
                req.is_featured.into(),
                id.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal memperbarui portofolio".to_string()))?;
    row_to_portfolio(&row)
}

pub async fn delete_portfolio(
    db: &DatabaseConnection,
    auth: &AuthUser,
    portfolio_id: Uuid,
) -> AppResult<()> {
    let id = ensure_portfolio_owner(db, auth, portfolio_id).await?;
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "DELETE FROM alumni_portfolios WHERE id = $1",
        [id.into()],
    ))
    .await?;
    Ok(())
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct AlumniSearchFilter {
    pub skill: Option<String>,
    pub city: Option<String>,
    pub batch: Option<i32>,
    pub open_to_work: Option<bool>,
    pub certificate: Option<String>,
}

pub async fn list_public_alumni(
    db: &DatabaseConnection,
    table: &TableQuery,
    filter: &AlumniSearchFilter,
) -> AppResult<(Vec<AlumniProfileDto>, PaginationMeta)> {
    let page = table.normalized_page();
    let per_page = table.normalized_per_page();
    let mut conditions: Vec<String> = vec![PUBLIC_GATE_SQL.trim().to_string()];
    let mut values: Vec<Value> = Vec::new();
    let mut idx = 1;

    if let Some(search) = table.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!(
            "(u.full_name ILIKE ${idx} OR ap.headline ILIKE ${idx} OR ap.current_role_title ILIKE ${idx} OR ap.company_or_campus ILIKE ${idx} OR ap.bio ILIKE ${idx} OR ap.skills::text ILIKE ${idx})"
        ));
        values.push(format!("%{search}%").into());
        idx += 1;
    }
    if let Some(skill) = filter.skill.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!(
            "EXISTS (SELECT 1 FROM jsonb_array_elements_text(ap.skills) s WHERE s ILIKE ${idx})"
        ));
        values.push(format!("%{skill}%").into());
        idx += 1;
    }
    if let Some(city) = filter.city.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!("ap.city ILIKE ${idx}"));
        values.push(format!("%{city}%").into());
        idx += 1;
    }
    if let Some(batch) = filter.batch {
        conditions.push(format!("ap.graduation_batch = ${idx}"));
        values.push(batch.into());
        idx += 1;
    }
    if let Some(open) = filter.open_to_work {
        conditions.push(format!("ap.is_open_to_work = ${idx}"));
        values.push(open.into());
        idx += 1;
    }
    if let Some(cert) = filter
        .certificate
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        conditions.push(format!(
            "EXISTS (SELECT 1 FROM certificates c LEFT JOIN courses co ON co.id = c.course_id LEFT JOIN exams e ON e.id = c.exam_id WHERE c.user_id = u.id AND c.revoked_at IS NULL AND (c.certificate_number ILIKE ${idx} OR c.verification_code ILIKE ${idx} OR COALESCE(co.title, e.title, '') ILIKE ${idx}))"
        ));
        values.push(format!("%{cert}%").into());
        idx += 1;
    }
    let where_clause = format!(" WHERE {}", conditions.join(" AND "));

    let count_sql = format!(
        "SELECT COUNT(*)::bigint AS cnt FROM alumni_profiles ap INNER JOIN users u ON u.id = ap.user_id{where_clause}"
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
        "{PROFILE_SELECT}{where_clause} ORDER BY ap.is_open_to_work DESC, ap.updated_at DESC LIMIT ${limit_idx} OFFSET ${offset_idx}"
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, values))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let mut profile = row_to_profile(&row, true, true)?;
        profile.portfolios = load_portfolios(db, profile.id).await?;
        profile.verified_certificates = load_verified_certificates(db, profile.user_id).await?;
        items.push(profile);
    }
    Ok((items, PaginationMeta::new(page, per_page, total)))
}

async fn load_public_profile_by_id(
    db: &DatabaseConnection,
    profile_id: Uuid,
    extra_conditions: &str,
    values: Vec<Value>,
) -> AppResult<Option<AlumniProfileDto>> {
    let sql = format!(
        "{PROFILE_SELECT} WHERE ap.id = $1 AND {} {extra_conditions}",
        PUBLIC_GATE_SQL.trim()
    );
    let mut all_values = values;
    all_values.insert(0, profile_id.into());
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            sql,
            all_values,
        ))
        .await?;
    let Some(row) = row else {
        return Ok(None);
    };
    let mut profile = row_to_profile(&row, true, true)?;
    profile.portfolios = load_portfolios(db, profile.id).await?;
    profile.verified_certificates = load_verified_certificates(db, profile.user_id).await?;
    Ok(Some(profile))
}

pub async fn get_public_alumni(
    db: &DatabaseConnection,
    profile_id: Uuid,
) -> AppResult<AlumniProfileDto> {
    load_public_profile_by_id(db, profile_id, "", Vec::new())
        .await?
        .ok_or_else(|| {
            AppError::NotFound(
                "Profil alumni tidak ditemukan atau belum mengaktifkan visibilitas publik"
                    .to_string(),
            )
        })
}

pub async fn search_talent(
    db: &DatabaseConnection,
    auth: &AuthUser,
    table: &TableQuery,
    filter: &AlumniSearchFilter,
) -> AppResult<(Vec<AlumniProfileDto>, PaginationMeta)> {
    require_any_role(auth, &["recruiter", "admin"])?;
    list_public_alumni(db, table, filter).await
}

pub async fn get_talent_detail(
    db: &DatabaseConnection,
    auth: &AuthUser,
    profile_id: Uuid,
) -> AppResult<AlumniProfileDto> {
    require_any_role(auth, &["recruiter", "admin"])?;
    load_public_profile_by_id(db, profile_id, "", Vec::new())
        .await?
        .ok_or_else(|| {
            AppError::NotFound(
                "Talenta tidak ditemukan atau belum memberi persetujuan visibilitas publik"
                    .to_string(),
            )
        })
}

/// Public opt-in profile for a specific user, used to enrich job applications only when visible.
pub async fn get_visible_public_profile_by_user(
    db: &DatabaseConnection,
    user_id: Uuid,
) -> AppResult<Option<AlumniProfileDto>> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("{PROFILE_SELECT} WHERE ap.user_id = $1 AND {}", PUBLIC_GATE_SQL.trim()),
            [user_id.into()],
        ))
        .await?;
    let Some(row) = row else {
        return Ok(None);
    };
    let mut profile = row_to_profile(&row, true, true)?;
    profile.portfolios = load_portfolios(db, profile.id).await?;
    Ok(Some(profile))
}
