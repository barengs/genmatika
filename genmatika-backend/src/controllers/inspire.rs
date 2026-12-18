use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post, put},
};
use loco_rs::{app::AppContext, controller::Routes};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    dto::{ApiResponse, TableQuery},
    error::AppResult,
    middlewares::{AuthUser, OptionalAuthUser},
    services::inspire_service::{
        self, ChallengeDto, ContentReportDto, CreateChallengeRequest, CreateReflectionRequest,
        CreateReportRequest, DailyQuoteDto, MotivationDto, ReflectionDto, ResolveReportRequest,
        UpdateChallengeRequest, UpsertQuoteRequest, UpsertStoryRequest, UserAchievementsDto,
    },
};

#[derive(Debug, Deserialize)]
pub struct MotivationQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub theme: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ChallengeQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ReflectionQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub challenge_id: Option<Uuid>,
}

#[derive(Debug, Deserialize)]
pub struct ReportQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub status: Option<String>,
}

#[utoipa::path(
    get,
    path = "/api/v1/inspire/quotes/daily",
    tag = "Inspire",
    responses((status = 200, description = "Kutipan motivasi harian untuk kartu berbagi", body = ApiResponse<DailyQuoteDto>))
)]
pub async fn daily_quote(
    State(ctx): State<AppContext>,
) -> AppResult<Json<ApiResponse<DailyQuoteDto>>> {
    let data = inspire_service::daily_quote(&ctx.db).await?;
    Ok(Json(ApiResponse::ok(
        "Kutipan motivasi harian berhasil dimuat",
        data,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/inspire/quotes",
    tag = "Inspire",
    responses((status = 200, description = "Daftar kutipan motivasi terpublikasi", body = ApiResponse<Vec<MotivationDto>>))
)]
pub async fn list_quotes(
    State(ctx): State<AppContext>,
    Query(query): Query<MotivationQuery>,
) -> AppResult<Json<ApiResponse<Vec<MotivationDto>>>> {
    let (items, meta) =
        inspire_service::list_quotes(&ctx.db, &query.table, query.theme.as_deref()).await?;
    Ok(Json(ApiResponse::paginated(
        "Daftar kutipan motivasi berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/inspire/quotes",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    request_body = UpsertQuoteRequest,
    responses((status = 201, description = "Kutipan motivasi dibuat oleh Content Editor", body = ApiResponse<MotivationDto>))
)]
pub async fn create_quote(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<UpsertQuoteRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<MotivationDto>>)> {
    let data = inspire_service::create_quote(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Kutipan motivasi berhasil dibuat", data)),
    ))
}

#[utoipa::path(
    put,
    path = "/api/v1/inspire/quotes/{id}",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Kutipan")),
    request_body = UpsertQuoteRequest,
    responses((status = 200, description = "Kutipan motivasi diperbarui", body = ApiResponse<MotivationDto>))
)]
pub async fn update_quote(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpsertQuoteRequest>,
) -> AppResult<Json<ApiResponse<MotivationDto>>> {
    let data = inspire_service::update_quote(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Kutipan motivasi berhasil diperbarui",
        data,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/inspire/stories",
    tag = "Inspire",
    responses((status = 200, description = "Daftar kisah sukses alumni/pelajar dengan video YouTube", body = ApiResponse<Vec<MotivationDto>>))
)]
pub async fn list_stories(
    State(ctx): State<AppContext>,
    Query(query): Query<MotivationQuery>,
) -> AppResult<Json<ApiResponse<Vec<MotivationDto>>>> {
    let (items, meta) =
        inspire_service::list_stories(&ctx.db, &query.table, query.theme.as_deref()).await?;
    Ok(Json(ApiResponse::paginated(
        "Daftar kisah inspirasi berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/inspire/stories/{id}",
    tag = "Inspire",
    params(("id" = Uuid, Path, description = "ID Kisah Sukses")),
    responses((status = 200, description = "Detail kisah inspirasi", body = ApiResponse<MotivationDto>))
)]
pub async fn get_story(
    State(ctx): State<AppContext>,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<MotivationDto>>> {
    let data = inspire_service::get_story(&ctx.db, id).await?;
    Ok(Json(ApiResponse::ok(
        "Detail kisah inspirasi berhasil dimuat",
        data,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/inspire/stories",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    request_body = UpsertStoryRequest,
    responses((status = 201, description = "Kisah inspirasi dibuat oleh Content Editor", body = ApiResponse<MotivationDto>))
)]
pub async fn create_story(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<UpsertStoryRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<MotivationDto>>)> {
    let data = inspire_service::create_story(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Kisah inspirasi berhasil dibuat", data)),
    ))
}

#[utoipa::path(
    put,
    path = "/api/v1/inspire/stories/{id}",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Kisah Sukses")),
    request_body = UpsertStoryRequest,
    responses((status = 200, description = "Kisah inspirasi diperbarui", body = ApiResponse<MotivationDto>))
)]
pub async fn update_story(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpsertStoryRequest>,
) -> AppResult<Json<ApiResponse<MotivationDto>>> {
    let data = inspire_service::update_story(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Kisah inspirasi berhasil diperbarui",
        data,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/inspire/challenges",
    tag = "Inspire",
    responses((status = 200, description = "Daftar tantangan mingguan beserta status partisipasi pengguna", body = ApiResponse<Vec<ChallengeDto>>))
)]
pub async fn list_challenges(
    State(ctx): State<AppContext>,
    OptionalAuthUser(viewer): OptionalAuthUser,
    Query(query): Query<ChallengeQuery>,
) -> AppResult<Json<ApiResponse<Vec<ChallengeDto>>>> {
    let (items, meta) = inspire_service::list_challenges(
        &ctx.db,
        viewer.as_ref(),
        &query.table,
        query.status.as_deref(),
    )
    .await?;
    Ok(Json(ApiResponse::paginated(
        "Daftar tantangan berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/inspire/challenges",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    request_body = CreateChallengeRequest,
    responses((status = 201, description = "Tantangan dibuat oleh Content Editor", body = ApiResponse<ChallengeDto>))
)]
pub async fn create_challenge(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateChallengeRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<ChallengeDto>>)> {
    let data = inspire_service::create_challenge(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Tantangan berhasil dibuat", data)),
    ))
}

#[utoipa::path(
    put,
    path = "/api/v1/inspire/challenges/{id}",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Tantangan")),
    request_body = UpdateChallengeRequest,
    responses((status = 200, description = "Tantangan diperbarui", body = ApiResponse<ChallengeDto>))
)]
pub async fn update_challenge(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateChallengeRequest>,
) -> AppResult<Json<ApiResponse<ChallengeDto>>> {
    let data = inspire_service::update_challenge(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Tantangan berhasil diperbarui", data)))
}

#[utoipa::path(
    post,
    path = "/api/v1/inspire/reflections",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    request_body = CreateReflectionRequest,
    responses((status = 201, description = "Refleksi jurnal/tantangan disimpan dan poin diberikan", body = ApiResponse<ReflectionDto>))
)]
pub async fn create_reflection(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateReflectionRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<ReflectionDto>>)> {
    let data = inspire_service::create_reflection(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Refleksi berhasil disimpan", data)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/inspire/reflections",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Riwayat refleksi pribadi pengguna", body = ApiResponse<Vec<ReflectionDto>>))
)]
pub async fn list_reflections(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<ReflectionQuery>,
) -> AppResult<Json<ApiResponse<Vec<ReflectionDto>>>> {
    let (items, meta) = inspire_service::list_reflections(
        &ctx.db,
        &auth,
        &query.table,
        query.challenge_id,
    )
    .await?;
    Ok(Json(ApiResponse::paginated(
        "Riwayat refleksi berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/users/me/achievements",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Poin, level, streak, lencana, dan riwayat poin pengguna", body = ApiResponse<UserAchievementsDto>))
)]
pub async fn my_achievements(
    State(ctx): State<AppContext>,
    auth: AuthUser,
) -> AppResult<Json<ApiResponse<UserAchievementsDto>>> {
    let data = inspire_service::get_my_achievements(&ctx.db, &auth).await?;
    Ok(Json(ApiResponse::ok(
        "Pencapaian dan poin berhasil dimuat",
        data,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/inspire/reports",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    request_body = CreateReportRequest,
    responses((status = 201, description = "Laporan konten dikirim ke antrean moderasi", body = ApiResponse<ContentReportDto>))
)]
pub async fn create_report(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateReportRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<ContentReportDto>>)> {
    let data = inspire_service::create_report(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Laporan konten berhasil dikirim", data)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/inspire/reports",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Antrean moderasi konten untuk Content Editor/Admin", body = ApiResponse<Vec<ContentReportDto>>))
)]
pub async fn list_reports(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<ReportQuery>,
) -> AppResult<Json<ApiResponse<Vec<ContentReportDto>>>> {
    let (items, meta) = inspire_service::list_reports(
        &ctx.db,
        &auth,
        &query.table,
        query.status.as_deref(),
    )
    .await?;
    Ok(Json(ApiResponse::paginated(
        "Antrean laporan konten berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    put,
    path = "/api/v1/inspire/reports/{id}/resolve",
    tag = "Inspire",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Laporan")),
    request_body = ResolveReportRequest,
    responses((status = 200, description = "Laporan konten diselesaikan/ditolak moderator", body = ApiResponse<ContentReportDto>))
)]
pub async fn resolve_report(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<ResolveReportRequest>,
) -> AppResult<Json<ApiResponse<ContentReportDto>>> {
    let data = inspire_service::resolve_report(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Laporan konten berhasil diperbarui",
        data,
    )))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/inspire/quotes/daily", get(daily_quote))
        .add("/inspire/quotes", get(list_quotes))
        .add("/inspire/quotes", post(create_quote))
        .add("/inspire/quotes/{id}", put(update_quote))
        .add("/inspire/stories", get(list_stories))
        .add("/inspire/stories", post(create_story))
        .add("/inspire/stories/{id}", get(get_story))
        .add("/inspire/stories/{id}", put(update_story))
        .add("/inspire/challenges", get(list_challenges))
        .add("/inspire/challenges", post(create_challenge))
        .add("/inspire/challenges/{id}", put(update_challenge))
        .add("/inspire/reflections", get(list_reflections))
        .add("/inspire/reflections", post(create_reflection))
        .add("/users/me/achievements", get(my_achievements))
        .add("/inspire/reports", get(list_reports))
        .add("/inspire/reports", post(create_report))
        .add("/inspire/reports/{id}/resolve", put(resolve_report))
}
