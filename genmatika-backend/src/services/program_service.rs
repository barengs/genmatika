use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, TransactionTrait};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::{AppError, AppResult};

pub const ALLOWED_PROGRAM_ICONS: &[&str] = &[
    "Brain",
    "Bot",
    "FileSpreadsheet",
    "PenTool",
    "Video",
    "Gamepad2",
    "Smartphone",
    "LineChart",
    "Code2",
    "Database",
    "Cloud",
    "Cpu",
    "Shield",
    "Globe",
    "Sparkles",
    "Layers",
    "Palette",
    "Camera",
    "Mic",
    "Megaphone",
    "Briefcase",
    "BookOpen",
    "Award",
    "Wrench",
];

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct FeaturedProgramDto {
    pub id: Uuid,
    pub slug: String,
    pub title: String,
    pub icon: String,
    pub accent_color: String,
    pub check_color: String,
    pub items: Vec<String>,
    pub cta_label: String,
    pub cta_href: String,
    pub sort_order: i32,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct UpsertFeaturedProgramRequest {
    pub title: String,
    #[serde(default)]
    pub slug: Option<String>,
    #[serde(default = "default_icon")]
    pub icon: String,
    #[serde(default = "default_accent_color")]
    pub accent_color: String,
    #[serde(default)]
    pub check_color: Option<String>,
    #[serde(default)]
    pub items: Vec<String>,
    #[serde(default = "default_cta_label")]
    pub cta_label: String,
    #[serde(default)]
    pub cta_href: Option<String>,
    #[serde(default)]
    pub sort_order: Option<i32>,
    #[serde(default = "default_true")]
    pub is_active: bool,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct ReorderFeaturedProgramsRequest {
    pub ordered_ids: Vec<Uuid>,
}

fn default_icon() -> String {
    "Brain".to_string()
}

fn default_accent_color() -> String {
    "#142D6B".to_string()
}

fn default_cta_label() -> String {
    "Pilih Program".to_string()
}

fn default_true() -> bool {
    true
}

fn normalize_slug(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut last_dash = false;
    for ch in raw.trim().to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
            last_dash = false;
        } else if !last_dash && !out.is_empty() {
            out.push('-');
            last_dash = true;
        }
    }
    while out.ends_with('-') {
        out.pop();
    }
    out
}

fn validate_hex_color(raw: &str, field_label: &str) -> AppResult<String> {
    let trimmed = raw.trim().to_uppercase();
    let bytes = trimmed.as_bytes();
    if bytes.len() == 7
        && bytes[0] == b'#'
        && bytes[1..].iter().all(|b| b.is_ascii_hexdigit())
    {
        Ok(trimmed)
    } else {
        Err(AppError::BadRequest(format!(
            "{field_label} harus berupa kode hex 6 digit yang valid (contoh: #142D6B)"
        )))
    }
}

fn validate_cta_href(raw: &str) -> AppResult<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::BadRequest(
            "Link tombol CTA tidak boleh kosong".to_string(),
        ));
    }
    if trimmed.len() > 255 {
        return Err(AppError::BadRequest(
            "Link tombol CTA maksimal 255 karakter".to_string(),
        ));
    }
    if trimmed.starts_with('/')
        || trimmed.starts_with("https://")
        || trimmed.starts_with("http://")
    {
        Ok(trimmed.to_string())
    } else {
        Err(AppError::BadRequest(
            "Link tombol CTA harus diawali /, https://, atau http://".to_string(),
        ))
    }
}

struct NormalizedProgramInput {
    slug: String,
    title: String,
    icon: String,
    accent_color: String,
    check_color: String,
    items: Vec<String>,
    cta_label: String,
    cta_href: String,
    sort_order: Option<i32>,
    is_active: bool,
}

fn validate_and_normalize(req: UpsertFeaturedProgramRequest) -> AppResult<NormalizedProgramInput> {
    let title = req.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::BadRequest(
            "Judul program wajib diisi".to_string(),
        ));
    }
    if title.len() > 160 {
        return Err(AppError::BadRequest(
            "Judul program maksimal 160 karakter".to_string(),
        ));
    }

    let slug_source = req
        .slug
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(&title);
    let slug = normalize_slug(slug_source);
    if slug.is_empty() {
        return Err(AppError::BadRequest(
            "Slug program tidak valid".to_string(),
        ));
    }
    if slug.len() > 120 {
        return Err(AppError::BadRequest(
            "Slug program maksimal 120 karakter".to_string(),
        ));
    }

    let icon = req.icon.trim().to_string();
    if !ALLOWED_PROGRAM_ICONS.contains(&icon.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Ikon '{icon}' tidak didukung"
        )));
    }

    let accent_color = validate_hex_color(&req.accent_color, "Warna aksen")?;
    let check_color = match req.check_color.as_deref() {
        Some(c) if !c.trim().is_empty() => validate_hex_color(c, "Warna centang")?,
        _ => accent_color.clone(),
    };

    let items: Vec<String> = req
        .items
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    if items.is_empty() {
        return Err(AppError::BadRequest(
            "Minimal harus ada 1 poin materi program".to_string(),
        ));
    }
    if items.len() > 12 {
        return Err(AppError::BadRequest(
            "Maksimal 12 poin materi per program".to_string(),
        ));
    }
    for item in &items {
        if item.len() > 120 {
            return Err(AppError::BadRequest(
                "Setiap poin materi maksimal 120 karakter".to_string(),
            ));
        }
    }

    let cta_label = req.cta_label.trim().to_string();
    if cta_label.is_empty() {
        return Err(AppError::BadRequest(
            "Label tombol CTA wajib diisi".to_string(),
        ));
    }
    if cta_label.len() > 64 {
        return Err(AppError::BadRequest(
            "Label tombol CTA maksimal 64 karakter".to_string(),
        ));
    }

    let cta_href = match req.cta_href.as_deref() {
        Some(h) if !h.trim().is_empty() => validate_cta_href(h)?,
        _ => format!("/register?program={slug}"),
    };

    Ok(NormalizedProgramInput {
        slug,
        title,
        icon,
        accent_color,
        check_color,
        items,
        cta_label,
        cta_href,
        sort_order: req.sort_order,
        is_active: req.is_active,
    })
}

fn row_to_dto(row: &sea_orm::QueryResult) -> AppResult<FeaturedProgramDto> {
    let items_json: serde_json::Value = row.try_get("", "items")?;
    let items: Vec<String> = serde_json::from_value(items_json).unwrap_or_default();

    Ok(FeaturedProgramDto {
        id: row.try_get("", "id")?,
        slug: row.try_get("", "slug")?,
        title: row.try_get("", "title")?,
        icon: row.try_get("", "icon")?,
        accent_color: row.try_get("", "accent_color")?,
        check_color: row.try_get("", "check_color")?,
        items,
        cta_label: row.try_get("", "cta_label")?,
        cta_href: row.try_get("", "cta_href")?,
        sort_order: row.try_get("", "sort_order")?,
        is_active: row.try_get("", "is_active")?,
        created_at: row.try_get("", "created_at")?,
        updated_at: row.try_get("", "updated_at")?,
    })
}

pub async fn list_public_programs(db: &DatabaseConnection) -> AppResult<Vec<FeaturedProgramDto>> {
    let rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT id, slug, title, icon, accent_color, check_color, items, cta_label, cta_href, sort_order, is_active, created_at, updated_at
            FROM featured_programs
            WHERE is_active = TRUE
            ORDER BY sort_order ASC, created_at ASC
            "#
            .to_string(),
        ))
        .await?;

    rows.iter().map(row_to_dto).collect()
}

pub async fn list_all_programs(db: &DatabaseConnection) -> AppResult<Vec<FeaturedProgramDto>> {
    let rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT id, slug, title, icon, accent_color, check_color, items, cta_label, cta_href, sort_order, is_active, created_at, updated_at
            FROM featured_programs
            ORDER BY sort_order ASC, created_at ASC
            "#
            .to_string(),
        ))
        .await?;

    rows.iter().map(row_to_dto).collect()
}

pub async fn create_program(
    db: &DatabaseConnection,
    req: UpsertFeaturedProgramRequest,
) -> AppResult<FeaturedProgramDto> {
    let input = validate_and_normalize(req)?;

    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM featured_programs WHERE slug = $1",
            [input.slug.clone().into()],
        ))
        .await?;
    if existing.is_some() {
        return Err(AppError::Conflict(format!(
            "Program dengan slug '{}' sudah ada",
            input.slug
        )));
    }

    let sort_order = match input.sort_order {
        Some(v) => v,
        None => {
            let max_row = db
                .query_one_raw(Statement::from_string(
                    DbBackend::Postgres,
                    "SELECT COALESCE(MAX(sort_order), 0)::int AS max_order FROM featured_programs"
                        .to_string(),
                ))
                .await?;
            max_row
                .and_then(|r| r.try_get::<i32>("", "max_order").ok())
                .unwrap_or(0)
                + 10
        }
    };

    let id = Uuid::now_v7();
    let items_json = serde_json::to_value(&input.items)
        .map_err(|e| AppError::Internal(format!("Gagal serialisasi daftar materi: {e}")))?;

    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO featured_programs (
                id, slug, title, icon, accent_color, check_color, items, cta_label, cta_href, sort_order, is_active, created_at, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
            RETURNING id, slug, title, icon, accent_color, check_color, items, cta_label, cta_href, sort_order, is_active, created_at, updated_at
            "#,
            [
                id.into(),
                input.slug.into(),
                input.title.into(),
                input.icon.into(),
                input.accent_color.into(),
                input.check_color.into(),
                items_json.into(),
                input.cta_label.into(),
                input.cta_href.into(),
                sort_order.into(),
                input.is_active.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal membuat program unggulan".to_string()))?;

    row_to_dto(&row)
}

pub async fn update_program(
    db: &DatabaseConnection,
    id: Uuid,
    req: UpsertFeaturedProgramRequest,
) -> AppResult<FeaturedProgramDto> {
    let input = validate_and_normalize(req)?;

    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT sort_order FROM featured_programs WHERE id = $1",
            [id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Program unggulan tidak ditemukan".to_string()))?;

    let duplicate = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM featured_programs WHERE slug = $1 AND id <> $2",
            [input.slug.clone().into(), id.into()],
        ))
        .await?;
    if duplicate.is_some() {
        return Err(AppError::Conflict(format!(
            "Program dengan slug '{}' sudah dipakai program lain",
            input.slug
        )));
    }

    let current_order: i32 = existing.try_get("", "sort_order")?;
    let sort_order = input.sort_order.unwrap_or(current_order);
    let items_json = serde_json::to_value(&input.items)
        .map_err(|e| AppError::Internal(format!("Gagal serialisasi daftar materi: {e}")))?;

    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            UPDATE featured_programs
            SET slug = $2,
                title = $3,
                icon = $4,
                accent_color = $5,
                check_color = $6,
                items = $7,
                cta_label = $8,
                cta_href = $9,
                sort_order = $10,
                is_active = $11,
                updated_at = NOW()
            WHERE id = $1
            RETURNING id, slug, title, icon, accent_color, check_color, items, cta_label, cta_href, sort_order, is_active, created_at, updated_at
            "#,
            [
                id.into(),
                input.slug.into(),
                input.title.into(),
                input.icon.into(),
                input.accent_color.into(),
                input.check_color.into(),
                items_json.into(),
                input.cta_label.into(),
                input.cta_href.into(),
                sort_order.into(),
                input.is_active.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Program unggulan tidak ditemukan".to_string()))?;

    row_to_dto(&row)
}

pub async fn delete_program(db: &DatabaseConnection, id: Uuid) -> AppResult<()> {
    let result = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM featured_programs WHERE id = $1",
            [id.into()],
        ))
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound(
            "Program unggulan tidak ditemukan".to_string(),
        ));
    }
    Ok(())
}

pub async fn reorder_programs(
    db: &DatabaseConnection,
    req: ReorderFeaturedProgramsRequest,
) -> AppResult<Vec<FeaturedProgramDto>> {
    if req.ordered_ids.is_empty() {
        return list_all_programs(db).await;
    }

    let txn = db.begin().await?;
    for (idx, program_id) in req.ordered_ids.iter().enumerate() {
        let sort_order = ((idx as i32) + 1) * 10;
        txn.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE featured_programs SET sort_order = $2, updated_at = NOW() WHERE id = $1",
            [(*program_id).into(), sort_order.into()],
        ))
        .await?;
    }
    txn.commit().await?;

    list_all_programs(db).await
}
