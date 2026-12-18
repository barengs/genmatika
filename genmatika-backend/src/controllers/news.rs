use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post},
};
use loco_rs::{app::AppContext, controller::Routes};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    dto::{ApiResponse, TableQuery},
    error::AppResult,
    middlewares::{AuthUser, OptionalAuthUser},
    services::news_service::{
        self, ArticleCommentDto, ArticleDetailDto, ArticleListItemDto, CreateCommentRequest,
        CreateEventRequest, EventDto, InteractionRequest, InteractionResultDto, NewsCategoryDto,
        UpsertArticleRequest,
    },
};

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

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/news/categories", get(list_categories))
        .add("/news", get(list_news).post(create_news))
        .add("/news/{slug}", get(get_news))
        .add("/news/{id}/interactions", post(interact_news))
        .add("/news/{id}/comments", post(comment_news))
        .add("/events", get(list_events).post(create_event))
}
