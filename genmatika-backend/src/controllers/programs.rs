use axum::{
    Json,
    extract::{Path, State},
    routing::{get, put},
};
use loco_rs::{app::AppContext, controller::Routes};
use uuid::Uuid;

use crate::{
    dto::ApiResponse,
    error::AppResult,
    middlewares::{AuthUser, require_menu_permission},
    services::{
        program_service::{
            self, FeaturedProgramDto, ReorderFeaturedProgramsRequest, UpsertFeaturedProgramRequest,
        },
        rbac_service::CrudAction,
    },
};

#[utoipa::path(
    get,
    path = "/api/v1/programs",
    tag = "Programs",
    responses((status = 200, description = "Daftar program unggulan aktif untuk landing page", body = ApiResponse<Vec<FeaturedProgramDto>>))
)]
pub async fn list_public(
    State(ctx): State<AppContext>,
) -> AppResult<Json<ApiResponse<Vec<FeaturedProgramDto>>>> {
    let items = program_service::list_public_programs(&ctx.db).await?;
    Ok(Json(ApiResponse::ok(
        "Program unggulan berhasil dimuat",
        items,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/admin/programs",
    tag = "Programs",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Seluruh program unggulan untuk panel admin", body = ApiResponse<Vec<FeaturedProgramDto>>))
)]
pub async fn list_admin(
    State(ctx): State<AppContext>,
    auth: AuthUser,
) -> AppResult<Json<ApiResponse<Vec<FeaturedProgramDto>>>> {
    require_menu_permission(&ctx.db, &auth, "programs", CrudAction::Read).await?;
    let items = program_service::list_all_programs(&ctx.db).await?;
    Ok(Json(ApiResponse::ok(
        "Daftar manajemen program unggulan berhasil dimuat",
        items,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/admin/programs",
    tag = "Programs",
    security(("bearer_auth" = [])),
    request_body = UpsertFeaturedProgramRequest,
    responses((status = 200, description = "Program unggulan baru berhasil ditambahkan", body = ApiResponse<FeaturedProgramDto>))
)]
pub async fn create_program(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<UpsertFeaturedProgramRequest>,
) -> AppResult<Json<ApiResponse<FeaturedProgramDto>>> {
    require_menu_permission(&ctx.db, &auth, "programs", CrudAction::Create).await?;
    let created = program_service::create_program(&ctx.db, req).await?;
    Ok(Json(ApiResponse::ok(
        "Program unggulan berhasil ditambahkan",
        created,
    )))
}

#[utoipa::path(
    put,
    path = "/api/v1/admin/programs/reorder",
    tag = "Programs",
    security(("bearer_auth" = [])),
    request_body = ReorderFeaturedProgramsRequest,
    responses((status = 200, description = "Urutan program unggulan berhasil diperbarui", body = ApiResponse<Vec<FeaturedProgramDto>>))
)]
pub async fn reorder_programs(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<ReorderFeaturedProgramsRequest>,
) -> AppResult<Json<ApiResponse<Vec<FeaturedProgramDto>>>> {
    require_menu_permission(&ctx.db, &auth, "programs", CrudAction::Update).await?;
    let items = program_service::reorder_programs(&ctx.db, req).await?;
    Ok(Json(ApiResponse::ok(
        "Urutan program unggulan berhasil diperbarui",
        items,
    )))
}

#[utoipa::path(
    put,
    path = "/api/v1/admin/programs/{id}",
    tag = "Programs",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID program unggulan")),
    request_body = UpsertFeaturedProgramRequest,
    responses((status = 200, description = "Program unggulan berhasil diperbarui", body = ApiResponse<FeaturedProgramDto>))
)]
pub async fn update_program(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpsertFeaturedProgramRequest>,
) -> AppResult<Json<ApiResponse<FeaturedProgramDto>>> {
    require_menu_permission(&ctx.db, &auth, "programs", CrudAction::Update).await?;
    let updated = program_service::update_program(&ctx.db, id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Program unggulan berhasil diperbarui",
        updated,
    )))
}

#[utoipa::path(
    delete,
    path = "/api/v1/admin/programs/{id}",
    tag = "Programs",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID program unggulan")),
    responses((status = 200, description = "Program unggulan berhasil dihapus", body = ApiResponse<serde_json::Value>))
)]
pub async fn delete_program(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    require_menu_permission(&ctx.db, &auth, "programs", CrudAction::Delete).await?;
    program_service::delete_program(&ctx.db, id).await?;
    Ok(Json(ApiResponse::ok(
        "Program unggulan berhasil dihapus",
        serde_json::json!({ "deleted": true, "id": id }),
    )))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/programs", get(list_public))
        .add("/admin/programs", get(list_admin).post(create_program))
        .add("/admin/programs/reorder", put(reorder_programs))
        .add(
            "/admin/programs/{id}",
            put(update_program).delete(delete_program),
        )
}
