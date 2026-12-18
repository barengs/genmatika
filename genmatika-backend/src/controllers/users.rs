use axum::{
    Json,
    extract::{Path, Query, State},
    routing::{get, put},
};
use loco_rs::{app::AppContext, controller::Routes};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    dto::{ApiResponse, TableQuery},
    error::AppResult,
    middlewares::{AuthUser, SchoolScope, require_any_role},
    services::{
        rbac_service::{self, UpdateUserRolesRequest, UserRolesResultDto},
        user_service::{self, UserListItemDto},
    },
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

#[utoipa::path(
    put,
    path = "/api/v1/users/{user_id}/roles",
    tag = "Users",
    security(("bearer_auth" = [])),
    params(("user_id" = Uuid, Path, description = "ID Pengguna")),
    request_body = UpdateUserRolesRequest,
    responses(
        (status = 200, description = "Peran pengguna berhasil diperbarui", body = ApiResponse<UserRolesResultDto>)
    )
)]
pub async fn update_user_roles(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(user_id): Path<Uuid>,
    Json(req): Json<UpdateUserRolesRequest>,
) -> AppResult<Json<ApiResponse<UserRolesResultDto>>> {
    require_any_role(&auth, &["super_admin"])?;
    let result = rbac_service::update_user_roles(&ctx.db, &auth, user_id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Peran pengguna berhasil diperbarui",
        result,
    )))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/users", get(list_users))
        .add("/users/{user_id}/roles", put(update_user_roles))
}
