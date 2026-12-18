use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, put},
};
use loco_rs::{app::AppContext, controller::Routes};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    dto::ApiResponse,
    error::AppResult,
    middlewares::{AuthUser, require_any_role},
    services::rbac_service::{
        self, CreateRoleRequest, MyMenuItemDto, RbacMatrixDto, RbacMenuDto, RbacRoleDto,
        RoleMenuPermissionDto, UpdateRoleMatrixRequest, UpdateRoleRequest, UpsertMenuRequest,
    },
};

#[derive(Debug, Deserialize)]
pub struct MyMenusQuery {
    #[serde(default)]
    pub workspace: Option<String>,
}

#[utoipa::path(
    get,
    path = "/api/v1/rbac/my-menus",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Daftar menu aktif & izin CRUD pengguna (opsional filter workspace)", body = ApiResponse<Vec<MyMenuItemDto>>))
)]
pub async fn my_menus(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<MyMenusQuery>,
) -> AppResult<Json<ApiResponse<Vec<MyMenuItemDto>>>> {
    let items = rbac_service::get_my_menus(&ctx.db, &auth, query.workspace.as_deref()).await?;
    Ok(Json(ApiResponse::ok("Menu pengguna berhasil dimuat", items)))
}

#[utoipa::path(
    get,
    path = "/api/v1/rbac/matrix",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Matrix peran terhadap menu dan izin CRUD", body = ApiResponse<RbacMatrixDto>))
)]
pub async fn get_matrix(
    State(ctx): State<AppContext>,
    auth: AuthUser,
) -> AppResult<Json<ApiResponse<RbacMatrixDto>>> {
    require_any_role(&auth, &["super_admin", "admin"])?;
    let matrix = rbac_service::get_rbac_matrix(&ctx.db).await?;
    Ok(Json(ApiResponse::ok("Matrix RBAC berhasil dimuat", matrix)))
}

#[utoipa::path(
    put,
    path = "/api/v1/rbac/roles/{role_id}/matrix",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    params(("role_id" = Uuid, Path, description = "ID Role")),
    request_body = UpdateRoleMatrixRequest,
    responses((status = 200, description = "Matrix izin CRUD role diperbarui", body = ApiResponse<Vec<RoleMenuPermissionDto>>))
)]
pub async fn update_role_matrix(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(role_id): Path<Uuid>,
    Json(req): Json<UpdateRoleMatrixRequest>,
) -> AppResult<Json<ApiResponse<Vec<RoleMenuPermissionDto>>>> {
    require_any_role(&auth, &["super_admin"])?;
    let perms = rbac_service::update_role_matrix(&ctx.db, role_id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Matrix izin peran berhasil diperbarui",
        perms,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/rbac/roles",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Daftar peran RBAC", body = ApiResponse<Vec<RbacRoleDto>>))
)]
pub async fn list_roles(
    State(ctx): State<AppContext>,
    auth: AuthUser,
) -> AppResult<Json<ApiResponse<Vec<RbacRoleDto>>>> {
    require_any_role(&auth, &["super_admin", "admin"])?;
    let roles = rbac_service::list_roles(&ctx.db).await?;
    Ok(Json(ApiResponse::ok("Daftar peran berhasil dimuat", roles)))
}

#[utoipa::path(
    post,
    path = "/api/v1/rbac/roles",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    request_body = CreateRoleRequest,
    responses((status = 201, description = "Peran baru dibuat", body = ApiResponse<RbacRoleDto>))
)]
pub async fn create_role(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateRoleRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<RbacRoleDto>>)> {
    require_any_role(&auth, &["super_admin"])?;
    let role = rbac_service::create_role(&ctx.db, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Peran baru berhasil dibuat", role)),
    ))
}

#[utoipa::path(
    put,
    path = "/api/v1/rbac/roles/{role_id}",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    params(("role_id" = Uuid, Path, description = "ID Role")),
    request_body = UpdateRoleRequest,
    responses((status = 200, description = "Peran diperbarui", body = ApiResponse<RbacRoleDto>))
)]
pub async fn update_role(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(role_id): Path<Uuid>,
    Json(req): Json<UpdateRoleRequest>,
) -> AppResult<Json<ApiResponse<RbacRoleDto>>> {
    require_any_role(&auth, &["super_admin"])?;
    let role = rbac_service::update_role(&ctx.db, role_id, req).await?;
    Ok(Json(ApiResponse::ok("Peran berhasil diperbarui", role)))
}

#[utoipa::path(
    delete,
    path = "/api/v1/rbac/roles/{role_id}",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    params(("role_id" = Uuid, Path, description = "ID Role")),
    responses((status = 200, description = "Peran dihapus"))
)]
pub async fn delete_role(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(role_id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    require_any_role(&auth, &["super_admin"])?;
    rbac_service::delete_role(&ctx.db, role_id).await?;
    Ok(Json(ApiResponse::ok(
        "Peran berhasil dihapus",
        serde_json::json!({ "deleted": true }),
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/rbac/menus",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Daftar seluruh menu di database", body = ApiResponse<Vec<RbacMenuDto>>))
)]
pub async fn list_menus(
    State(ctx): State<AppContext>,
    auth: AuthUser,
) -> AppResult<Json<ApiResponse<Vec<RbacMenuDto>>>> {
    require_any_role(&auth, &["super_admin", "admin"])?;
    let menus = rbac_service::list_menus(&ctx.db).await?;
    Ok(Json(ApiResponse::ok("Daftar menu berhasil dimuat", menus)))
}

#[utoipa::path(
    post,
    path = "/api/v1/rbac/menus",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    request_body = UpsertMenuRequest,
    responses((status = 201, description = "Menu baru ditambahkan", body = ApiResponse<RbacMenuDto>))
)]
pub async fn create_menu(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<UpsertMenuRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<RbacMenuDto>>)> {
    require_any_role(&auth, &["super_admin"])?;
    let menu = rbac_service::create_menu(&ctx.db, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Menu baru berhasil ditambahkan", menu)),
    ))
}

#[utoipa::path(
    put,
    path = "/api/v1/rbac/menus/{menu_id}",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    params(("menu_id" = Uuid, Path, description = "ID Menu")),
    request_body = UpsertMenuRequest,
    responses((status = 200, description = "Menu diperbarui", body = ApiResponse<RbacMenuDto>))
)]
pub async fn update_menu(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(menu_id): Path<Uuid>,
    Json(req): Json<UpsertMenuRequest>,
) -> AppResult<Json<ApiResponse<RbacMenuDto>>> {
    require_any_role(&auth, &["super_admin"])?;
    let menu = rbac_service::update_menu(&ctx.db, menu_id, req).await?;
    Ok(Json(ApiResponse::ok("Menu berhasil diperbarui", menu)))
}

#[utoipa::path(
    delete,
    path = "/api/v1/rbac/menus/{menu_id}",
    tag = "RBAC",
    security(("bearer_auth" = [])),
    params(("menu_id" = Uuid, Path, description = "ID Menu")),
    responses((status = 200, description = "Menu dihapus"))
)]
pub async fn delete_menu(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(menu_id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    require_any_role(&auth, &["super_admin"])?;
    rbac_service::delete_menu(&ctx.db, menu_id).await?;
    Ok(Json(ApiResponse::ok(
        "Menu berhasil dihapus",
        serde_json::json!({ "deleted": true }),
    )))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1/rbac")
        .add("/my-menus", get(my_menus))
        .add("/matrix", get(get_matrix))
        .add("/roles", get(list_roles).post(create_role))
        .add("/roles/{role_id}", put(update_role).delete(delete_role))
        .add("/roles/{role_id}/matrix", put(update_role_matrix))
        .add("/menus", get(list_menus).post(create_menu))
        .add("/menus/{menu_id}", put(update_menu).delete(delete_menu))
}
