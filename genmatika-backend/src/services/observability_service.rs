use std::time::Instant;

use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::{
    error::{AppError, AppResult},
    middlewares::AuthUser,
    services::ai_gateway::provider,
};

static STARTED: std::sync::OnceLock<Instant> = std::sync::OnceLock::new();

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ProviderMetrics {
    pub provider: String,
    pub requests: i64,
    pub tokens: i64,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct SystemMetrics {
    pub uptime_seconds: u64,
    pub ai_provider: String,
    pub ai_requests: i64,
    pub ai_errors: i64,
    pub ai_quota_exceeded: i64,
    pub ai_total_tokens: i64,
    pub ai_estimated_cost_usd: f64,
    pub ai_avg_latency_ms: f64,
    pub by_provider: Vec<ProviderMetrics>,
}

/// Metrik operasional AI untuk dashboard admin / scraper Prometheus/Grafana.
pub async fn system_metrics(db: &DatabaseConnection) -> AppResult<SystemMetrics> {
    let row = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT COUNT(*)::bigint AS requests,
                   COUNT(*) FILTER (WHERE status = 'error')::bigint AS errors,
                   COUNT(*) FILTER (WHERE status = 'quota_exceeded')::bigint AS quota_exceeded,
                   COALESCE(SUM(total_tokens), 0)::bigint AS tokens,
                   COALESCE(SUM(estimated_cost_usd), 0)::double precision AS cost,
                   COALESCE(AVG(latency_ms), 0)::double precision AS avg_latency
            FROM ai_usage_logs
            "#
            .to_string(),
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal mengumpulkan metrik AI".to_string()))?;
    let provider_rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT provider, COUNT(*)::bigint AS requests,
                   COALESCE(SUM(total_tokens), 0)::bigint AS tokens
            FROM ai_usage_logs GROUP BY provider ORDER BY requests DESC
            "#
            .to_string(),
        ))
        .await?;
    let by_provider = provider_rows
        .iter()
        .map(|r| -> AppResult<ProviderMetrics> {
            Ok(ProviderMetrics {
                provider: r.try_get("", "provider")?,
                requests: r.try_get("", "requests")?,
                tokens: r.try_get("", "tokens")?,
            })
        })
        .collect::<AppResult<Vec<_>>>()?;

    Ok(SystemMetrics {
        uptime_seconds: STARTED
            .get_or_init(Instant::now)
            .elapsed()
            .as_secs(),
        ai_provider: provider().name().to_string(),
        ai_requests: row.try_get("", "requests")?,
        ai_errors: row.try_get("", "errors")?,
        ai_quota_exceeded: row.try_get("", "quota_exceeded")?,
        ai_total_tokens: row.try_get("", "tokens")?,
        ai_estimated_cost_usd: row.try_get("", "cost")?,
        ai_avg_latency_ms: row.try_get("", "avg_latency")?,
        by_provider,
    })
}

pub fn require_admin(actor: &AuthUser) -> AppResult<()> {
    if actor.has_role("super_admin") || actor.has_any_role(&["admin"]) {
        Ok(())
    } else {
        Err(AppError::Forbidden("Metrik sistem hanya untuk admin".to_string()))
    }
}
