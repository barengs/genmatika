use axum::{Json, extract::State, routing::get};
use chrono::Utc;
use loco_rs::{app::AppContext, controller::Routes};
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use serde::Serialize;
use utoipa::ToSchema;

use crate::{dto::ApiResponse, error::AppResult};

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

pub fn routes() -> Routes {
    Routes::new().prefix("/api/v1").add("/health", get(check))
}
