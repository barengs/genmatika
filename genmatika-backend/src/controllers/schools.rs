use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post},
};
use loco_rs::{app::AppContext, controller::Routes};
use uuid::Uuid;

use crate::{
    dto::{ApiResponse, TableQuery},
    error::AppResult,
    middlewares::{AuthUser, SchoolScope},
    services::organization_service::{
        self, ClassDto, CreateClassRequest, CreateSchoolRequest, CsvImportReportDto,
        ImportSchoolUsersRequest, JoinClassRequest, SchoolDto, SchoolStudentDto,
    },
};

#[utoipa::path(
    get,
    path = "/api/v1/schools",
    tag = "Organization",
    security(("bearer_auth" = [])),
    responses(
        (status = 200, description = "Daftar sekolah mitra (terisolasi SchoolScope)", body = ApiResponse<Vec<SchoolDto>>)
    )
)]
pub async fn list_schools(
    State(ctx): State<AppContext>,
    scope: SchoolScope,
    Query(query): Query<TableQuery>,
) -> AppResult<Json<ApiResponse<Vec<SchoolDto>>>> {
    let (items, meta) = organization_service::list_schools(&ctx.db, &scope, &query).await?;
    Ok(Json(ApiResponse::paginated(
        "Daftar sekolah berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/schools",
    tag = "Organization",
    security(("bearer_auth" = [])),
    request_body = CreateSchoolRequest,
    responses(
        (status = 201, description = "Sekolah mitra berhasil ditambahkan", body = ApiResponse<SchoolDto>)
    )
)]
pub async fn create_school(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateSchoolRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<SchoolDto>>)> {
    let school = organization_service::create_school(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Sekolah mitra berhasil didaftarkan", school)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/schools/{id}",
    tag = "Organization",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sekolah")),
    responses(
        (status = 200, description = "Detail sekolah", body = ApiResponse<SchoolDto>),
        (status = 403, description = "Akses lintas sekolah ditolak (SchoolScope)")
    )
)]
pub async fn get_school(
    State(ctx): State<AppContext>,
    scope: SchoolScope,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<SchoolDto>>> {
    let school = organization_service::get_school(&ctx.db, &scope, id).await?;
    Ok(Json(ApiResponse::ok("Detail sekolah berhasil dimuat", school)))
}

#[utoipa::path(
    get,
    path = "/api/v1/schools/{id}/classes",
    tag = "Organization",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sekolah")),
    responses(
        (status = 200, description = "Daftar kelas sekolah", body = ApiResponse<Vec<ClassDto>>),
        (status = 403, description = "Akses lintas sekolah ditolak (SchoolScope)")
    )
)]
pub async fn list_classes(
    State(ctx): State<AppContext>,
    scope: SchoolScope,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<Vec<ClassDto>>>> {
    let classes = organization_service::list_school_classes(&ctx.db, &scope, id).await?;
    Ok(Json(ApiResponse::ok("Daftar kelas berhasil dimuat", classes)))
}

#[utoipa::path(
    post,
    path = "/api/v1/schools/{id}/classes",
    tag = "Organization",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sekolah")),
    request_body = CreateClassRequest,
    responses(
        (status = 201, description = "Kelas berhasil dibuat", body = ApiResponse<ClassDto>),
        (status = 403, description = "Akses lintas sekolah ditolak (SchoolScope)")
    )
)]
pub async fn create_class(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    scope: SchoolScope,
    Path(id): Path<Uuid>,
    Json(req): Json<CreateClassRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<ClassDto>>)> {
    let class = organization_service::create_school_class(&ctx.db, &auth, &scope, id, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Kelas baru berhasil dibuat", class)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/schools/{id}/students",
    tag = "Organization",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sekolah")),
    responses(
        (status = 200, description = "Daftar anggota sekolah (Anti-IDOR SchoolScope)", body = ApiResponse<Vec<SchoolStudentDto>>),
        (status = 403, description = "Akses lintas sekolah ditolak (SchoolScope)")
    )
)]
pub async fn list_school_students(
    State(ctx): State<AppContext>,
    scope: SchoolScope,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<Vec<SchoolStudentDto>>>> {
    let members = organization_service::list_school_students(&ctx.db, &scope, id).await?;
    Ok(Json(ApiResponse::ok("Daftar anggota sekolah berhasil dimuat", members)))
}

#[utoipa::path(
    post,
    path = "/api/v1/classes/join",
    tag = "Organization",
    security(("bearer_auth" = [])),
    request_body = JoinClassRequest,
    responses(
        (status = 200, description = "Berhasil bergabung ke kelas", body = ApiResponse<ClassDto>)
    )
)]
pub async fn join_class(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<JoinClassRequest>,
) -> AppResult<Json<ApiResponse<ClassDto>>> {
    let class = organization_service::join_class_by_code(&ctx.db, &auth, req).await?;
    Ok(Json(ApiResponse::ok("Berhasil bergabung ke kelas", class)))
}

#[utoipa::path(
    post,
    path = "/api/v1/schools/{id}/import-users",
    tag = "Organization",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sekolah")),
    request_body = ImportSchoolUsersRequest,
    responses(
        (status = 200, description = "Hasil import massal CSV siswa/guru", body = ApiResponse<CsvImportReportDto>),
        (status = 403, description = "Akses lintas sekolah ditolak (SchoolScope)")
    )
)]
pub async fn import_users(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    scope: SchoolScope,
    Path(id): Path<Uuid>,
    Json(req): Json<ImportSchoolUsersRequest>,
) -> AppResult<Json<ApiResponse<CsvImportReportDto>>> {
    let report =
        organization_service::import_school_users_csv(&ctx.db, &auth, &scope, id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Import massal CSV siswa/guru selesai diproses",
        report,
    )))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/schools", get(list_schools).post(create_school))
        .add("/schools/{id}", get(get_school))
        .add("/schools/{id}/classes", get(list_classes).post(create_class))
        .add("/schools/{id}/students", get(list_school_students))
        .add("/schools/{id}/import-users", post(import_users))
        .add("/classes/join", post(join_class))
}
