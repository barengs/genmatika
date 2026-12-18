use std::convert::Infallible;

use axum::{
    Json,
    extract::{Query, State},
    response::sse::{Event, Sse},
    routing::{get, post},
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
        .add("/ai/health", get(ai_health))
}
