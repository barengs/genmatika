use chrono::{DateTime, Duration as ChronoDuration, NaiveDate, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, Value};
use serde::{Deserialize, Serialize};
use serde_json::json;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    dto::{PaginationMeta, TableQuery},
    error::{AppError, AppResult},
    middlewares::{AuthUser, require_permission},
    services::learning_service::extract_youtube_id,
};

pub const MOTIVATION_TYPES: &[&str] = &["quote", "success_story"];
pub const MOTIVATION_STATUSES: &[&str] = &["draft", "published", "archived"];
pub const CHALLENGE_STATUSES: &[&str] = &["draft", "active", "completed"];
pub const REPORT_TARGET_TYPES: &[&str] = &["motivation", "reflection", "comment"];
pub const REPORT_STATUSES: &[&str] = &["open", "resolved", "dismissed"];
pub const REPORT_RESOLUTIONS: &[&str] = &["resolved", "dismissed"];
pub const DEFAULT_MOOD: &str = "netral";

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct MotivationDto {
    pub id: Uuid,
    #[serde(rename = "type")]
    pub item_type: String,
    pub theme_category: String,
    pub title: Option<String>,
    pub content: String,
    pub author_name: String,
    pub thumbnail_url: Option<String>,
    pub video_embed_url: Option<String>,
    pub youtube_video_id: Option<String>,
    pub is_featured: bool,
    pub published_at: Option<DateTime<Utc>>,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct DailyQuoteDto {
    pub date: String,
    pub quote: MotivationDto,
    pub share_text: String,
    pub share_url: String,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpsertQuoteRequest {
    pub content: String,
    #[serde(default)]
    pub author_name: Option<String>,
    #[serde(default)]
    pub theme_category: Option<String>,
    #[serde(default)]
    pub thumbnail_url: Option<String>,
    #[serde(default)]
    pub is_featured: Option<bool>,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpsertStoryRequest {
    pub title: String,
    pub content: String,
    #[serde(default)]
    pub author_name: Option<String>,
    #[serde(default)]
    pub theme_category: Option<String>,
    #[serde(default)]
    pub thumbnail_url: Option<String>,
    #[serde(default)]
    pub video_embed_url: Option<String>,
    #[serde(default)]
    pub is_featured: Option<bool>,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ChallengeDto {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub start_date: DateTime<Utc>,
    pub end_date: DateTime<Utc>,
    pub points_reward: i32,
    pub status: String,
    pub has_submitted: bool,
    pub my_reflection_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateChallengeRequest {
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub start_date: Option<DateTime<Utc>>,
    #[serde(default)]
    pub end_date: Option<DateTime<Utc>>,
    #[serde(default)]
    pub points_reward: Option<i32>,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpdateChallengeRequest {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub start_date: Option<DateTime<Utc>>,
    #[serde(default)]
    pub end_date: Option<DateTime<Utc>>,
    #[serde(default)]
    pub points_reward: Option<i32>,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateReflectionRequest {
    #[serde(default)]
    pub challenge_id: Option<Uuid>,
    pub content: String,
    #[serde(default)]
    pub mood_tag: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ReflectionDto {
    pub id: Uuid,
    pub user_id: Uuid,
    pub challenge_id: Option<Uuid>,
    pub challenge_title: Option<String>,
    pub content: String,
    pub mood_tag: String,
    pub points_awarded: i32,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AchievementDto {
    pub id: Uuid,
    pub code: String,
    pub name: String,
    pub description: String,
    pub icon_url: String,
    pub points: i32,
    pub earned: bool,
    pub earned_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct PointsLedgerDto {
    pub id: Uuid,
    pub points: i32,
    pub source_type: String,
    pub source_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct UserAchievementsDto {
    pub user_id: Uuid,
    pub total_points: i64,
    pub level: i32,
    pub level_title: String,
    pub next_level_points: i64,
    pub current_streak_days: i64,
    pub longest_streak_days: i64,
    pub reflection_count: i64,
    pub challenge_completion_count: i64,
    pub achievements: Vec<AchievementDto>,
    pub recent_points: Vec<PointsLedgerDto>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateReportRequest {
    pub target_type: String,
    pub target_id: Uuid,
    pub reason: String,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct ResolveReportRequest {
    pub status: String,
    #[serde(default)]
    pub resolution_note: Option<String>,
    #[serde(default)]
    pub take_down: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ContentReportDto {
    pub id: Uuid,
    pub reporter_id: Uuid,
    pub reporter_name: String,
    pub target_type: String,
    pub target_id: Uuid,
    pub reason: String,
    pub status: String,
    pub resolution_note: String,
    pub resolved_by: Option<Uuid>,
    pub resolver_name: Option<String>,
    pub resolved_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub target_preview: Option<String>,
}

fn opt_trim(value: Option<String>) -> Option<String> {
    value.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

fn row_to_motivation(row: &sea_orm::QueryResult) -> AppResult<MotivationDto> {
    let video_embed_url: Option<String> = row.try_get("", "video_embed_url")?;
    let youtube_video_id = video_embed_url
        .as_deref()
        .and_then(extract_youtube_id);
    Ok(MotivationDto {
        id: row.try_get("", "id")?,
        item_type: row.try_get("", "type")?,
        theme_category: row.try_get("", "theme_category")?,
        title: row.try_get("", "title")?,
        content: row.try_get("", "content")?,
        author_name: row.try_get("", "author_name")?,
        thumbnail_url: row.try_get("", "thumbnail_url")?,
        video_embed_url,
        youtube_video_id,
        is_featured: row.try_get("", "is_featured")?,
        published_at: row.try_get("", "published_at")?,
        status: row.try_get("", "status")?,
        created_at: row.try_get("", "created_at")?,
        updated_at: row.try_get("", "updated_at")?,
    })
}

const MOTIVATION_SELECT: &str = r#"
SELECT id, type, theme_category, title, content, author_name, thumbnail_url,
       video_embed_url, is_featured, published_at, status, created_at, updated_at
FROM motivations
"#;

async fn load_motivation(db: &DatabaseConnection, id: Uuid) -> AppResult<MotivationDto> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("{MOTIVATION_SELECT} WHERE id = $1"),
            [id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Konten inspirasi tidak ditemukan".to_string()))?;
    row_to_motivation(&row)
}

async fn list_motivations_by_type(
    db: &DatabaseConnection,
    item_type: &str,
    table: &TableQuery,
    theme: Option<&str>,
) -> AppResult<(Vec<MotivationDto>, PaginationMeta)> {
    let page = table.normalized_page();
    let per_page = table.normalized_per_page();
    let mut conditions = vec![
        format!("type = '{}'", item_type.replace('\'', "")),
        "status = 'published'".to_string(),
    ];
    let mut values: Vec<Value> = Vec::new();
    let mut idx = 1;
    if let Some(theme) = theme.map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!("theme_category ILIKE ${idx}"));
        values.push(format!("%{theme}%").into());
        idx += 1;
    }
    if let Some(search) = table.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!(
            "(COALESCE(title, '') ILIKE ${idx} OR content ILIKE ${idx} OR author_name ILIKE ${idx})"
        ));
        values.push(format!("%{search}%").into());
        idx += 1;
    }
    let where_clause = format!(" WHERE {}", conditions.join(" AND "));
    let total = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("SELECT COUNT(*)::bigint AS cnt FROM motivations{where_clause}"),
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
        "{MOTIVATION_SELECT}{where_clause} ORDER BY is_featured DESC, COALESCE(published_at, created_at) DESC LIMIT ${limit_idx} OFFSET ${offset_idx}"
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, values))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(row_to_motivation(&row)?);
    }
    Ok((items, PaginationMeta::new(page, per_page, total)))
}

pub async fn list_quotes(
    db: &DatabaseConnection,
    table: &TableQuery,
    theme: Option<&str>,
) -> AppResult<(Vec<MotivationDto>, PaginationMeta)> {
    list_motivations_by_type(db, "quote", table, theme).await
}

pub async fn list_stories(
    db: &DatabaseConnection,
    table: &TableQuery,
    theme: Option<&str>,
) -> AppResult<(Vec<MotivationDto>, PaginationMeta)> {
    list_motivations_by_type(db, "success_story", table, theme).await
}

pub async fn get_story(db: &DatabaseConnection, id: Uuid) -> AppResult<MotivationDto> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("{MOTIVATION_SELECT} WHERE id = $1 AND type = 'success_story' AND status = 'published'"),
            [id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Kisah inspirasi tidak ditemukan".to_string()))?;
    row_to_motivation(&row)
}

pub async fn daily_quote(db: &DatabaseConnection) -> AppResult<DailyQuoteDto> {
    let row = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            format!(
                "{MOTIVATION_SELECT} WHERE type = 'quote' AND status = 'published' ORDER BY md5(id::text || CURRENT_DATE::text) LIMIT 1"
            ),
        ))
        .await?
        .ok_or_else(|| {
            AppError::NotFound("Belum ada kutipan motivasi yang dipublikasikan".to_string())
        })?;
    let quote = row_to_motivation(&row)?;
    let date = Utc::now().format("%Y-%m-%d").to_string();
    let share_text = format!(
        "\"{}\" — {}\n\n#GENMATIKA #Inspire",
        quote.content, quote.author_name
    );
    let share_url = format!("/inspire?quote={}", quote.id);
    Ok(DailyQuoteDto {
        date,
        quote,
        share_text,
        share_url,
    })
}

fn normalize_motivation_status(status: Option<&str>, default_status: &str) -> AppResult<String> {
    let st = status.map(str::trim).filter(|s| !s.is_empty()).unwrap_or(default_status);
    if !MOTIVATION_STATUSES.contains(&st) {
        return Err(AppError::Validation(
            "Status konten harus draft, published, atau archived".to_string(),
        ));
    }
    Ok(st.to_string())
}

pub async fn create_quote(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: UpsertQuoteRequest,
) -> AppResult<MotivationDto> {
    require_permission(auth, "news:manage")?;
    let content = req.content.trim().to_string();
    if content.is_empty() {
        return Err(AppError::Validation("Isi kutipan wajib diisi".to_string()));
    }
    if content.chars().count() > 600 {
        return Err(AppError::Validation(
            "Isi kutipan maksimal 600 karakter".to_string(),
        ));
    }
    let status = normalize_motivation_status(req.status.as_deref(), "published")?;
    let author_name = opt_trim(req.author_name).unwrap_or_else(|| "GENMATIKA".to_string());
    let theme = opt_trim(req.theme_category).unwrap_or_else(|| "umum".to_string());
    let published_at = if status == "published" {
        Some(Utc::now())
    } else {
        None
    };
    let id = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO motivations
            (id, type, theme_category, content, author_name, thumbnail_url,
             is_featured, published_at, status, created_by)
        VALUES ($1, 'quote', $2, $3, $4, $5, $6, $7, $8, $9)
        "#,
        [
            id.into(),
            theme.into(),
            content.into(),
            author_name.into(),
            opt_trim(req.thumbnail_url).into(),
            req.is_featured.unwrap_or(false).into(),
            published_at.into(),
            status.into(),
            auth.user_id.into(),
        ],
    ))
    .await?;
    load_motivation(db, id).await
}

pub async fn update_quote(
    db: &DatabaseConnection,
    auth: &AuthUser,
    quote_id: Uuid,
    req: UpsertQuoteRequest,
) -> AppResult<MotivationDto> {
    require_permission(auth, "news:manage")?;
    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT status, published_at FROM motivations WHERE id = $1 AND type = 'quote'",
            [quote_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Kutipan tidak ditemukan".to_string()))?;
    let content = req.content.trim().to_string();
    if content.is_empty() {
        return Err(AppError::Validation("Isi kutipan wajib diisi".to_string()));
    }
    let status = normalize_motivation_status(
        req.status.as_deref(),
        &existing.try_get::<String>("", "status").unwrap_or_else(|_| "published".to_string()),
    )?;
    let existing_pub: Option<DateTime<Utc>> = existing.try_get("", "published_at")?;
    let published_at = if status == "published" {
        existing_pub.or_else(|| Some(Utc::now()))
    } else {
        existing_pub
    };
    let author_name = opt_trim(req.author_name).unwrap_or_else(|| "GENMATIKA".to_string());
    let theme = opt_trim(req.theme_category).unwrap_or_else(|| "umum".to_string());
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE motivations
        SET theme_category = $1, content = $2, author_name = $3, thumbnail_url = $4,
            is_featured = $5, published_at = $6, status = $7, updated_at = NOW()
        WHERE id = $8 AND type = 'quote'
        "#,
        [
            theme.into(),
            content.into(),
            author_name.into(),
            opt_trim(req.thumbnail_url).into(),
            req.is_featured.unwrap_or(false).into(),
            published_at.into(),
            status.into(),
            quote_id.into(),
        ],
    ))
    .await?;
    load_motivation(db, quote_id).await
}

pub async fn create_story(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: UpsertStoryRequest,
) -> AppResult<MotivationDto> {
    require_permission(auth, "news:manage")?;
    let title = req.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::Validation("Judul kisah inspirasi wajib diisi".to_string()));
    }
    let content = req.content.trim().to_string();
    if content.is_empty() {
        return Err(AppError::Validation("Isi kisah inspirasi wajib diisi".to_string()));
    }
    let video_url = opt_trim(req.video_embed_url);
    if let Some(url) = &video_url {
        if extract_youtube_id(url).is_none() {
            return Err(AppError::Validation(
                "video_embed_url harus berupa tautan YouTube yang valid".to_string(),
            ));
        }
    }
    let status = normalize_motivation_status(req.status.as_deref(), "published")?;
    let author_name = opt_trim(req.author_name).unwrap_or_else(|| "GENMATIKA".to_string());
    let theme = opt_trim(req.theme_category).unwrap_or_else(|| "umum".to_string());
    let published_at = if status == "published" {
        Some(Utc::now())
    } else {
        None
    };
    let id = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO motivations
            (id, type, theme_category, title, content, author_name, thumbnail_url,
             video_embed_url, is_featured, published_at, status, created_by)
        VALUES ($1, 'success_story', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        "#,
        [
            id.into(),
            theme.into(),
            title.into(),
            content.into(),
            author_name.into(),
            opt_trim(req.thumbnail_url).into(),
            video_url.into(),
            req.is_featured.unwrap_or(false).into(),
            published_at.into(),
            status.into(),
            auth.user_id.into(),
        ],
    ))
    .await?;
    load_motivation(db, id).await
}

pub async fn update_story(
    db: &DatabaseConnection,
    auth: &AuthUser,
    story_id: Uuid,
    req: UpsertStoryRequest,
) -> AppResult<MotivationDto> {
    require_permission(auth, "news:manage")?;
    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT status, published_at FROM motivations WHERE id = $1 AND type = 'success_story'",
            [story_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Kisah inspirasi tidak ditemukan".to_string()))?;
    let title = req.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::Validation("Judul kisah inspirasi wajib diisi".to_string()));
    }
    let content = req.content.trim().to_string();
    if content.is_empty() {
        return Err(AppError::Validation("Isi kisah inspirasi wajib diisi".to_string()));
    }
    let video_url = opt_trim(req.video_embed_url);
    if let Some(url) = &video_url {
        if extract_youtube_id(url).is_none() {
            return Err(AppError::Validation(
                "video_embed_url harus berupa tautan YouTube yang valid".to_string(),
            ));
        }
    }
    let status = normalize_motivation_status(
        req.status.as_deref(),
        &existing.try_get::<String>("", "status").unwrap_or_else(|_| "published".to_string()),
    )?;
    let existing_pub: Option<DateTime<Utc>> = existing.try_get("", "published_at")?;
    let published_at = if status == "published" {
        existing_pub.or_else(|| Some(Utc::now()))
    } else {
        existing_pub
    };
    let author_name = opt_trim(req.author_name).unwrap_or_else(|| "GENMATIKA".to_string());
    let theme = opt_trim(req.theme_category).unwrap_or_else(|| "umum".to_string());
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE motivations
        SET theme_category = $1, title = $2, content = $3, author_name = $4,
            thumbnail_url = $5, video_embed_url = $6, is_featured = $7,
            published_at = $8, status = $9, updated_at = NOW()
        WHERE id = $10 AND type = 'success_story'
        "#,
        [
            theme.into(),
            title.into(),
            content.into(),
            author_name.into(),
            opt_trim(req.thumbnail_url).into(),
            video_url.into(),
            req.is_featured.unwrap_or(false).into(),
            published_at.into(),
            status.into(),
            story_id.into(),
        ],
    ))
    .await?;
    load_motivation(db, story_id).await
}

fn row_to_challenge(
    row: &sea_orm::QueryResult,
    has_submitted: bool,
    my_reflection_id: Option<Uuid>,
) -> AppResult<ChallengeDto> {
    Ok(ChallengeDto {
        id: row.try_get("", "id")?,
        title: row.try_get("", "title")?,
        description: row.try_get("", "description")?,
        start_date: row.try_get("", "start_date")?,
        end_date: row.try_get("", "end_date")?,
        points_reward: row.try_get("", "points_reward")?,
        status: row.try_get("", "status")?,
        has_submitted,
        my_reflection_id,
        created_at: row.try_get("", "created_at")?,
    })
}

pub async fn list_challenges(
    db: &DatabaseConnection,
    viewer: Option<&AuthUser>,
    table: &TableQuery,
    status_filter: Option<&str>,
) -> AppResult<(Vec<ChallengeDto>, PaginationMeta)> {
    let page = table.normalized_page();
    let per_page = table.normalized_per_page();
    let mut conditions: Vec<String> = Vec::new();
    let mut values: Vec<Value> = Vec::new();
    let mut idx = 1;
    let can_manage = viewer
        .map(|u| u.has_permission("news:manage"))
        .unwrap_or(false);
    if let Some(st) = status_filter.map(str::trim).filter(|s| !s.is_empty()) {
        if !CHALLENGE_STATUSES.contains(&st) {
            return Err(AppError::Validation(
                "Status tantangan harus draft, active, atau completed".to_string(),
            ));
        }
        if can_manage {
            conditions.push(format!("status = ${idx}"));
            values.push(st.to_string().into());
            idx += 1;
        } else {
            conditions.push(format!("status = ${idx}"));
            values.push((if st == "completed" { "completed" } else { "active" }).to_string().into());
            idx += 1;
        }
    } else if !can_manage {
        conditions.push(format!("status = ${idx}"));
        values.push("active".to_string().into());
        idx += 1;
    }
    if let Some(search) = table.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!("(title ILIKE ${idx} OR description ILIKE ${idx})"));
        values.push(format!("%{search}%").into());
        idx += 1;
    }
    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!(" WHERE {}", conditions.join(" AND "))
    };
    let total = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("SELECT COUNT(*)::bigint AS cnt FROM challenges{where_clause}"),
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
        "SELECT id, title, description, start_date, end_date, points_reward, status, created_at FROM challenges{where_clause} ORDER BY start_date DESC LIMIT ${limit_idx} OFFSET ${offset_idx}"
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, values))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let cid: Uuid = row.try_get("", "id")?;
        let (has_submitted, my_reflection_id) = if let Some(u) = viewer {
            let r = db
                .query_one_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "SELECT id FROM user_reflections WHERE user_id = $1 AND challenge_id = $2",
                    [u.user_id.into(), cid.into()],
                ))
                .await?;
            let rid = r.and_then(|x| x.try_get::<Uuid>("", "id").ok());
            (rid.is_some(), rid)
        } else {
            (false, None)
        };
        items.push(row_to_challenge(&row, has_submitted, my_reflection_id)?);
    }
    Ok((items, PaginationMeta::new(page, per_page, total)))
}

pub async fn create_challenge(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: CreateChallengeRequest,
) -> AppResult<ChallengeDto> {
    require_permission(auth, "news:manage")?;
    let title = req.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::Validation("Judul tantangan wajib diisi".to_string()));
    }
    let status = req.status.as_deref().unwrap_or("active").trim().to_string();
    if !CHALLENGE_STATUSES.contains(&status.as_str()) {
        return Err(AppError::Validation(
            "Status tantangan harus draft, active, atau completed".to_string(),
        ));
    }
    let now = Utc::now();
    let start_date = req.start_date.unwrap_or(now);
    let end_date = req
        .end_date
        .unwrap_or_else(|| start_date + ChronoDuration::days(7));
    if end_date <= start_date {
        return Err(AppError::Validation(
            "Tanggal selesai tantangan harus setelah tanggal mulai".to_string(),
        ));
    }
    let points_reward = req.points_reward.unwrap_or(20);
    if !(1..=1000).contains(&points_reward) {
        return Err(AppError::Validation(
            "Poin tantangan harus antara 1 dan 1000".to_string(),
        ));
    }
    let id = Uuid::now_v7();
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO challenges
                (id, title, description, start_date, end_date, points_reward, status, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (title) DO UPDATE
            SET description = EXCLUDED.description, start_date = EXCLUDED.start_date,
                end_date = EXCLUDED.end_date, points_reward = EXCLUDED.points_reward,
                status = EXCLUDED.status
            RETURNING id, title, description, start_date, end_date, points_reward, status, created_at
            "#,
            [
                id.into(),
                title.into(),
                req.description.trim().to_string().into(),
                start_date.into(),
                end_date.into(),
                points_reward.into(),
                status.into(),
                auth.user_id.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal membuat tantangan".to_string()))?;
    row_to_challenge(&row, false, None)
}

pub async fn update_challenge(
    db: &DatabaseConnection,
    auth: &AuthUser,
    challenge_id: Uuid,
    req: UpdateChallengeRequest,
) -> AppResult<ChallengeDto> {
    require_permission(auth, "news:manage")?;
    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT title, description, start_date, end_date, points_reward, status FROM challenges WHERE id = $1",
            [challenge_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Tantangan tidak ditemukan".to_string()))?;
    let title = req
        .title
        .unwrap_or_else(|| existing.try_get("", "title").unwrap_or_default());
    let description = req
        .description
        .unwrap_or_else(|| existing.try_get("", "description").unwrap_or_default());
    let start_date: DateTime<Utc> = req
        .start_date
        .unwrap_or(existing.try_get("", "start_date")?);
    let end_date: DateTime<Utc> = req
        .end_date
        .unwrap_or(existing.try_get("", "end_date")?);
    if end_date <= start_date {
        return Err(AppError::Validation(
            "Tanggal selesai tantangan harus setelah tanggal mulai".to_string(),
        ));
    }
    let points_reward = req
        .points_reward
        .unwrap_or(existing.try_get("", "points_reward")?);
    if !(1..=1000).contains(&points_reward) {
        return Err(AppError::Validation(
            "Poin tantangan harus antara 1 dan 1000".to_string(),
        ));
    }
    let status = req
        .status
        .unwrap_or_else(|| existing.try_get("", "status").unwrap_or_default());
    if !CHALLENGE_STATUSES.contains(&status.as_str()) {
        return Err(AppError::Validation(
            "Status tantangan harus draft, active, atau completed".to_string(),
        ));
    }
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            UPDATE challenges
            SET title = $1, description = $2, start_date = $3, end_date = $4,
                points_reward = $5, status = $6
            WHERE id = $7
            RETURNING id, title, description, start_date, end_date, points_reward, status, created_at
            "#,
            [
                title.trim().to_string().into(),
                description.trim().to_string().into(),
                start_date.into(),
                end_date.into(),
                points_reward.into(),
                status.into(),
                challenge_id.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Tantangan tidak ditemukan".to_string()))?;
    // Preserve any existing submission reference for the moderator view
    row_to_challenge(&row, false, None)
}

/// Inserts a points ledger row idempotently for sources with an id. Returns true if newly awarded.
pub async fn award_points(
    db: &DatabaseConnection,
    user_id: Uuid,
    points: i32,
    source_type: &str,
    source_id: Option<Uuid>,
) -> AppResult<bool> {
    if points <= 0 {
        return Ok(false);
    }
    let result = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO user_points (id, user_id, points, source_type, source_id)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT DO NOTHING
            "#,
            [
                Uuid::now_v7().into(),
                user_id.into(),
                points.into(),
                source_type.to_string().into(),
                source_id.into(),
            ],
        ))
        .await?;
    Ok(result.rows_affected() > 0)
}

/// Grants an achievement by code (idempotent) and awards its bonus points once.
pub async fn award_achievement_by_code(
    db: &DatabaseConnection,
    user_id: Uuid,
    code: &str,
) -> AppResult<bool> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, points FROM achievements WHERE code = $1",
            [code.to_string().into()],
        ))
        .await?;
    let Some(row) = row else {
        return Ok(false);
    };
    let achievement_id: Uuid = row.try_get("", "id")?;
    let points: i32 = row.try_get("", "points")?;
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO user_achievements (id, user_id, achievement_id)
            VALUES ($1, $2, $3)
            ON CONFLICT (user_id, achievement_id) DO NOTHING
            "#,
            [Uuid::now_v7().into(), user_id.into(), achievement_id.into()],
        ))
        .await?;
    if res.rows_affected() > 0 && points > 0 {
        let _ = award_points(db, user_id, points, "achievement", Some(achievement_id)).await?;
        return Ok(true);
    }
    Ok(false)
}

async fn reflection_dates(db: &DatabaseConnection, user_id: Uuid) -> AppResult<Vec<NaiveDate>> {
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT DISTINCT (created_at AT TIME ZONE 'UTC')::date AS day
            FROM user_reflections
            WHERE user_id = $1
            ORDER BY day ASC
            "#,
            [user_id.into()],
        ))
        .await?;
    let mut dates = Vec::with_capacity(rows.len());
    for row in rows {
        dates.push(row.try_get::<NaiveDate>("", "day")?);
    }
    Ok(dates)
}

fn compute_streaks(dates: &[NaiveDate]) -> (i64, i64) {
    if dates.is_empty() {
        return (0, 0);
    }
    let mut longest: i64 = 0;
    let mut run: i64 = 0;
    let mut prev: Option<NaiveDate> = None;
    for &d in dates {
        if let Some(p) = prev {
            if d == p + ChronoDuration::days(1) {
                run += 1;
            } else if d == p {
                // duplicate dates should not occur due to DISTINCT, but guard anyway
            } else {
                run = 1;
            }
        } else {
            run = 1;
        }
        if run > longest {
            longest = run;
        }
        prev = Some(d);
    }
    let today = Utc::now().date_naive();
    let last = *dates.last().unwrap();
    let current = if last == today || last == today - ChronoDuration::days(1) {
        let mut count = 1_i64;
        let mut cursor = last;
        for &d in dates.iter().rev().skip(1) {
            if d + ChronoDuration::days(1) == cursor {
                count += 1;
                cursor = d;
            } else if d == cursor {
                continue;
            } else {
                break;
            }
        }
        count
    } else {
        0
    };
    (current, longest)
}

async fn load_reflection_dto(
    db: &DatabaseConnection,
    reflection_id: Uuid,
    points_awarded: i32,
) -> AppResult<ReflectionDto> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT r.id, r.user_id, r.challenge_id, c.title AS challenge_title,
                   r.content, r.mood_tag, r.created_at
            FROM user_reflections r
            LEFT JOIN challenges c ON c.id = r.challenge_id
            WHERE r.id = $1
            "#,
            [reflection_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Refleksi tidak ditemukan".to_string()))?;
    Ok(ReflectionDto {
        id: row.try_get("", "id")?,
        user_id: row.try_get("", "user_id")?,
        challenge_id: row.try_get("", "challenge_id")?,
        challenge_title: row.try_get("", "challenge_title")?,
        content: row.try_get("", "content")?,
        mood_tag: row.try_get("", "mood_tag")?,
        points_awarded,
        created_at: row.try_get("", "created_at")?,
    })
}

pub async fn create_reflection(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: CreateReflectionRequest,
) -> AppResult<ReflectionDto> {
    let content = req.content.trim().to_string();
    if content.chars().count() < 5 {
        return Err(AppError::Validation(
            "Isi refleksi minimal 5 karakter".to_string(),
        ));
    }
    if content.chars().count() > 5000 {
        return Err(AppError::Validation(
            "Isi refleksi maksimal 5000 karakter".to_string(),
        ));
    }
    let mood = opt_trim(req.mood_tag).unwrap_or_else(|| DEFAULT_MOOD.to_string());
    if mood.chars().count() > 40 {
        return Err(AppError::Validation(
            "Mood tag maksimal 40 karakter".to_string(),
        ));
    }

    let mut challenge_reward: Option<i32> = None;
    if let Some(cid) = req.challenge_id {
        let crow = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id, title, start_date, end_date, points_reward, status FROM challenges WHERE id = $1",
                [cid.into()],
            ))
            .await?
            .ok_or_else(|| AppError::NotFound("Tantangan tidak ditemukan".to_string()))?;
        let status: String = crow.try_get("", "status")?;
        if status != "active" {
            return Err(AppError::BadRequest(
                "Tantangan ini tidak sedang aktif".to_string(),
            ));
        }
        let start: DateTime<Utc> = crow.try_get("", "start_date")?;
        let end: DateTime<Utc> = crow.try_get("", "end_date")?;
        let now = Utc::now();
        if now < start || now > end {
            return Err(AppError::BadRequest(
                "Periode tantangan belum dimulai atau sudah berakhir".to_string(),
            ));
        }
        let existing = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM user_reflections WHERE user_id = $1 AND challenge_id = $2",
                [auth.user_id.into(), cid.into()],
            ))
            .await?;
        if existing.is_some() {
            return Err(AppError::Conflict(
                "Anda sudah mengirimkan refleksi untuk tantangan ini".to_string(),
            ));
        }
        challenge_reward = Some(crow.try_get("", "points_reward")?);
    }

    let reflection_id = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO user_reflections (id, user_id, challenge_id, content, mood_tag)
        VALUES ($1, $2, $3, $4, $5)
        "#,
        [
            reflection_id.into(),
            auth.user_id.into(),
            req.challenge_id.into(),
            content.into(),
            mood.into(),
        ],
    ))
    .await?;

    let (awarded_points, source_type) = if let Some(reward) = challenge_reward {
        (reward, "challenge_reflection")
    } else {
        (10, "journal_reflection")
    };
    let newly_awarded = award_points(
        db,
        auth.user_id,
        awarded_points,
        source_type,
        Some(reflection_id),
    )
    .await?;
    let points_awarded = if newly_awarded { awarded_points } else { 0 };

    // Healthy gamification: milestones only, no public competitive leaderboard.
    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM user_reflections WHERE user_id = $1",
            [auth.user_id.into()],
        ))
        .await?;
    let reflection_count = count_row
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0);
    if reflection_count <= 1 {
        let _ = award_achievement_by_code(db, auth.user_id, "first_reflection").await?;
    }
    if req.challenge_id.is_some() {
        let _ = award_achievement_by_code(db, auth.user_id, "challenge_complete").await?;
    }
    let dates = reflection_dates(db, auth.user_id).await?;
    let (current_streak, longest_streak) = compute_streaks(&dates);
    if current_streak >= 3 || longest_streak >= 3 {
        let _ = award_achievement_by_code(db, auth.user_id, "reflection_streak_3").await?;
    }
    if current_streak >= 7 || longest_streak >= 7 {
        let _ = award_achievement_by_code(db, auth.user_id, "reflection_streak_7").await?;
    }

    load_reflection_dto(db, reflection_id, points_awarded).await
}

pub async fn list_reflections(
    db: &DatabaseConnection,
    auth: &AuthUser,
    table: &TableQuery,
    challenge_id: Option<Uuid>,
) -> AppResult<(Vec<ReflectionDto>, PaginationMeta)> {
    let page = table.normalized_page();
    let per_page = table.normalized_per_page();
    let mut conditions = vec!["r.user_id = $1".to_string()];
    let mut values: Vec<Value> = vec![auth.user_id.into()];
    let mut idx = 2;
    if let Some(cid) = challenge_id {
        conditions.push(format!("r.challenge_id = ${idx}"));
        values.push(cid.into());
        idx += 1;
    }
    if let Some(search) = table.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!("(r.content ILIKE ${idx} OR r.mood_tag ILIKE ${idx})"));
        values.push(format!("%{search}%").into());
        idx += 1;
    }
    let where_clause = format!(" WHERE {}", conditions.join(" AND "));
    let total = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("SELECT COUNT(*)::bigint AS cnt FROM user_reflections r{where_clause}"),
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
        r#"
        SELECT r.id, r.user_id, r.challenge_id, c.title AS challenge_title,
               r.content, r.mood_tag, r.created_at,
               COALESCE((SELECT SUM(up.points)::int FROM user_points up
                         WHERE up.user_id = r.user_id
                           AND up.source_id = r.id
                           AND up.source_type IN ('challenge_reflection', 'journal_reflection')), 0) AS points_awarded
        FROM user_reflections r
        LEFT JOIN challenges c ON c.id = r.challenge_id
        {where_clause} ORDER BY r.created_at DESC LIMIT ${limit_idx} OFFSET ${offset_idx}
        "#
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, values))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(ReflectionDto {
            id: row.try_get("", "id")?,
            user_id: row.try_get("", "user_id")?,
            challenge_id: row.try_get("", "challenge_id")?,
            challenge_title: row.try_get("", "challenge_title")?,
            content: row.try_get("", "content")?,
            mood_tag: row.try_get("", "mood_tag")?,
            points_awarded: row.try_get::<i32>("", "points_awarded").unwrap_or(0),
            created_at: row.try_get("", "created_at")?,
        });
    }
    Ok((items, PaginationMeta::new(page, per_page, total)))
}

pub async fn get_my_achievements(
    db: &DatabaseConnection,
    auth: &AuthUser,
) -> AppResult<UserAchievementsDto> {
    let total_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COALESCE(SUM(points), 0)::bigint AS total FROM user_points WHERE user_id = $1",
            [auth.user_id.into()],
        ))
        .await?;
    let total_points = total_row
        .and_then(|r| r.try_get::<i64>("", "total").ok())
        .unwrap_or(0);
    let level = ((total_points / 100) + 1) as i32;
    let level_title = match level {
        1 => "Penjelajah",
        2 => "Konsisten",
        3 => "Inspirator",
        4 => "Mentor Sebaya",
        _ => "Legenda Inspire",
    }
    .to_string();
    let next_level_points = (level as i64) * 100;

    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT a.id, a.code, a.name, a.description, a.icon_url, a.points,
                   ua.achieved_at
            FROM achievements a
            LEFT JOIN user_achievements ua
              ON ua.achievement_id = a.id AND ua.user_id = $1
            ORDER BY (ua.achieved_at IS NULL) ASC, a.points ASC, a.code ASC
            "#,
            [auth.user_id.into()],
        ))
        .await?;
    let mut achievements = Vec::with_capacity(rows.len());
    for row in rows {
        let earned_at: Option<DateTime<Utc>> = row.try_get("", "achieved_at")?;
        achievements.push(AchievementDto {
            id: row.try_get("", "id")?,
            code: row.try_get("", "code")?,
            name: row.try_get("", "name")?,
            description: row.try_get("", "description")?,
            icon_url: row.try_get("", "icon_url")?,
            points: row.try_get("", "points")?,
            earned: earned_at.is_some(),
            earned_at,
        });
    }

    let ledger_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, points, source_type, source_id, created_at FROM user_points WHERE user_id = $1 ORDER BY created_at DESC LIMIT 25",
            [auth.user_id.into()],
        ))
        .await?;
    let mut recent_points = Vec::with_capacity(ledger_rows.len());
    for row in ledger_rows {
        recent_points.push(PointsLedgerDto {
            id: row.try_get("", "id")?,
            points: row.try_get("", "points")?,
            source_type: row.try_get("", "source_type")?,
            source_id: row.try_get("", "source_id")?,
            created_at: row.try_get("", "created_at")?,
        });
    }

    let dates = reflection_dates(db, auth.user_id).await?;
    let (current_streak_days, longest_streak_days) = compute_streaks(&dates);
    let counts = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT COUNT(*)::bigint AS total,
                   COUNT(*) FILTER (WHERE challenge_id IS NOT NULL)::bigint AS challenges
            FROM user_reflections WHERE user_id = $1
            "#,
            [auth.user_id.into()],
        ))
        .await?;
    let reflection_count = counts
        .as_ref()
        .and_then(|r| r.try_get::<i64>("", "total").ok())
        .unwrap_or(0);
    let challenge_completion_count = counts
        .and_then(|r| r.try_get::<i64>("", "challenges").ok())
        .unwrap_or(0);

    Ok(UserAchievementsDto {
        user_id: auth.user_id,
        total_points,
        level,
        level_title,
        next_level_points,
        current_streak_days,
        longest_streak_days,
        reflection_count,
        challenge_completion_count,
        achievements,
        recent_points,
    })
}

async fn target_exists_and_preview(
    db: &DatabaseConnection,
    target_type: &str,
    target_id: Uuid,
) -> AppResult<Option<String>> {
    let sql = match target_type {
        "motivation" => "SELECT content FROM motivations WHERE id = $1",
        "reflection" => "SELECT content FROM user_reflections WHERE id = $1",
        "comment" => "SELECT body AS content FROM article_comments WHERE id = $1",
        _ => return Ok(None),
    };
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            sql,
            [target_id.into()],
        ))
        .await?;
    Ok(row.and_then(|r| r.try_get::<String>("", "content").ok()))
}

fn preview_text(text: &str) -> String {
    let compact = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if compact.chars().count() > 160 {
        let truncated: String = compact.chars().take(157).collect();
        format!("{truncated}...")
    } else {
        compact
    }
}

async fn load_report(
    db: &DatabaseConnection,
    report_id: Uuid,
) -> AppResult<ContentReportDto> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT cr.id, cr.reporter_id, rep.full_name AS reporter_name,
                   cr.target_type, cr.target_id, cr.reason, cr.status,
                   cr.resolution_note, cr.resolved_by, res.full_name AS resolver_name,
                   cr.resolved_at, cr.created_at
            FROM content_reports cr
            INNER JOIN users rep ON rep.id = cr.reporter_id
            LEFT JOIN users res ON res.id = cr.resolved_by
            WHERE cr.id = $1
            "#,
            [report_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Laporan konten tidak ditemukan".to_string()))?;
    let target_type: String = row.try_get("", "target_type")?;
    let target_id: Uuid = row.try_get("", "target_id")?;
    let target_preview = target_exists_and_preview(db, &target_type, target_id)
        .await?
        .map(|c| preview_text(&c));
    Ok(ContentReportDto {
        id: row.try_get("", "id")?,
        reporter_id: row.try_get("", "reporter_id")?,
        reporter_name: row.try_get("", "reporter_name")?,
        target_type,
        target_id,
        reason: row.try_get("", "reason")?,
        status: row.try_get("", "status")?,
        resolution_note: row.try_get("", "resolution_note")?,
        resolved_by: row.try_get("", "resolved_by")?,
        resolver_name: row.try_get("", "resolver_name")?,
        resolved_at: row.try_get("", "resolved_at")?,
        created_at: row.try_get("", "created_at")?,
        target_preview,
    })
}

pub async fn create_report(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: CreateReportRequest,
) -> AppResult<ContentReportDto> {
    let target_type = req.target_type.trim().to_string();
    if !REPORT_TARGET_TYPES.contains(&target_type.as_str()) {
        return Err(AppError::Validation(
            "target_type harus motivation, reflection, atau comment".to_string(),
        ));
    }
    let reason = req.reason.trim().to_string();
    if reason.chars().count() < 5 {
        return Err(AppError::Validation(
            "Alasan laporan minimal 5 karakter".to_string(),
        ));
    }
    if target_exists_and_preview(db, &target_type, req.target_id)
        .await?
        .is_none()
    {
        return Err(AppError::NotFound(
            "Konten yang dilaporkan tidak ditemukan".to_string(),
        ));
    }
    let dup = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM content_reports WHERE reporter_id = $1 AND target_type = $2 AND target_id = $3 AND status = 'open'",
            [auth.user_id.into(), target_type.clone().into(), req.target_id.into()],
        ))
        .await?;
    if dup.is_some() {
        return Err(AppError::Conflict(
            "Anda sudah memiliki laporan terbuka untuk konten ini".to_string(),
        ));
    }
    let id = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO content_reports (id, reporter_id, target_type, target_id, reason, status)
        VALUES ($1, $2, $3, $4, $5, 'open')
        "#,
        [
            id.into(),
            auth.user_id.into(),
            target_type.into(),
            req.target_id.into(),
            reason.into(),
        ],
    ))
    .await?;
    load_report(db, id).await
}

pub async fn list_reports(
    db: &DatabaseConnection,
    auth: &AuthUser,
    table: &TableQuery,
    status: Option<&str>,
) -> AppResult<(Vec<ContentReportDto>, PaginationMeta)> {
    require_permission(auth, "news:manage")?;
    let page = table.normalized_page();
    let per_page = table.normalized_per_page();
    let mut conditions: Vec<String> = Vec::new();
    let mut values: Vec<Value> = Vec::new();
    let mut idx = 1;
    if let Some(st) = status.map(str::trim).filter(|s| !s.is_empty()) {
        if !REPORT_STATUSES.contains(&st) {
            return Err(AppError::Validation(
                "Status laporan harus open, resolved, atau dismissed".to_string(),
            ));
        }
        conditions.push(format!("cr.status = ${idx}"));
        values.push(st.to_string().into());
        idx += 1;
    }
    if let Some(search) = table.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!(
            "(cr.reason ILIKE ${idx} OR rep.full_name ILIKE ${idx} OR cr.target_type ILIKE ${idx})"
        ));
        values.push(format!("%{search}%").into());
        idx += 1;
    }
    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!(" WHERE {}", conditions.join(" AND "))
    };
    let total = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("SELECT COUNT(*)::bigint AS cnt FROM content_reports cr INNER JOIN users rep ON rep.id = cr.reporter_id{where_clause}"),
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
        r#"
        SELECT cr.id FROM content_reports cr
        INNER JOIN users rep ON rep.id = cr.reporter_id
        {where_clause}
        ORDER BY (cr.status = 'open') DESC, cr.created_at DESC
        LIMIT ${limit_idx} OFFSET ${offset_idx}
        "#
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, values))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let id: Uuid = row.try_get("", "id")?;
        items.push(load_report(db, id).await?);
    }
    Ok((items, PaginationMeta::new(page, per_page, total)))
}

pub async fn resolve_report(
    db: &DatabaseConnection,
    auth: &AuthUser,
    report_id: Uuid,
    req: ResolveReportRequest,
) -> AppResult<ContentReportDto> {
    require_permission(auth, "news:manage")?;
    let status = req.status.trim().to_string();
    if !REPORT_RESOLUTIONS.contains(&status.as_str()) {
        return Err(AppError::Validation(
            "Status penyelesaian laporan harus resolved atau dismissed".to_string(),
        ));
    }
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT target_type, target_id FROM content_reports WHERE id = $1",
            [report_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Laporan konten tidak ditemukan".to_string()))?;
    let target_type: String = row.try_get("", "target_type")?;
    let target_id: Uuid = row.try_get("", "target_id")?;
    let note = req.resolution_note.unwrap_or_default().trim().to_string();
    if req.take_down.unwrap_or(false) && note.is_empty() {
        return Err(AppError::Validation(
            "Catatan penyelesaian wajib diisi jika konten diturunkan".to_string(),
        ));
    }
    if req.take_down.unwrap_or(false) {
        match target_type.as_str() {
            "motivation" => {
                db.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "UPDATE motivations SET status = 'archived', updated_at = NOW() WHERE id = $1",
                    [target_id.into()],
                ))
                .await?;
            }
            "comment" => {
                db.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "UPDATE article_comments SET status = 'hidden' WHERE id = $1",
                    [target_id.into()],
                ))
                .await?;
            }
            _ => {}
        }
    }
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE content_reports
        SET status = $1, resolution_note = $2, resolved_by = $3, resolved_at = NOW()
        WHERE id = $4
        "#,
        [
            status.into(),
            note.into(),
            auth.user_id.into(),
            report_id.into(),
        ],
    ))
    .await?;
    load_report(db, report_id).await
}

// Referenced in schema exports / future challenge management.
#[allow(dead_code)]
fn _schema_marker() -> serde_json::Value {
    json!({ "types": MOTIVATION_TYPES })
}
