use axum::{
    Json,
    extract::State,
    http::{StatusCode, header},
    response::IntoResponse,
    routing::get,
};
use chrono::Utc;
use loco_rs::{app::AppContext, controller::Routes};
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use serde::Serialize;
use utoipa::ToSchema;

use crate::{
    dto::ApiResponse,
    error::{AppError, AppResult},
    middlewares::AuthUser,
    services::observability_service::{SystemMetrics, require_admin, system_metrics},
};

#[derive(Debug, Serialize, ToSchema)]
pub struct HealthStatus {
    pub service: String,
    pub version: String,
    pub database: String,
    pub timestamp: String,
}

#[utoipa::path(
    get,
    path = "/api/v1/health",
    tag = "System",
    responses(
        (status = 200, description = "Service healthy", body = ApiResponse<HealthStatus>)
    )
)]
pub async fn check(State(ctx): State<AppContext>) -> AppResult<Json<ApiResponse<HealthStatus>>> {
    let db_ok = ctx
        .db
        .query_one_raw(Statement::from_string(DbBackend::Postgres, "SELECT 1".to_string()))
        .await
        .is_ok();

    Ok(Json(ApiResponse::ok(
        "GENMATIKA API beroperasi normal",
        HealthStatus {
            service: "genmatika-backend".to_string(),
            version: env!("CARGO_PKG_VERSION").to_string(),
            database: if db_ok { "connected".to_string() } else { "error".to_string() },
            timestamp: Utc::now().to_rfc3339(),
        },
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/health/ready",
    tag = "System",
    responses((status = 200, description = "Layanan siap menerima permintaan", body = ApiResponse<HealthStatus>))
)]
pub async fn ready(State(ctx): State<AppContext>) -> AppResult<Json<ApiResponse<HealthStatus>>> {
    check(State(ctx)).await
}

#[utoipa::path(
    get,
    path = "/api/v1/metrics",
    tag = "System",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Metrik operasional AI (admin)", body = ApiResponse<SystemMetrics>))
)]
pub async fn metrics(
    State(ctx): State<AppContext>,
    auth: AuthUser,
) -> AppResult<Json<ApiResponse<SystemMetrics>>> {
    require_admin(&auth)?;
    let data = system_metrics(&ctx.db).await?;
    Ok(Json(ApiResponse::ok("Metrik sistem berhasil dimuat", data)))
}

fn verify_metrics_token(expected: Option<&str>, headers: &axum::http::HeaderMap) -> AppResult<()> {
    let Some(expected) = expected.filter(|s| !s.is_empty()) else {
        return Ok(());
    };
    let provided = headers
        .get("x-metrics-token")
        .and_then(|v| v.to_str().ok())
        .or_else(|| {
            headers
                .get(header::AUTHORIZATION)
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.strip_prefix("Bearer "))
        })
        .unwrap_or("");
    if provided != expected {
        return Err(AppError::Unauthorized(
            "Metrics token tidak valid".to_string(),
        ));
    }
    Ok(())
}

/// Endpoint scrape Prometheus. Dilindungi METRICS_TOKEN bila dikonfigurasi.
#[utoipa::path(
    get,
    path = "/api/v1/metrics/prometheus",
    tag = "System",
    responses((status = 200, description = "Metrik dalam format Prometheus text"))
)]
pub async fn prometheus_metrics(
    State(ctx): State<AppContext>,
    headers: axum::http::HeaderMap,
) -> AppResult<impl IntoResponse> {
    let expected = std::env::var("METRICS_TOKEN").ok();
    verify_metrics_token(expected.as_deref(), &headers)?;

    let m = system_metrics(&ctx.db).await?;
    let body = format!(
        "# HELP genmatika_up Service availability.\n\
         # TYPE genmatika_up gauge\n\
         genmatika_up 1\n\
         # HELP genmatika_uptime_seconds Uptime proses backend.\n\
         # TYPE genmatika_uptime_seconds gauge\n\
         genmatika_uptime_seconds {}\n\
         # HELP genmatika_ai_requests Total permintaan AI.\n\
         # TYPE genmatika_ai_requests counter\n\
         genmatika_ai_requests {}\n\
         # HELP genmatika_ai_errors Total kegagalan AI.\n\
         # TYPE genmatika_ai_errors counter\n\
         genmatika_ai_errors {}\n\
         # HELP genmatika_ai_quota_exceeded Total kuota terlampaui.\n\
         # TYPE genmatika_ai_quota_exceeded counter\n\
         genmatika_ai_quota_exceeded {}\n\
         # HELP genmatika_ai_tokens Total token AI.\n\
         # TYPE genmatika_ai_tokens counter\n\
         genmatika_ai_tokens {}\n\
         # HELP genmatika_ai_cost_usd Estimasi biaya AI (USD).\n\
         # TYPE genmatika_ai_cost_usd gauge\n\
         genmatika_ai_cost_usd {}\n\
         # HELP genmatika_ai_latency_ms Rata-rata latensi AI (ms).\n\
         # TYPE genmatika_ai_latency_ms gauge\n\
         genmatika_ai_latency_ms {}\n",
        m.uptime_seconds,
        m.ai_requests,
        m.ai_errors,
        m.ai_quota_exceeded,
        m.ai_total_tokens,
        m.ai_estimated_cost_usd,
        m.ai_avg_latency_ms,
    );
    Ok((
        StatusCode::OK,
        [(
            header::CONTENT_TYPE,
            "text/plain; version=0.0.4; charset=utf-8",
        )],
        body,
    ))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/health", get(check))
        .add("/health/ready", get(ready))
        .add("/metrics", get(metrics))
        .add("/metrics/prometheus", get(prometheus_metrics))
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::{HeaderMap, HeaderValue};

    #[test]
    fn metrics_token_allows_when_unconfigured() {
        let headers = HeaderMap::new();
        assert!(verify_metrics_token(None, &headers).is_ok());
        assert!(verify_metrics_token(Some(""), &headers).is_ok());
    }

    #[test]
    fn metrics_token_enforces_header_or_bearer() {
        let empty = HeaderMap::new();
        assert!(verify_metrics_token(Some("secret-123"), &empty).is_err());

        let mut wrong = HeaderMap::new();
        wrong.insert("x-metrics-token", HeaderValue::from_static("wrong"));
        assert!(verify_metrics_token(Some("secret-123"), &wrong).is_err());

        let mut custom = HeaderMap::new();
        custom.insert("x-metrics-token", HeaderValue::from_static("secret-123"));
        assert!(verify_metrics_token(Some("secret-123"), &custom).is_ok());

        let mut bearer = HeaderMap::new();
        bearer.insert(
            header::AUTHORIZATION,
            HeaderValue::from_static("Bearer secret-123"),
        );
        assert!(verify_metrics_token(Some("secret-123"), &bearer).is_ok());
    }
}
