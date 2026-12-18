use std::convert::Infallible;

use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
    response::sse::{Event, Sse},
    routing::{get, post, put},
};
use futures_util::{Stream, stream};
use loco_rs::{app::AppContext, controller::Routes};
use serde::Deserialize;
use utoipa::ToSchema;
use serde_json::json;
use uuid::Uuid;

use crate::{
    dto::{ApiResponse, PaginationMeta},
    error::AppResult,
    middlewares::{AuthUser, require_any_role},
    services::{
        ai_assistant_service::{
            CareerInterpretDto, CareerInterpretRequest, ContentAssistDto, ContentAssistRequest,
            assist_content, interpret_career,
        },
        ai_essay_service::{
            CreateEssayDraftRequest, EssayDraftDto, ReviewDraftRequest, create_draft, list_drafts,
            review_draft,
        },
        ai_gateway::{QuotaManager, UsageLogDto, list_usage, provider},
        ai_service::{ChatRequest, ChatResponse, chat, chat_stream, reindex_course, require_ai_access},
    },
};

#[derive(Debug, Deserialize)]
pub struct UsageQuery {
    #[serde(default)]
    pub user_id: Option<Uuid>,
    #[serde(default)]
    pub limit: Option<u64>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ReindexRequest {
    pub course_id: Uuid,
}

#[derive(Debug, Deserialize)]
pub struct DraftQuery {
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub limit: Option<u64>,
}

#[utoipa::path(
    post,
    path = "/api/v1/ai/chat",
    tag = "AI",
    security(("bearer_auth" = [])),
    request_body = ChatRequest,
    responses((status = 200, description = "GEN-Bot menjawab dari konteks RAG yang sudah disaring PII", body = ApiResponse<ChatResponse>))
)]
pub async fn post_chat(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<ChatRequest>,
) -> AppResult<Json<ApiResponse<ChatResponse>>> {
    require_ai_access(&auth)?;
    let data = chat(&ctx.db, &auth, req).await?;
    Ok(Json(ApiResponse::ok("Jawaban GEN-Bot berhasil dibuat", data)))
}

#[utoipa::path(
    post,
    path = "/api/v1/ai/chat/stream",
    tag = "AI",
    security(("bearer_auth" = [])),
    request_body = ChatRequest,
    responses((status = 200, description = "Aliran SSE GEN-Bot (event: token, sources, done)"))
)]
pub async fn stream_chat(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<ChatRequest>,
) -> AppResult<Sse<impl Stream<Item = Result<Event, Infallible>>>> {
    require_ai_access(&auth)?;
    let data = chat_stream(&ctx.db, &auth, req).await?;
    let mut events: Vec<Result<Event, Infallible>> = Vec::new();
    for chunk in &data.stream_chunks {
        events.push(Ok(Event::default().event("token").data(chunk.clone())));
    }
    events.push(Ok(
        Event::default()
            .event("sources")
            .data(serde_json::to_string(&data.sources).unwrap_or_else(|_| "[]".to_string())),
    ));
    events.push(Ok(Event::default().event("done").data(
        json!({
            "provider": data.provider,
            "pii_redactions": data.pii_redactions,
            "injection_blocked": data.injection_blocked,
            "quota": data.quota,
            "disclaimer": data.disclaimer,
        })
        .to_string(),
    )));
    Ok(Sse::new(stream::iter(events)))
}

#[utoipa::path(
    get,
    path = "/api/v1/ai/usage",
    tag = "AI",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Audit pemakaian AI (pribadi, atau semua untuk admin)", body = ApiResponse<Vec<UsageLogDto>>))
)]
pub async fn get_usage(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<UsageQuery>,
) -> AppResult<Json<ApiResponse<Vec<UsageLogDto>>>> {
    let admin = auth.has_role("super_admin") || auth.has_any_role(&["admin"]);
    let target = if admin { query.user_id } else { Some(auth.user_id) };
    let limit = query.limit.unwrap_or(50).clamp(1, 200);
    let (items, total) = list_usage(&ctx.db, target, limit).await?;
    Ok(Json(ApiResponse::paginated(
        "Riwayat pemakaian AI berhasil dimuat",
        items,
        PaginationMeta::new(1, limit, total as u64),
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/ai/quota",
    tag = "AI",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Konfigurasi kuota & penyedia AI aktif"))
)]
pub async fn get_quota(State(_ctx): State<AppContext>, auth: AuthUser) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    require_ai_access(&auth)?;
    let manager = QuotaManager::new();
    Ok(Json(ApiResponse::ok(
        "Konfigurasi kuota AI berhasil dimuat",
        json!({
            "daily_limit_per_user": manager.daily_limit(),
            "monthly_budget_usd": manager.monthly_budget_micro() as f64 / 1_000_000.0,
            "provider": provider().name(),
        }),
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/ai/knowledge/reindex",
    tag = "AI",
    security(("bearer_auth" = [])),
    request_body = ReindexRequest,
    responses((status = 200, description = "Jumlah chunk materi yang diindeks ke knowledge base RAG"))
)]
pub async fn reindex(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<ReindexRequest>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    require_any_role(&auth, &["admin", "course_manager"])?;
    let count = reindex_course(&ctx.db, req.course_id).await?;
    Ok(Json(ApiResponse::ok(
        "Knowledge base kursus berhasil diperbarui",
        json!({ "chunks_indexed": count, "course_id": req.course_id }),
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/ai/essays/draft",
    tag = "AI",
    security(("bearer_auth" = [])),
    request_body = CreateEssayDraftRequest,
    responses((status = 201, description = "Draf evaluasi esai dibuat async oleh Loco Worker", body = ApiResponse<EssayDraftDto>))
)]
pub async fn create_essay_draft(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateEssayDraftRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<EssayDraftDto>>)> {
    let data = create_draft(&ctx.db, &ctx, &auth, req).await?;
    Ok((StatusCode::CREATED, Json(ApiResponse::ok("Draf penilaian AI dibuat", data))))
}

#[utoipa::path(
    get,
    path = "/api/v1/ai/essay-drafts",
    tag = "AI",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Daftar draf evaluasi esai untuk peninjauan mentor", body = ApiResponse<Vec<EssayDraftDto>>))
)]
pub async fn list_essay_drafts(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<DraftQuery>,
) -> AppResult<Json<ApiResponse<Vec<EssayDraftDto>>>> {
    require_any_role(&auth, &["mentor", "course_manager", "admin"])?;
    let limit = query.limit.unwrap_or(30).clamp(1, 100);
    let items = list_drafts(&ctx.db, query.status.as_deref(), limit).await?;
    Ok(Json(ApiResponse::ok("Daftar draf penilaian berhasil dimuat", items)))
}

#[utoipa::path(
    put,
    path = "/api/v1/ai/essay-drafts/{id}/review",
    tag = "AI",
    security(("bearer_auth" = [])),
    request_body = ReviewDraftRequest,
    responses((status = 200, description = "Mentor menyetujui/menolak draf dan menetapkan nilai final", body = ApiResponse<EssayDraftDto>))
)]
pub async fn review_essay_draft(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<ReviewDraftRequest>,
) -> AppResult<Json<ApiResponse<EssayDraftDto>>> {
    let data = review_draft(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Peninjauan draf berhasil disimpan", data)))
}

#[utoipa::path(
    post,
    path = "/api/v1/ai/career/interpret",
    tag = "AI",
    security(("bearer_auth" = [])),
    request_body = CareerInterpretRequest,
    responses((status = 200, description = "Narasi AI atas hasil asesmen karier privat", body = ApiResponse<CareerInterpretDto>))
)]
pub async fn interpret_career_result(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CareerInterpretRequest>,
) -> AppResult<Json<ApiResponse<CareerInterpretDto>>> {
    let data = interpret_career(&ctx.db, &auth, req).await?;
    Ok(Json(ApiResponse::ok("Interpretasi AI berhasil dibuat", data)))
}

#[utoipa::path(
    post,
    path = "/api/v1/ai/content/assist",
    tag = "AI",
    security(("bearer_auth" = [])),
    request_body = ContentAssistRequest,
    responses((status = 200, description = "Draf ringkasan/ide konten untuk editor", body = ApiResponse<ContentAssistDto>))
)]
pub async fn assist_editor_content(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<ContentAssistRequest>,
) -> AppResult<Json<ApiResponse<ContentAssistDto>>> {
    let data = assist_content(&ctx.db, &auth, req).await?;
    Ok(Json(ApiResponse::ok("Draf konten berhasil dibuat", data)))
}

pub async fn ai_health(State(_ctx): State<AppContext>) -> Json<ApiResponse<serde_json::Value>> {
    Json(ApiResponse::ok(
        "AI gateway aktif",
        json!({ "provider": provider().name() }),
    ))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/ai/chat", post(post_chat))
        .add("/ai/chat/stream", post(stream_chat))
        .add("/ai/usage", get(get_usage))
        .add("/ai/quota", get(get_quota))
        .add("/ai/knowledge/reindex", post(reindex))
        .add("/ai/career/interpret", post(interpret_career_result))
        .add("/ai/content/assist", post(assist_editor_content))
        .add("/ai/essays/draft", post(create_essay_draft))
        .add("/ai/essay-drafts", get(list_essay_drafts))
        .add("/ai/essay-drafts/{id}/review", put(review_essay_draft))
        .add("/ai/health", get(ai_health))
}
