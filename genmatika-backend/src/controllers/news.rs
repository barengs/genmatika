use axum::{
    Json,
    extract::{DefaultBodyLimit, Multipart, Path, Query, State},
    http::{StatusCode, header},
    response::IntoResponse,
    routing::{delete, get, post, put},
};
use loco_rs::{app::AppContext, controller::Routes};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    dto::{ApiResponse, TableQuery},
    error::{AppError, AppResult},
    middlewares::{AuthUser, OptionalAuthUser},
    services::news_service::{
        self, ArticleCommentDto, ArticleDetailDto, ArticleListItemDto, CmsCommentDto,
        CreateCommentRequest, CreateEventRequest, EventDto, InteractionRequest,
        InteractionResultDto, ModerateCommentRequest, NewsCategoryDto, NewsTagDto,
        UploadedImageDto, UpsertArticleRequest, UpsertCategoryRequest,
    },
};

#[derive(Debug, Deserialize)]
pub struct CommentsCmsQuery {
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct NewsListQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub tag: Option<String>,
}

#[utoipa::path(
    get,
    path = "/api/v1/news/categories",
    tag = "News",
    responses((status = 200, description = "Daftar kategori berita", body = ApiResponse<Vec<NewsCategoryDto>>))
)]
pub async fn list_categories(
    State(ctx): State<AppContext>,
) -> AppResult<Json<ApiResponse<Vec<NewsCategoryDto>>>> {
    let cats = news_service::list_categories(&ctx.db).await?;
    Ok(Json(ApiResponse::ok("Kategori berita berhasil dimuat", cats)))
}

#[utoipa::path(
    get,
    path = "/api/v1/news",
    tag = "News",
    responses((status = 200, description = "Daftar artikel berita (Full-Text Search + paginasi)", body = ApiResponse<Vec<ArticleListItemDto>>))
)]
pub async fn list_news(
    State(ctx): State<AppContext>,
    OptionalAuthUser(viewer): OptionalAuthUser,
    Query(query): Query<NewsListQuery>,
) -> AppResult<Json<ApiResponse<Vec<ArticleListItemDto>>>> {
    let (items, meta) = news_service::list_articles(
        &ctx.db,
        viewer.as_ref(),
        &query.table,
        query.category.as_deref(),
        query.tag.as_deref(),
    )
    .await?;
    Ok(Json(ApiResponse::paginated(
        "Daftar berita berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/news/{slug}",
    tag = "News",
    params(("slug" = String, Path, description = "Slug artikel")),
    responses((status = 200, description = "Detail artikel berita", body = ApiResponse<ArticleDetailDto>))
)]
pub async fn get_news(
    State(ctx): State<AppContext>,
    OptionalAuthUser(viewer): OptionalAuthUser,
    Path(slug): Path<String>,
) -> AppResult<Json<ApiResponse<ArticleDetailDto>>> {
    let article = news_service::get_article_by_slug(&ctx.db, viewer.as_ref(), &slug).await?;
    Ok(Json(ApiResponse::ok("Detail artikel berhasil dimuat", article)))
}

#[utoipa::path(
    post,
    path = "/api/v1/news",
    tag = "News",
    security(("bearer_auth" = [])),
    request_body = UpsertArticleRequest,
    responses((status = 201, description = "Artikel berhasil dibuat", body = ApiResponse<ArticleDetailDto>))
)]
pub async fn create_news(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<UpsertArticleRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<ArticleDetailDto>>)> {
    let article = news_service::create_article(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Artikel berita berhasil dipublikasikan", article)),
    ))
}

#[utoipa::path(
    post,
    path = "/api/v1/news/{id}/interactions",
    tag = "News",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Artikel")),
    request_body = InteractionRequest,
    responses((status = 200, description = "Status like/bookmark diperbarui", body = ApiResponse<InteractionResultDto>))
)]
pub async fn interact_news(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<InteractionRequest>,
) -> AppResult<Json<ApiResponse<InteractionResultDto>>> {
    let result = news_service::toggle_interaction(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Interaksi artikel diperbarui", result)))
}

#[utoipa::path(
    post,
    path = "/api/v1/news/{id}/comments",
    tag = "News",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Artikel")),
    request_body = CreateCommentRequest,
    responses((status = 201, description = "Komentar ditambahkan", body = ApiResponse<ArticleCommentDto>))
)]
pub async fn comment_news(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<CreateCommentRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<ArticleCommentDto>>)> {
    let comment = news_service::add_comment(&ctx.db, &auth, id, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Komentar berhasil dikirim", comment)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/events",
    tag = "News",
    responses((status = 200, description = "Daftar agenda kegiatan GENMATIKA", body = ApiResponse<Vec<EventDto>>))
)]
pub async fn list_events(State(ctx): State<AppContext>) -> AppResult<Json<ApiResponse<Vec<EventDto>>>> {
    let events = news_service::list_events(&ctx.db).await?;
    Ok(Json(ApiResponse::ok("Agenda kegiatan berhasil dimuat", events)))
}

#[utoipa::path(
    post,
    path = "/api/v1/events",
    tag = "News",
    security(("bearer_auth" = [])),
    request_body = CreateEventRequest,
    responses((status = 201, description = "Agenda kegiatan dibuat", body = ApiResponse<EventDto>))
)]
pub async fn create_event(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateEventRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<EventDto>>)> {
    let ev = news_service::create_event(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Agenda kegiatan berhasil ditambahkan", ev)),
    ))
}

#[utoipa::path(
    post,
    path = "/api/v1/news/categories",
    tag = "News",
    security(("bearer_auth" = [])),
    request_body = UpsertCategoryRequest,
    responses((status = 201, description = "Kategori berita dibuat", body = ApiResponse<NewsCategoryDto>))
)]
pub async fn create_category(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<UpsertCategoryRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<NewsCategoryDto>>)> {
    let cat = news_service::create_category(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Kategori berita berhasil ditambahkan", cat)),
    ))
}

#[utoipa::path(
    put,
    path = "/api/v1/news/categories/{id}",
    tag = "News",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Kategori")),
    request_body = UpsertCategoryRequest,
    responses((status = 200, description = "Kategori berita diperbarui", body = ApiResponse<NewsCategoryDto>))
)]
pub async fn update_category(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpsertCategoryRequest>,
) -> AppResult<Json<ApiResponse<NewsCategoryDto>>> {
    let cat = news_service::update_category(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Kategori berita berhasil diperbarui", cat)))
}

#[utoipa::path(
    delete,
    path = "/api/v1/news/categories/{id}",
    tag = "News",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Kategori")),
    responses((status = 200, description = "Kategori berita dihapus"))
)]
pub async fn delete_category(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    news_service::delete_category(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok(
        "Kategori berita berhasil dihapus",
        serde_json::json!({ "deleted": true }),
    )))
}

#[utoipa::path(
    put,
    path = "/api/v1/news/articles/{id}",
    tag = "News",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Artikel")),
    request_body = UpsertArticleRequest,
    responses((status = 200, description = "Artikel berita diperbarui", body = ApiResponse<ArticleDetailDto>))
)]
pub async fn update_news(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpsertArticleRequest>,
) -> AppResult<Json<ApiResponse<ArticleDetailDto>>> {
    let article = news_service::update_article(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Artikel berita berhasil diperbarui", article)))
}

#[utoipa::path(
    delete,
    path = "/api/v1/news/articles/{id}",
    tag = "News",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Artikel")),
    responses((status = 200, description = "Artikel berita dihapus"))
)]
pub async fn delete_news(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    news_service::delete_article(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok(
        "Artikel berita berhasil dihapus",
        serde_json::json!({ "deleted": true }),
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/news/comments",
    tag = "News",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Daftar komentar berita untuk moderasi CMS", body = ApiResponse<Vec<CmsCommentDto>>))
)]
pub async fn list_comments_cms(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<CommentsCmsQuery>,
) -> AppResult<Json<ApiResponse<Vec<CmsCommentDto>>>> {
    let items = news_service::list_comments_cms(&ctx.db, &auth, query.status.as_deref()).await?;
    Ok(Json(ApiResponse::ok("Daftar komentar berhasil dimuat", items)))
}

#[utoipa::path(
    put,
    path = "/api/v1/news/comments/{id}",
    tag = "News",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Komentar")),
    request_body = ModerateCommentRequest,
    responses((status = 200, description = "Status komentar diperbarui", body = ApiResponse<CmsCommentDto>))
)]
pub async fn moderate_comment(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<ModerateCommentRequest>,
) -> AppResult<Json<ApiResponse<CmsCommentDto>>> {
    let item = news_service::moderate_comment(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Status komentar berhasil diperbarui", item)))
}

#[utoipa::path(
    delete,
    path = "/api/v1/news/comments/{id}",
    tag = "News",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Komentar")),
    responses((status = 200, description = "Komentar dihapus"))
)]
pub async fn delete_comment(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    news_service::delete_comment(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok(
        "Komentar berhasil dihapus",
        serde_json::json!({ "deleted": true }),
    )))
}

#[utoipa::path(
    delete,
    path = "/api/v1/events/{id}",
    tag = "News",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Agenda")),
    responses((status = 200, description = "Agenda kegiatan dihapus"))
)]
pub async fn delete_event(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    news_service::delete_event(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok(
        "Agenda kegiatan berhasil dihapus",
        serde_json::json!({ "deleted": true }),
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/news/tags",
    tag = "News",
    responses((status = 200, description = "Daftar tag berita", body = ApiResponse<Vec<NewsTagDto>>))
)]
pub async fn list_tags(
    State(ctx): State<AppContext>,
) -> AppResult<Json<ApiResponse<Vec<NewsTagDto>>>> {
    let tags = news_service::list_tags(&ctx.db).await?;
    Ok(Json(ApiResponse::ok("Daftar tag berhasil dimuat", tags)))
}

#[utoipa::path(
    get,
    path = "/api/v1/news/articles/{id}",
    tag = "News",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Artikel")),
    responses((status = 200, description = "Detail artikel CMS berdasarkan ID", body = ApiResponse<ArticleDetailDto>))
)]
pub async fn get_news_by_id(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<ArticleDetailDto>>> {
    let article = news_service::get_article_by_id(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("Detail artikel berhasil dimuat", article)))
}

#[utoipa::path(
    post,
    path = "/api/v1/news/upload-thumbnail",
    tag = "News",
    security(("bearer_auth" = [])),
    responses((status = 201, description = "Thumbnail diunggah dan dikonversi ke WebP", body = ApiResponse<UploadedImageDto>))
)]
pub async fn upload_thumbnail(
    auth: AuthUser,
    mut multipart: Multipart,
) -> AppResult<(StatusCode, Json<ApiResponse<UploadedImageDto>>)> {
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| AppError::BadRequest("Data unggahan tidak valid".to_string()))?
    {
        let name = field.name().unwrap_or("");
        if name == "file" || name == "thumbnail" || name == "image" {
            let bytes = field
                .bytes()
                .await
                .map_err(|_| AppError::BadRequest("Gagal membaca berkas gambar".to_string()))?;
            let uploaded = news_service::save_thumbnail_as_webp(&auth, bytes.to_vec()).await?;
            return Ok((
                StatusCode::CREATED,
                Json(ApiResponse::ok(
                    "Thumbnail berhasil diunggah dan dikonversi ke WebP",
                    uploaded,
                )),
            ));
        }
    }
    Err(AppError::BadRequest(
        "Pilih berkas gambar terlebih dahulu".to_string(),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/uploads/news/{filename}",
    tag = "News",
    params(("filename" = String, Path, description = "Nama file WebP")),
    responses((status = 200, description = "Gambar WebP thumbnail berita"))
)]
pub async fn serve_news_upload(Path(filename): Path<String>) -> AppResult<impl IntoResponse> {
    let bytes = news_service::read_news_upload(&filename).await?;
    Ok((
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "image/webp"),
            (header::CACHE_CONTROL, "public, max-age=31536000, immutable"),
        ],
        bytes,
    ))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/news/categories", get(list_categories).post(create_category))
        .add(
            "/news/categories/{id}",
            put(update_category).delete(delete_category),
        )
        .add("/news/tags", get(list_tags))
        .add(
            "/news/upload-thumbnail",
            post(upload_thumbnail).layer(DefaultBodyLimit::max(6 * 1024 * 1024)),
        )
        .add("/uploads/news/{filename}", get(serve_news_upload))
        .add("/news/comments", get(list_comments_cms))
        .add(
            "/news/comments/{id}",
            put(moderate_comment).delete(delete_comment),
        )
        .add(
            "/news/articles/{id}",
            get(get_news_by_id).put(update_news).delete(delete_news),
        )
        .add("/news", get(list_news).post(create_news))
        .add("/news/{slug}", get(get_news))
        .add("/news/{id}/interactions", post(interact_news))
        .add("/news/{id}/comments", post(comment_news))
        .add("/events", get(list_events).post(create_event))
        .add("/events/{id}", delete(delete_event))
}
