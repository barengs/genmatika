use axum::{
    Json,
    extract::{Query, State},
    routing::get,
};
use loco_rs::{app::AppContext, controller::Routes};
use serde::Deserialize;

use crate::{
    dto::{ApiResponse, TableQuery},
    error::AppResult,
    middlewares::{AuthUser, SchoolScope, require_any_role},
    services::user_service::{self, UserListItemDto},
};

#[derive(Debug, Deserialize)]
pub struct UsersTableQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub role: Option<String>,
}

#[utoipa::path(
    get,
    path = "/api/v1/users",
    tag = "Users",
    security(("bearer_auth" = [])),
    responses(
        (status = 200, description = "Daftar pengguna (server-side paginated)", body = ApiResponse<Vec<UserListItemDto>>)
    )
)]
pub async fn list_users(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    scope: SchoolScope,
    Query(query): Query<UsersTableQuery>,
) -> AppResult<Json<ApiResponse<Vec<UserListItemDto>>>> {
    require_any_role(&auth, &["super_admin", "admin", "school_admin", "mentor"])?;
    let (items, meta) =
        user_service::list_users(&ctx.db, &scope, &query.table, query.role.as_deref()).await?;
    Ok(Json(ApiResponse::paginated(
        "Daftar pengguna berhasil dimuat",
        items,
        meta,
    )))
}

pub fn routes() -> Routes {
    Routes::new().prefix("/api/v1").add("/users", get(list_users))
}
