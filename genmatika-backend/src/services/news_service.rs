use std::{io::Cursor, path::PathBuf};

use chrono::{DateTime, Utc};
use image::{ImageFormat, imageops::FilterType};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, Value};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

use crate::{
    dto::{PaginationMeta, TableQuery},
    error::{AppError, AppResult},
    middlewares::{AuthUser, require_any_role},
};

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct NewsCategoryDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub description: String,
    pub article_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct NewsTagDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub article_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct UploadedImageDto {
    pub url: String,
    pub filename: String,
    pub width: u32,
    pub height: u32,
    pub size_bytes: usize,
    pub format: String,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertCategoryRequest {
    #[validate(length(min = 2, max = 120))]
    pub name: String,
    pub slug: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CmsCommentDto {
    pub id: Uuid,
    pub article_id: Uuid,
    pub article_title: String,
    pub article_slug: String,
    pub user_id: Uuid,
    pub user_name: String,
    pub body: String,
    pub status: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ModerateCommentRequest {
    pub status: String, // "visible" | "hidden" | "flagged"
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ArticleListItemDto {
    pub id: Uuid,
    pub title: String,
    pub slug: String,
    pub excerpt: String,
    pub category_id: Option<Uuid>,
    pub category_name: Option<String>,
    pub category_slug: Option<String>,
    pub author_name: String,
    pub thumbnail_url: Option<String>,
    pub video_embed_url: Option<String>,
    pub status: String,
    pub views_count: i32,
    pub likes_count: i64,
    pub comments_count: i64,
    pub tags: Vec<String>,
    pub published_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ArticleCommentDto {
    pub id: Uuid,
    pub user_id: Uuid,
    pub user_name: String,
    pub parent_id: Option<Uuid>,
    pub body: String,
    pub status: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ArticleDetailDto {
    pub id: Uuid,
    pub title: String,
    pub slug: String,
    pub excerpt: String,
    pub content: String,
    pub category_id: Option<Uuid>,
    pub category_name: Option<String>,
    pub category_slug: Option<String>,
    pub author_name: String,
    pub thumbnail_url: Option<String>,
    pub video_embed_url: Option<String>,
    pub status: String,
    pub views_count: i32,
    pub likes_count: i64,
    pub bookmarks_count: i64,
    pub is_liked: bool,
    pub is_bookmarked: bool,
    pub tags: Vec<String>,
    pub comments: Vec<ArticleCommentDto>,
    pub published_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertArticleRequest {
    #[validate(length(min = 5, max = 260))]
    pub title: String,
    pub slug: Option<String>,
    pub category_id: Option<Uuid>,
    pub excerpt: Option<String>,
    #[validate(length(min = 20))]
    pub content: String,
    pub thumbnail_url: Option<String>,
    pub video_embed_url: Option<String>,
    pub status: Option<String>,
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct InteractionRequest {
    pub interaction_type: String, // "like" | "bookmark"
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct InteractionResultDto {
    pub interaction_type: String,
    pub active: bool,
    pub total_count: i64,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateCommentRequest {
    #[validate(length(min = 2, max = 2000))]
    pub body: String,
    pub parent_id: Option<Uuid>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct EventDto {
    pub id: Uuid,
    pub title: String,
    pub slug: String,
    pub description: String,
    pub banner_url: Option<String>,
    pub event_type: String,
    pub start_at: DateTime<Utc>,
    pub end_at: DateTime<Utc>,
    pub registration_url: Option<String>,
    pub status: String,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateEventRequest {
    #[validate(length(min = 4, max = 220))]
    pub title: String,
    pub description: Option<String>,
    pub event_type: String,
    pub start_at: DateTime<Utc>,
    pub end_at: DateTime<Utc>,
    pub registration_url: Option<String>,
}

pub fn slugify(input: &str) -> String {
    let mut slug = String::new();
    let mut prev_dash = false;
    for ch in input.to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch);
            prev_dash = false;
        } else if !prev_dash && !slug.is_empty() {
            slug.push('-');
            prev_dash = true;
        }
    }
    slug.trim_matches('-').to_string()
}

pub async fn list_categories(db: &DatabaseConnection) -> AppResult<Vec<NewsCategoryDto>> {
    let rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT
                nc.id, nc.name, nc.slug, nc.description,
                (SELECT COUNT(*)::bigint FROM articles a
                 WHERE a.category_id = nc.id AND a.deleted_at IS NULL) AS article_count
            FROM news_categories nc
            ORDER BY nc.name ASC
            "#
            .to_string(),
        ))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(NewsCategoryDto {
            id: row.try_get("", "id")?,
            name: row.try_get("", "name")?,
            slug: row.try_get("", "slug")?,
            description: row.try_get("", "description")?,
            article_count: row.try_get("", "article_count")?,
        });
    }
    Ok(items)
}

pub async fn create_category(
    db: &DatabaseConnection,
    user: &AuthUser,
    req: UpsertCategoryRequest,
) -> AppResult<NewsCategoryDto> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data kategori tidak valid: {e}")))?;

    let name = req.name.trim().to_string();
    let slug = req
        .slug
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(slugify)
        .unwrap_or_else(|| slugify(&name));
    if slug.is_empty() {
        return Err(AppError::Validation("Slug kategori tidak valid".to_string()));
    }

    let dup = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM news_categories WHERE slug = $1",
            [slug.clone().into()],
        ))
        .await?;
    if dup.is_some() {
        return Err(AppError::Conflict("Slug kategori berita sudah digunakan".to_string()));
    }

    let id = Uuid::now_v7();
    let description = req.description.unwrap_or_default().trim().to_string();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO news_categories (id, name, slug, description) VALUES ($1, $2, $3, $4)",
        [
            id.into(),
            name.clone().into(),
            slug.clone().into(),
            description.clone().into(),
        ],
    ))
    .await?;

    Ok(NewsCategoryDto {
        id,
        name,
        slug,
        description,
        article_count: 0,
    })
}

pub async fn update_category(
    db: &DatabaseConnection,
    user: &AuthUser,
    category_id: Uuid,
    req: UpsertCategoryRequest,
) -> AppResult<NewsCategoryDto> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data kategori tidak valid: {e}")))?;

    let name = req.name.trim().to_string();
    let slug = req
        .slug
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(slugify)
        .unwrap_or_else(|| slugify(&name));
    if slug.is_empty() {
        return Err(AppError::Validation("Slug kategori tidak valid".to_string()));
    }

    let dup = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM news_categories WHERE slug = $1 AND id <> $2",
            [slug.clone().into(), category_id.into()],
        ))
        .await?;
    if dup.is_some() {
        return Err(AppError::Conflict("Slug kategori sudah digunakan kategori lain".to_string()));
    }

    let description = req.description.unwrap_or_default().trim().to_string();
    let updated = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            UPDATE news_categories
            SET name = $2, slug = $3, description = $4
            WHERE id = $1
            RETURNING id, name, slug, description,
                (SELECT COUNT(*)::bigint FROM articles a
                 WHERE a.category_id = news_categories.id AND a.deleted_at IS NULL) AS article_count
            "#,
            [
                category_id.into(),
                name.into(),
                slug.into(),
                description.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Kategori berita tidak ditemukan".to_string()))?;

    Ok(NewsCategoryDto {
        id: updated.try_get("", "id")?,
        name: updated.try_get("", "name")?,
        slug: updated.try_get("", "slug")?,
        description: updated.try_get("", "description")?,
        article_count: updated.try_get("", "article_count")?,
    })
}

pub async fn delete_category(
    db: &DatabaseConnection,
    user: &AuthUser,
    category_id: Uuid,
) -> AppResult<()> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM news_categories WHERE id = $1",
            [category_id.into()],
        ))
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Kategori berita tidak ditemukan".to_string()));
    }
    Ok(())
}

pub async fn list_articles(
    db: &DatabaseConnection,
    viewer: Option<&AuthUser>,
    query: &TableQuery,
    category_slug: Option<&str>,
    tag_slug: Option<&str>,
) -> AppResult<(Vec<ArticleListItemDto>, PaginationMeta)> {
    let is_editor = viewer
        .map(|u| u.has_any_role(&["super_admin", "admin", "content_editor"]))
        .unwrap_or(false);

    let mut where_clauses = vec!["a.deleted_at IS NULL".to_string()];
    let mut params: Vec<Value> = Vec::new();

    if !is_editor {
        where_clauses.push("a.status = 'published'".to_string());
    } else if let Some(ref st) = query.status {
        let trimmed = st.trim();
        if !trimmed.is_empty() && trimmed != "all" {
            params.push(trimmed.to_string().into());
            where_clauses.push(format!("a.status = ${}", params.len()));
        }
    }

    if let Some(ref search) = query.search {
        let trimmed = search.trim();
        if !trimmed.is_empty() {
            params.push(trimmed.to_string().into());
            let fts_idx = params.len();
            params.push(format!("%{trimmed}%").into());
            let like_idx = params.len();
            where_clauses.push(format!(
                "(to_tsvector('simple', coalesce(a.title, '') || ' ' || coalesce(a.excerpt, '') || ' ' || coalesce(a.content, '')) @@ plainto_tsquery('simple', ${fts_idx}) OR a.title ILIKE ${like_idx} OR a.excerpt ILIKE ${like_idx})"
            ));
        }
    }

    if let Some(cat) = category_slug {
        let trimmed = cat.trim();
        if !trimmed.is_empty() && trimmed != "all" {
            params.push(trimmed.to_string().into());
            where_clauses.push(format!("nc.slug = ${}", params.len()));
        }
    }

    if let Some(tag) = tag_slug {
        let trimmed = tag.trim();
        if !trimmed.is_empty() && trimmed != "all" {
            params.push(trimmed.to_string().into());
            let idx = params.len();
            where_clauses.push(format!(
                "EXISTS (SELECT 1 FROM article_tags atg INNER JOIN tags t ON t.id = atg.tag_id WHERE atg.article_id = a.id AND t.slug = ${idx})"
            ));
        }
    }

    let where_sql = where_clauses.join(" AND ");
    let count_sql = format!(
        "SELECT COUNT(*)::bigint AS total FROM articles a LEFT JOIN news_categories nc ON nc.id = a.category_id WHERE {where_sql}"
    );
    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            count_sql,
            params.clone(),
        ))
        .await?;
    let total: i64 = count_row.map(|r| r.try_get("", "total").unwrap_or(0)).unwrap_or(0);

    let sort_col = match query.sort_by.as_deref() {
        Some("title") => "a.title",
        Some("views_count") => "a.views_count",
        Some("status") => "a.status",
        _ => "COALESCE(a.published_at, a.created_at)",
    };
    let sort_dir = match query.sort_dir.as_deref() {
        Some("asc") | Some("ASC") => "ASC",
        _ => "DESC",
    };

    params.push((query.normalized_per_page() as i64).into());
    let limit_idx = params.len();
    params.push((query.offset() as i64).into());
    let offset_idx = params.len();

    let data_sql = format!(
        r#"
        SELECT
            a.id, a.title, a.slug, a.excerpt, a.category_id, a.thumbnail_url, a.video_embed_url,
            a.status, a.views_count, a.published_at, a.created_at,
            nc.name AS category_name, nc.slug AS category_slug,
            u.full_name AS author_name,
            (SELECT COUNT(*)::bigint FROM article_interactions ai WHERE ai.article_id = a.id AND ai.interaction_type = 'like') AS likes_count,
            (SELECT COUNT(*)::bigint FROM article_comments ac WHERE ac.article_id = a.id AND ac.status = 'visible') AS comments_count,
            COALESCE(
                (SELECT string_agg(t.name, ',' ORDER BY t.name)
                 FROM article_tags atg INNER JOIN tags t ON t.id = atg.tag_id
                 WHERE atg.article_id = a.id),
                ''
            ) AS tags_csv
        FROM articles a
        LEFT JOIN news_categories nc ON nc.id = a.category_id
        INNER JOIN users u ON u.id = a.author_id
        WHERE {where_sql}
        ORDER BY {sort_col} {sort_dir}
        LIMIT ${limit_idx} OFFSET ${offset_idx}
        "#
    );

    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            data_sql,
            params,
        ))
        .await?;

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let tags_csv: String = row.try_get("", "tags_csv")?;
        let tags = tags_csv
            .split(',')
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned)
            .collect();
        items.push(ArticleListItemDto {
            id: row.try_get("", "id")?,
            title: row.try_get("", "title")?,
            slug: row.try_get("", "slug")?,
            excerpt: row.try_get("", "excerpt")?,
            category_id: row.try_get("", "category_id")?,
            category_name: row.try_get("", "category_name")?,
            category_slug: row.try_get("", "category_slug")?,
            author_name: row.try_get("", "author_name")?,
            thumbnail_url: row.try_get("", "thumbnail_url")?,
            video_embed_url: row.try_get("", "video_embed_url")?,
            status: row.try_get("", "status")?,
            views_count: row.try_get("", "views_count")?,
            likes_count: row.try_get("", "likes_count")?,
            comments_count: row.try_get("", "comments_count")?,
            tags,
            published_at: row.try_get("", "published_at")?,
            created_at: row.try_get("", "created_at")?,
        });
    }

    let meta = PaginationMeta::new(query.normalized_page(), query.normalized_per_page(), total as u64);
    Ok((items, meta))
}

pub async fn get_article_by_slug(
    db: &DatabaseConnection,
    viewer: Option<&AuthUser>,
    slug: &str,
) -> AppResult<ArticleDetailDto> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT
                a.id, a.title, a.slug, a.excerpt, a.content, a.category_id,
                a.thumbnail_url, a.video_embed_url, a.status, a.views_count,
                a.published_at, a.created_at,
                nc.name AS category_name, nc.slug AS category_slug,
                u.full_name AS author_name
            FROM articles a
            LEFT JOIN news_categories nc ON nc.id = a.category_id
            INNER JOIN users u ON u.id = a.author_id
            WHERE a.slug = $1 AND a.deleted_at IS NULL
            "#,
            [slug.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Artikel berita tidak ditemukan".to_string()))?;

    let status: String = row.try_get("", "status")?;
    let is_editor = viewer
        .map(|u| u.has_any_role(&["super_admin", "admin", "content_editor"]))
        .unwrap_or(false);
    if status != "published" && !is_editor {
        return Err(AppError::NotFound("Artikel berita tidak ditemukan".to_string()));
    }

    let article_id: Uuid = row.try_get("", "id")?;
    let _ = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE articles SET views_count = views_count + 1 WHERE id = $1",
            [article_id.into()],
        ))
        .await;

    let tag_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT t.name FROM tags t INNER JOIN article_tags atg ON atg.tag_id = t.id WHERE atg.article_id = $1 ORDER BY t.name",
            [article_id.into()],
        ))
        .await?;
    let mut tags = Vec::with_capacity(tag_rows.len());
    for tr in tag_rows {
        tags.push(tr.try_get::<String>("", "name")?);
    }

    let counts_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT
                COUNT(*) FILTER (WHERE interaction_type = 'like')::bigint AS likes_count,
                COUNT(*) FILTER (WHERE interaction_type = 'bookmark')::bigint AS bookmarks_count
            FROM article_interactions WHERE article_id = $1
            "#,
            [article_id.into()],
        ))
        .await?;
    let (likes_count, bookmarks_count) = match counts_row {
        Some(r) => (
            r.try_get::<i64>("", "likes_count").unwrap_or(0),
            r.try_get::<i64>("", "bookmarks_count").unwrap_or(0),
        ),
        None => (0, 0),
    };

    let (mut is_liked, mut is_bookmarked) = (false, false);
    if let Some(u) = viewer {
        let user_ints = db
            .query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT interaction_type FROM article_interactions WHERE article_id = $1 AND user_id = $2",
                [article_id.into(), u.user_id.into()],
            ))
            .await?;
        for ui in user_ints {
            let t: String = ui.try_get("", "interaction_type")?;
            if t == "like" {
                is_liked = true;
            } else if t == "bookmark" {
                is_bookmarked = true;
            }
        }
    }

    let comment_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT ac.id, ac.user_id, u.full_name AS user_name, ac.parent_id, ac.body, ac.status, ac.created_at
            FROM article_comments ac
            INNER JOIN users u ON u.id = ac.user_id
            WHERE ac.article_id = $1 AND ac.status = 'visible'
            ORDER BY ac.created_at ASC
            "#,
            [article_id.into()],
        ))
        .await?;
    let mut comments = Vec::with_capacity(comment_rows.len());
    for cr in comment_rows {
        comments.push(ArticleCommentDto {
            id: cr.try_get("", "id")?,
            user_id: cr.try_get("", "user_id")?,
            user_name: cr.try_get("", "user_name")?,
            parent_id: cr.try_get("", "parent_id")?,
            body: cr.try_get("", "body")?,
            status: cr.try_get("", "status")?,
            created_at: cr.try_get("", "created_at")?,
        });
    }

    let views_count: i32 = row.try_get("", "views_count")?;

    Ok(ArticleDetailDto {
        id: article_id,
        title: row.try_get("", "title")?,
        slug: row.try_get("", "slug")?,
        excerpt: row.try_get("", "excerpt")?,
        content: row.try_get("", "content")?,
        category_id: row.try_get("", "category_id")?,
        category_name: row.try_get("", "category_name")?,
        category_slug: row.try_get("", "category_slug")?,
        author_name: row.try_get("", "author_name")?,
        thumbnail_url: row.try_get("", "thumbnail_url")?,
        video_embed_url: row.try_get("", "video_embed_url")?,
        status,
        views_count: views_count + 1,
        likes_count,
        bookmarks_count,
        is_liked,
        is_bookmarked,
        tags,
        comments,
        published_at: row.try_get("", "published_at")?,
        created_at: row.try_get("", "created_at")?,
    })
}

pub async fn create_article(
    db: &DatabaseConnection,
    user: &AuthUser,
    req: UpsertArticleRequest,
) -> AppResult<ArticleDetailDto> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data artikel tidak valid: {e}")))?;

    let status = req.status.unwrap_or_else(|| "published".to_string());
    if !["draft", "review", "scheduled", "published"].contains(&status.as_str()) {
        return Err(AppError::Validation("Status artikel tidak valid".to_string()));
    }

    let id = Uuid::now_v7();
    let id_simple = id.simple().to_string();
    let rand_suffix = &id_simple[id_simple.len() - 8..];
    let base_slug = req
        .slug
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(slugify)
        .unwrap_or_else(|| slugify(&req.title));
    let slug = if base_slug.is_empty() {
        format!("artikel-{rand_suffix}")
    } else {
        let exists = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM articles WHERE slug = $1",
                [base_slug.clone().into()],
            ))
            .await?;
        if exists.is_some() {
            format!("{base_slug}-{}", &rand_suffix[..6])
        } else {
            base_slug
        }
    };

    let excerpt = req
        .excerpt
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| strip_html_excerpt(&req.content, 180));

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO articles (id, category_id, author_id, title, slug, excerpt, content, thumbnail_url, video_embed_url, status, published_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $10 = 'published' THEN NOW() ELSE NULL END)
        "#,
        [
            id.into(),
            req.category_id.into(),
            user.user_id.into(),
            req.title.trim().into(),
            slug.clone().into(),
            excerpt.into(),
            req.content.into(),
            req.thumbnail_url.into(),
            req.video_embed_url.into(),
            status.into(),
        ],
    ))
    .await?;

    if let Some(tags) = req.tags {
        for raw_tag in tags {
            let tag_name = raw_tag.trim();
            if tag_name.is_empty() {
                continue;
            }
            let tag_slug = slugify(tag_name);
            let tid = Uuid::now_v7();
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO tags (id, name, slug) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING",
                [tid.into(), tag_name.into(), tag_slug.clone().into()],
            ))
            .await?;
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO article_tags (article_id, tag_id) SELECT $1, id FROM tags WHERE slug = $2 ON CONFLICT DO NOTHING",
                [id.into(), tag_slug.into()],
            ))
            .await?;
        }
    }

    get_article_by_slug(db, Some(user), &slug).await
}

pub async fn toggle_interaction(
    db: &DatabaseConnection,
    user: &AuthUser,
    article_id: Uuid,
    req: InteractionRequest,
) -> AppResult<InteractionResultDto> {
    if !["like", "bookmark"].contains(&req.interaction_type.as_str()) {
        return Err(AppError::Validation("interaction_type harus 'like' atau 'bookmark'".to_string()));
    }

    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM article_interactions WHERE article_id = $1 AND user_id = $2 AND interaction_type = $3",
            [article_id.into(), user.user_id.into(), req.interaction_type.clone().into()],
        ))
        .await?;

    let active = if existing.is_some() {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM article_interactions WHERE article_id = $1 AND user_id = $2 AND interaction_type = $3",
            [article_id.into(), user.user_id.into(), req.interaction_type.clone().into()],
        ))
        .await?;
        false
    } else {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO article_interactions (id, article_id, user_id, interaction_type) VALUES ($1, $2, $3, $4)",
            [Uuid::now_v7().into(), article_id.into(), user.user_id.into(), req.interaction_type.clone().into()],
        ))
        .await?;
        true
    };

    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM article_interactions WHERE article_id = $1 AND interaction_type = $2",
            [article_id.into(), req.interaction_type.clone().into()],
        ))
        .await?;
    let total_count: i64 = count_row.map(|r| r.try_get("", "cnt").unwrap_or(0)).unwrap_or(0);

    Ok(InteractionResultDto {
        interaction_type: req.interaction_type,
        active,
        total_count,
    })
}

pub async fn add_comment(
    db: &DatabaseConnection,
    user: &AuthUser,
    article_id: Uuid,
    req: CreateCommentRequest,
) -> AppResult<ArticleCommentDto> {
    req.validate()
        .map_err(|e| AppError::Validation(format!("Komentar tidak valid: {e}")))?;

    let id = Uuid::now_v7();
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO article_comments (id, article_id, user_id, parent_id, body, status)
            VALUES ($1, $2, $3, $4, $5, 'visible')
            RETURNING id, user_id, parent_id, body, status, created_at
            "#,
            [
                id.into(),
                article_id.into(),
                user.user_id.into(),
                req.parent_id.into(),
                req.body.trim().into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal menyimpan komentar".to_string()))?;

    Ok(ArticleCommentDto {
        id: row.try_get("", "id")?,
        user_id: row.try_get("", "user_id")?,
        user_name: user.full_name.clone(),
        parent_id: row.try_get("", "parent_id")?,
        body: row.try_get("", "body")?,
        status: row.try_get("", "status")?,
        created_at: row.try_get("", "created_at")?,
    })
}

pub async fn list_events(db: &DatabaseConnection) -> AppResult<Vec<EventDto>> {
    let rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT id, title, slug, description, banner_url, event_type, start_at, end_at, registration_url, status
            FROM events
            WHERE status != 'cancelled'
            ORDER BY start_at ASC
            "#.to_string(),
        ))
        .await?;

    let mut events = Vec::with_capacity(rows.len());
    for row in rows {
        events.push(EventDto {
            id: row.try_get("", "id")?,
            title: row.try_get("", "title")?,
            slug: row.try_get("", "slug")?,
            description: row.try_get("", "description")?,
            banner_url: row.try_get("", "banner_url")?,
            event_type: row.try_get("", "event_type")?,
            start_at: row.try_get("", "start_at")?,
            end_at: row.try_get("", "end_at")?,
            registration_url: row.try_get("", "registration_url")?,
            status: row.try_get("", "status")?,
        });
    }
    Ok(events)
}

pub async fn create_event(
    db: &DatabaseConnection,
    user: &AuthUser,
    req: CreateEventRequest,
) -> AppResult<EventDto> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data event tidak valid: {e}")))?;

    if !["webinar", "workshop", "competition", "bootcamp"].contains(&req.event_type.as_str()) {
        return Err(AppError::Validation("Tipe event harus webinar, workshop, competition, atau bootcamp".to_string()));
    }

    let id = Uuid::now_v7();
    let id_simple = id.simple().to_string();
    let slug = format!(
        "{}-{}",
        slugify(&req.title),
        &id_simple[id_simple.len() - 6..]
    );
    let desc = req.description.unwrap_or_default();

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO events (id, title, slug, description, event_type, start_at, end_at, registration_url, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'published')
        "#,
        [
            id.into(),
            req.title.trim().into(),
            slug.clone().into(),
            desc.clone().into(),
            req.event_type.clone().into(),
            req.start_at.into(),
            req.end_at.into(),
            req.registration_url.clone().into(),
        ],
    ))
    .await?;

    Ok(EventDto {
        id,
        title: req.title.trim().to_string(),
        slug,
        description: desc,
        banner_url: None,
        event_type: req.event_type,
        start_at: req.start_at,
        end_at: req.end_at,
        registration_url: req.registration_url,
        status: "published".to_string(),
    })
}

pub async fn update_article(
    db: &DatabaseConnection,
    user: &AuthUser,
    article_id: Uuid,
    req: UpsertArticleRequest,
) -> AppResult<ArticleDetailDto> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data artikel tidak valid: {e}")))?;

    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, slug, status, published_at FROM articles WHERE id = $1 AND deleted_at IS NULL",
            [article_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Artikel berita tidak ditemukan".to_string()))?;

    let current_slug: String = existing.try_get("", "slug")?;
    let current_status: String = existing.try_get("", "status")?;
    let status = req.status.unwrap_or(current_status);
    if !["draft", "review", "scheduled", "published"].contains(&status.as_str()) {
        return Err(AppError::Validation("Status artikel tidak valid".to_string()));
    }

    let next_slug = match req.slug.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => {
            let s = slugify(raw);
            if s.is_empty() {
                current_slug.clone()
            } else {
                s
            }
        }
        None => current_slug.clone(),
    };

    if next_slug != current_slug {
        let dup = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM articles WHERE slug = $1 AND id <> $2",
                [next_slug.clone().into(), article_id.into()],
            ))
            .await?;
        if dup.is_some() {
            return Err(AppError::Conflict(
                "Slug artikel sudah dipakai oleh artikel lain".to_string(),
            ));
        }
    }

    let excerpt = req
        .excerpt
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| strip_html_excerpt(&req.content, 180));

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE articles
        SET category_id = $2,
            title = $3,
            slug = $4,
            excerpt = $5,
            content = $6,
            thumbnail_url = $7,
            video_embed_url = $8,
            status = $9,
            published_at = CASE
                WHEN $9 = 'published' AND published_at IS NULL THEN NOW()
                ELSE published_at
            END,
            updated_at = NOW()
        WHERE id = $1 AND deleted_at IS NULL
        "#,
        [
            article_id.into(),
            req.category_id.into(),
            req.title.trim().into(),
            next_slug.clone().into(),
            excerpt.into(),
            req.content.into(),
            req.thumbnail_url.into(),
            req.video_embed_url.into(),
            status.into(),
        ],
    ))
    .await?;

    if let Some(tags) = req.tags {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM article_tags WHERE article_id = $1",
            [article_id.into()],
        ))
        .await?;

        for raw_tag in tags {
            let tag_name = raw_tag.trim();
            if tag_name.is_empty() {
                continue;
            }
            let tag_slug = slugify(tag_name);
            let tid = Uuid::now_v7();
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO tags (id, name, slug) VALUES ($1, $2, $3) ON CONFLICT (slug) DO NOTHING",
                [tid.into(), tag_name.into(), tag_slug.clone().into()],
            ))
            .await?;
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO article_tags (article_id, tag_id) SELECT $1, id FROM tags WHERE slug = $2 ON CONFLICT DO NOTHING",
                [article_id.into(), tag_slug.into()],
            ))
            .await?;
        }
    }

    get_article_by_slug(db, Some(user), &next_slug).await
}

pub async fn delete_article(
    db: &DatabaseConnection,
    user: &AuthUser,
    article_id: Uuid,
) -> AppResult<()> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE articles SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL",
            [article_id.into()],
        ))
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Artikel berita tidak ditemukan".to_string()));
    }
    Ok(())
}

pub async fn list_comments_cms(
    db: &DatabaseConnection,
    user: &AuthUser,
    status_filter: Option<&str>,
) -> AppResult<Vec<CmsCommentDto>> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    let mut where_sql = "a.deleted_at IS NULL".to_string();
    let mut params: Vec<Value> = Vec::new();
    if let Some(st) = status_filter.map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        params.push(st.to_string().into());
        where_sql.push_str(&format!(" AND ac.status = ${}", params.len()));
    }
    let sql = format!(
        r#"
        SELECT
            ac.id, ac.article_id, a.title AS article_title, a.slug AS article_slug,
            ac.user_id, u.full_name AS user_name, ac.body, ac.status, ac.created_at
        FROM article_comments ac
        INNER JOIN articles a ON a.id = ac.article_id
        INNER JOIN users u ON u.id = ac.user_id
        WHERE {where_sql}
        ORDER BY ac.created_at DESC
        LIMIT 100
        "#
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            sql,
            params,
        ))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(CmsCommentDto {
            id: row.try_get("", "id")?,
            article_id: row.try_get("", "article_id")?,
            article_title: row.try_get("", "article_title")?,
            article_slug: row.try_get("", "article_slug")?,
            user_id: row.try_get("", "user_id")?,
            user_name: row.try_get("", "user_name")?,
            body: row.try_get("", "body")?,
            status: row.try_get("", "status")?,
            created_at: row.try_get("", "created_at")?,
        });
    }
    Ok(items)
}

pub async fn moderate_comment(
    db: &DatabaseConnection,
    user: &AuthUser,
    comment_id: Uuid,
    req: ModerateCommentRequest,
) -> AppResult<CmsCommentDto> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    if !["visible", "hidden", "flagged"].contains(&req.status.as_str()) {
        return Err(AppError::Validation("Status komentar tidak valid".to_string()));
    }
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE article_comments SET status = $2 WHERE id = $1",
            [comment_id.into(), req.status.into()],
        ))
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Komentar tidak ditemukan".to_string()));
    }
    let items = list_comments_cms(db, user, None).await?;
    items
        .into_iter()
        .find(|c| c.id == comment_id)
        .ok_or_else(|| AppError::NotFound("Komentar tidak ditemukan".to_string()))
}

pub async fn delete_comment(
    db: &DatabaseConnection,
    user: &AuthUser,
    comment_id: Uuid,
) -> AppResult<()> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM article_comments WHERE id = $1",
            [comment_id.into()],
        ))
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Komentar tidak ditemukan".to_string()));
    }
    Ok(())
}

pub async fn delete_event(
    db: &DatabaseConnection,
    user: &AuthUser,
    event_id: Uuid,
) -> AppResult<()> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM events WHERE id = $1",
            [event_id.into()],
        ))
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Agenda kegiatan tidak ditemukan".to_string()));
    }
    Ok(())
}

pub async fn list_tags(db: &DatabaseConnection) -> AppResult<Vec<NewsTagDto>> {
    let rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT
                t.id, t.name, t.slug,
                (SELECT COUNT(*)::bigint FROM article_tags atg
                 INNER JOIN articles a ON a.id = atg.article_id
                 WHERE atg.tag_id = t.id AND a.deleted_at IS NULL) AS article_count
            FROM tags t
            ORDER BY article_count DESC, t.name ASC
            LIMIT 100
            "#
            .to_string(),
        ))
        .await?;

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(NewsTagDto {
            id: row.try_get("", "id")?,
            name: row.try_get("", "name")?,
            slug: row.try_get("", "slug")?,
            article_count: row.try_get("", "article_count")?,
        });
    }
    Ok(items)
}

pub async fn get_article_by_id(
    db: &DatabaseConnection,
    user: &AuthUser,
    article_id: Uuid,
) -> AppResult<ArticleDetailDto> {
    require_any_role(user, &["super_admin", "admin", "content_editor"])?;
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT
                a.id, a.title, a.slug, a.excerpt, a.content, a.category_id,
                a.thumbnail_url, a.video_embed_url, a.status, a.views_count,
                a.published_at, a.created_at,
                nc.name AS category_name, nc.slug AS category_slug,
                u.full_name AS author_name
            FROM articles a
            LEFT JOIN news_categories nc ON nc.id = a.category_id
            INNER JOIN users u ON u.id = a.author_id
            WHERE a.id = $1 AND a.deleted_at IS NULL
            "#,
            [article_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Artikel berita tidak ditemukan".to_string()))?;

    let likes_count: i64 = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM article_interactions WHERE article_id = $1 AND interaction_type = 'like'",
            [article_id.into()],
        ))
        .await?
        .map(|r| r.try_get("", "cnt").unwrap_or(0))
        .unwrap_or(0);

    let bookmarks_count: i64 = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM article_interactions WHERE article_id = $1 AND interaction_type = 'bookmark'",
            [article_id.into()],
        ))
        .await?
        .map(|r| r.try_get("", "cnt").unwrap_or(0))
        .unwrap_or(0);

    let tag_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT t.name FROM article_tags atg INNER JOIN tags t ON t.id = atg.tag_id WHERE atg.article_id = $1 ORDER BY t.name ASC",
            [article_id.into()],
        ))
        .await?;
    let tags = tag_rows
        .into_iter()
        .filter_map(|r| r.try_get::<String>("", "name").ok())
        .collect();

    let comment_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT ac.id, ac.user_id, u.full_name AS user_name, ac.parent_id, ac.body, ac.status, ac.created_at
            FROM article_comments ac
            INNER JOIN users u ON u.id = ac.user_id
            WHERE ac.article_id = $1
            ORDER BY ac.created_at DESC
            "#,
            [article_id.into()],
        ))
        .await?;
    let mut comments = Vec::with_capacity(comment_rows.len());
    for cr in comment_rows {
        comments.push(ArticleCommentDto {
            id: cr.try_get("", "id")?,
            user_id: cr.try_get("", "user_id")?,
            user_name: cr.try_get("", "user_name")?,
            parent_id: cr.try_get("", "parent_id")?,
            body: cr.try_get("", "body")?,
            status: cr.try_get("", "status")?,
            created_at: cr.try_get("", "created_at")?,
        });
    }

    Ok(ArticleDetailDto {
        id: article_id,
        title: row.try_get("", "title")?,
        slug: row.try_get("", "slug")?,
        excerpt: row.try_get("", "excerpt")?,
        content: row.try_get("", "content")?,
        category_id: row.try_get("", "category_id")?,
        category_name: row.try_get("", "category_name")?,
        category_slug: row.try_get("", "category_slug")?,
        author_name: row.try_get("", "author_name")?,
        thumbnail_url: row.try_get("", "thumbnail_url")?,
        video_embed_url: row.try_get("", "video_embed_url")?,
        status: row.try_get("", "status")?,
        views_count: row.try_get("", "views_count")?,
        likes_count,
        bookmarks_count,
        is_liked: false,
        is_bookmarked: false,
        tags,
        comments,
        published_at: row.try_get("", "published_at")?,
        created_at: row.try_get("", "created_at")?,
    })
}

fn strip_html_excerpt(html: &str, max_chars: usize) -> String {
    let mut stripped = String::with_capacity(html.len());
    let mut in_tag = false;
    for ch in html.chars() {
        match ch {
            '<' => {
                in_tag = true;
                stripped.push(' ');
            }
            '>' => {
                in_tag = false;
            }
            c if !in_tag => stripped.push(c),
            _ => {}
        }
    }

    let mut decoded = String::with_capacity(stripped.len());
    let mut rest = stripped.as_str();
    while let Some(pos) = rest.find('&') {
        decoded.push_str(&rest[..pos]);
        let after = &rest[pos..];
        if let Some((entity, replacement)) = [
            ("&nbsp;", " "),
            ("&amp;", "&"),
            ("&lt;", "<"),
            ("&gt;", ">"),
            ("&quot;", "\""),
            ("&#39;", "'"),
            ("&apos;", "'"),
        ]
        .into_iter()
        .find(|(e, _)| {
            after
                .get(..e.len())
                .map(|prefix| prefix.eq_ignore_ascii_case(e))
                .unwrap_or(false)
        }) {
            decoded.push_str(replacement);
            rest = &after[entity.len()..];
        } else {
            decoded.push('&');
            rest = &after[1..];
        }
    }
    decoded.push_str(rest);

    let mut out = String::with_capacity(decoded.len().min(max_chars + 16));
    let mut count = 0;
    for word in decoded.split_whitespace() {
        if count > 0 {
            if count >= max_chars {
                break;
            }
            out.push(' ');
            count += 1;
        }
        for ch in word.chars() {
            if count >= max_chars {
                break;
            }
            out.push(ch);
            count += 1;
        }
    }
    out
}

fn news_upload_dir() -> PathBuf {
    let base = std::env::var("GENMATIKA_UPLOAD_DIR").unwrap_or_else(|_| "uploads".to_string());
    PathBuf::from(base).join("news")
}

/// Mengonversi gambar yang diunggah (PNG/JPEG/GIF/WebP) menjadi format WebP dan menyimpannya di disk.
pub async fn save_thumbnail_as_webp(
    user: &AuthUser,
    raw_bytes: Vec<u8>,
) -> AppResult<UploadedImageDto> {
    require_any_role(user, &["super_admin", "admin", "content_editor", "exam_manager", "course_manager"])?;

    const MAX_UPLOAD_BYTES: usize = 5 * 1024 * 1024;
    if raw_bytes.is_empty() {
        return Err(AppError::BadRequest("Berkas gambar tidak boleh kosong".to_string()));
    }
    if raw_bytes.len() > MAX_UPLOAD_BYTES {
        return Err(AppError::BadRequest(
            "Ukuran gambar maksimal 5 MB".to_string(),
        ));
    }

    // Decode & encode ke WebP di blocking thread pool agar async runtime tetap responsif
    let (webp_bytes, width, height) = tokio::task::spawn_blocking(move || -> AppResult<(Vec<u8>, u32, u32)> {
        let mut img = image::load_from_memory(&raw_bytes).map_err(|_| {
            AppError::BadRequest(
                "Format berkas tidak dikenali. Unggah gambar JPG, PNG, GIF, atau WebP.".to_string(),
            )
        })?;

        if img.width() > 1600 {
            let target_h = ((img.height() as f64) * (1600.0 / img.width() as f64)).round().max(1.0) as u32;
            img = img.resize(1600, target_h, FilterType::Lanczos3);
        }

        let (w, h) = (img.width(), img.height());
        let mut buf = Cursor::new(Vec::new());
        img.write_to(&mut buf, ImageFormat::WebP).map_err(|e| {
            AppError::Internal(format!("Gagal mengonversi gambar ke WebP: {e}"))
        })?;
        Ok((buf.into_inner(), w, h))
    })
    .await
    .map_err(|e| AppError::Internal(format!("Gagal memproses gambar: {e}")))??;

    let dir = news_upload_dir();
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| AppError::Internal(format!("Gagal menyiapkan direktori unggahan: {e}")))?;

    let filename = format!("thumb-{}.webp", Uuid::now_v7().simple());
    let full_path = dir.join(&filename);
    let size_bytes = webp_bytes.len();
    tokio::fs::write(&full_path, &webp_bytes)
        .await
        .map_err(|e| AppError::Internal(format!("Gagal menyimpan berkas gambar: {e}")))?;

    Ok(UploadedImageDto {
        url: format!("/api/v1/uploads/news/{filename}"),
        filename,
        width,
        height,
        size_bytes,
        format: "webp".to_string(),
    })
}

pub async fn read_news_upload(filename: &str) -> AppResult<Vec<u8>> {
    let valid = filename.ends_with(".webp")
        && filename.len() <= 128
        && filename
            .strip_suffix(".webp")
            .map(|stem| {
                !stem.is_empty()
                    && stem
                        .chars()
                        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
            })
            .unwrap_or(false);

    if !valid {
        return Err(AppError::NotFound("Gambar tidak ditemukan".to_string()));
    }

    let path = news_upload_dir().join(filename);
    tokio::fs::read(&path)
        .await
        .map_err(|_| AppError::NotFound("Gambar tidak ditemukan".to_string()))
}
