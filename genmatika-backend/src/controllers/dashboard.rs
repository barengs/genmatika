use axum::{
    Json,
    extract::{Query, State},
    routing::get,
};
use loco_rs::{app::AppContext, controller::Routes};

use crate::{
    dto::{ApiResponse, TableQuery},
    error::AppResult,
    middlewares::AuthUser,
    services::dashboard_service::{self, DashboardSummaryDto, RecentActivityDto},
};

#[utoipa::path(
    get,
    path = "/api/v1/dashboard/summary",
    tag = "Dashboard",
    security(("bearer_auth" = [])),
    responses(
        (status = 200, description = "Ringkasan KPI, grafik, dan analitik dashboard", body = ApiResponse<DashboardSummaryDto>)
    )
)]
pub async fn summary(
    State(ctx): State<AppContext>,
    _auth: AuthUser,
) -> AppResult<Json<ApiResponse<DashboardSummaryDto>>> {
    let data = dashboard_service::get_dashboard_summary(&ctx.db).await?;
    Ok(Json(ApiResponse::ok("Ringkasan dashboard berhasil dimuat", data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/dashboard/recent-activities",
    tag = "Dashboard",
    security(("bearer_auth" = [])),
    responses(
        (status = 200, description = "Aktivitas terbaru untuk TanStack Table", body = ApiResponse<Vec<RecentActivityDto>>)
    )
)]
pub async fn recent_activities(
    State(ctx): State<AppContext>,
    _auth: AuthUser,
    Query(query): Query<TableQuery>,
) -> AppResult<Json<ApiResponse<Vec<RecentActivityDto>>>> {
    let (items, meta) = dashboard_service::get_recent_activities(&ctx.db, &query).await?;
    Ok(Json(ApiResponse::paginated(
        "Aktivitas terbaru berhasil dimuat",
        items,
        meta,
    )))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1/dashboard")
        .add("/summary", get(summary))
        .add("/recent-activities", get(recent_activities))
}
