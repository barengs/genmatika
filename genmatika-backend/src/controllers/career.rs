use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post, put},
};
use loco_rs::{app::AppContext, controller::Routes};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    dto::{ApiResponse, TableQuery},
    error::AppResult,
    middlewares::{AuthUser, OptionalAuthUser},
    services::{
        alumni_service::{
            self, AlumniProfileDto, AlumniSearchFilter, AlumniVisibilityDto, AlumniPortfolioDto,
            SetAlumniVisibilityRequest, UpsertAlumniProfileRequest, UpsertPortfolioRequest,
        },
        career_service::{
            self, AssessmentStartDto, AssessmentTypeDto, CareerReferenceDto, CareerResultDto,
            CreateCareerReferenceRequest, ReviewCareerResultRequest, SubmitAssessmentRequest,
        },
        job_service::{
            self, ApplyJobRequest, CreateJobRequest, IndustryPartnerDto, JobApplicationDto,
            JobPostingDto, JobSearchFilter, UpdateApplicationStatusRequest, UpdateJobRequest,
        },
    },
};

#[derive(Debug, Deserialize)]
pub struct CareerResultQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub review_status: Option<String>,
    #[serde(default)]
    pub user_id: Option<Uuid>,
}

#[derive(Debug, Deserialize)]
pub struct CareerReferenceQuery {
    #[serde(default)]
    pub ref_type: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AlumniSearchQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub skill: Option<String>,
    #[serde(default)]
    pub city: Option<String>,
    #[serde(default)]
    pub batch: Option<i32>,
    #[serde(default)]
    pub open_to_work: Option<bool>,
    #[serde(default)]
    pub certificate: Option<String>,
}

impl AlumniSearchQuery {
    fn filter(&self) -> AlumniSearchFilter {
        AlumniSearchFilter {
            skill: self.skill.clone(),
            city: self.city.clone(),
            batch: self.batch,
            open_to_work: self.open_to_work,
            certificate: self.certificate.clone(),
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct JobListQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub job_type: Option<String>,
    #[serde(default)]
    pub work_mode: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub location: Option<String>,
    #[serde(default)]
    pub mine: Option<bool>,
}

impl JobListQuery {
    fn filter(&self) -> JobSearchFilter {
        JobSearchFilter {
            job_type: self.job_type.clone(),
            work_mode: self.work_mode.clone(),
            status: self.status.clone(),
            location: self.location.clone(),
            mine: self.mine,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct ApplicationListQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub job_posting_id: Option<Uuid>,
}

// ============================ GM-CAREER ============================

#[utoipa::path(
    get,
    path = "/api/v1/career/assessment-types",
    tag = "Career",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Daftar instrumen asesmen karier aktif", body = ApiResponse<Vec<AssessmentTypeDto>>))
)]
pub async fn list_assessment_types(
    State(ctx): State<AppContext>,
    auth: AuthUser,
) -> AppResult<Json<ApiResponse<Vec<AssessmentTypeDto>>>> {
    let items = career_service::list_assessment_types(&ctx.db, &auth).await?;
    Ok(Json(ApiResponse::ok(
        "Instrumen asesmen karier berhasil dimuat",
        items,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/career/assessments/{type_code}/start",
    tag = "Career",
    security(("bearer_auth" = [])),
    params(("type_code" = String, Path, description = "Kode tipe asesmen, mis. riasec")),
    responses((status = 201, description = "Sesi asesmen dimulai", body = ApiResponse<AssessmentStartDto>))
)]
pub async fn start_assessment(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(type_code): Path<String>,
) -> AppResult<(StatusCode, Json<ApiResponse<AssessmentStartDto>>)> {
    let data = career_service::start_assessment(&ctx.db, &auth, &type_code).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Sesi asesmen karier berhasil dimulai", data)),
    ))
}

#[utoipa::path(
    post,
    path = "/api/v1/career/sessions/{id}/submit",
    tag = "Career",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sesi Asesmen")),
    request_body = SubmitAssessmentRequest,
    responses((status = 200, description = "Jawaban diproses menjadi hasil asesmen terinterpretasi", body = ApiResponse<CareerResultDto>))
)]
pub async fn submit_assessment(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<SubmitAssessmentRequest>,
) -> AppResult<Json<ApiResponse<CareerResultDto>>> {
    let result = career_service::submit_assessment(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Asesmen karier berhasil diproses",
        result,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/career/results",
    tag = "Career",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Hasil asesmen karier privat milik siswa atau seluruhnya untuk Career Advisor", body = ApiResponse<Vec<CareerResultDto>>))
)]
pub async fn list_career_results(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<CareerResultQuery>,
) -> AppResult<Json<ApiResponse<Vec<CareerResultDto>>>> {
    let (items, meta) = career_service::list_career_results(
        &ctx.db,
        &auth,
        &query.table,
        query.review_status.as_deref(),
        query.user_id,
    )
    .await?;
    Ok(Json(ApiResponse::paginated(
        "Hasil asesmen karier berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/career/results/{id}",
    tag = "Career",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Hasil Asesmen")),
    responses((status = 200, description = "Detail hasil asesmen karier", body = ApiResponse<CareerResultDto>))
)]
pub async fn get_career_result(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<CareerResultDto>>> {
    let data = career_service::get_career_result(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok(
        "Detail hasil asesmen karier dimuat",
        data,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/career/results/{id}/review",
    tag = "Career",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Hasil Asesmen")),
    request_body = ReviewCareerResultRequest,
    responses((status = 200, description = "Tinjauan Career Advisor disimpan", body = ApiResponse<CareerResultDto>))
)]
pub async fn review_career_result(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<ReviewCareerResultRequest>,
) -> AppResult<Json<ApiResponse<CareerResultDto>>> {
    let data = career_service::review_career_result(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Tinjauan Career Advisor berhasil disimpan",
        data,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/career/references",
    tag = "Career",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Basis rujukan karier terkurasi", body = ApiResponse<Vec<CareerReferenceDto>>))
)]
pub async fn list_career_references(
    State(ctx): State<AppContext>,
    _auth: AuthUser,
    Query(query): Query<CareerReferenceQuery>,
) -> AppResult<Json<ApiResponse<Vec<CareerReferenceDto>>>> {
    let items =
        career_service::list_references(&ctx.db, query.ref_type.as_deref()).await?;
    Ok(Json(ApiResponse::ok(
        "Basis rujukan karier berhasil dimuat",
        items,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/career/references",
    tag = "Career",
    security(("bearer_auth" = [])),
    request_body = CreateCareerReferenceRequest,
    responses((status = 201, description = "Rujukan karier dibuat/diperbarui oleh Career Advisor", body = ApiResponse<CareerReferenceDto>))
)]
pub async fn upsert_career_reference(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateCareerReferenceRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<CareerReferenceDto>>)> {
    let data = career_service::upsert_reference(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Rujukan karier berhasil disimpan", data)),
    ))
}

// ============================ ALUMNI & TALENT ============================

#[utoipa::path(
    get,
    path = "/api/v1/alumni/profile",
    tag = "Alumni",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Profil alumni milik pengguna saat ini", body = ApiResponse<Option<AlumniProfileDto>>))
)]
pub async fn get_my_alumni_profile(
    State(ctx): State<AppContext>,
    auth: AuthUser,
) -> AppResult<Json<ApiResponse<Option<AlumniProfileDto>>>> {
    let data = alumni_service::get_my_profile(&ctx.db, &auth).await?;
    Ok(Json(ApiResponse::ok(
        "Profil alumni berhasil dimuat",
        data,
    )))
}

#[utoipa::path(
    put,
    path = "/api/v1/alumni/profile",
    tag = "Alumni",
    security(("bearer_auth" = [])),
    request_body = UpsertAlumniProfileRequest,
    responses((status = 200, description = "Profil alumni disimpan", body = ApiResponse<AlumniProfileDto>))
)]
pub async fn upsert_my_alumni_profile(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<UpsertAlumniProfileRequest>,
) -> AppResult<Json<ApiResponse<AlumniProfileDto>>> {
    let data = alumni_service::upsert_my_profile(&ctx.db, &auth, req).await?;
    Ok(Json(ApiResponse::ok(
        "Profil alumni berhasil disimpan",
        data,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/alumni/visibility",
    tag = "Alumni",
    security(("bearer_auth" = [])),
    request_body = SetAlumniVisibilityRequest,
    responses((status = 200, description = "Visibilitas publik profil alumni diperbarui sesuai gate UU PDP", body = ApiResponse<AlumniVisibilityDto>))
)]
pub async fn set_alumni_visibility(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<SetAlumniVisibilityRequest>,
) -> AppResult<Json<ApiResponse<AlumniVisibilityDto>>> {
    let data = alumni_service::set_visibility(&ctx.db, &auth, req).await?;
    Ok(Json(ApiResponse::ok(data.message.clone(), data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/alumni/portfolios",
    tag = "Alumni",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Daftar portofolio proyek alumni", body = ApiResponse<Vec<AlumniPortfolioDto>>))
)]
pub async fn list_my_portfolios(
    State(ctx): State<AppContext>,
    auth: AuthUser,
) -> AppResult<Json<ApiResponse<Vec<AlumniPortfolioDto>>>> {
    let items = alumni_service::list_my_portfolios(&ctx.db, &auth).await?;
    Ok(Json(ApiResponse::ok(
        "Portofolio alumni berhasil dimuat",
        items,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/alumni/portfolios",
    tag = "Alumni",
    security(("bearer_auth" = [])),
    request_body = UpsertPortfolioRequest,
    responses((status = 201, description = "Portofolio ditambahkan", body = ApiResponse<AlumniPortfolioDto>))
)]
pub async fn create_portfolio(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<UpsertPortfolioRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<AlumniPortfolioDto>>)> {
    let data = alumni_service::create_portfolio(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Portofolio berhasil ditambahkan", data)),
    ))
}

#[utoipa::path(
    put,
    path = "/api/v1/alumni/portfolios/{id}",
    tag = "Alumni",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Portofolio")),
    request_body = UpsertPortfolioRequest,
    responses((status = 200, description = "Portofolio diperbarui", body = ApiResponse<AlumniPortfolioDto>))
)]
pub async fn update_portfolio(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpsertPortfolioRequest>,
) -> AppResult<Json<ApiResponse<AlumniPortfolioDto>>> {
    let data = alumni_service::update_portfolio(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Portofolio berhasil diperbarui",
        data,
    )))
}

#[utoipa::path(
    delete,
    path = "/api/v1/alumni/portfolios/{id}",
    tag = "Alumni",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Portofolio")),
    responses((status = 200, description = "Portofolio dihapus"))
)]
pub async fn delete_portfolio(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    alumni_service::delete_portfolio(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok(
        "Portofolio berhasil dihapus",
        serde_json::json!({ "deleted": true }),
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/public/alumni",
    tag = "Alumni",
    responses((status = 200, description = "Direktori Alumni Showcase (hanya profil opt-in dengan persetujuan alumni_public_showcase)", body = ApiResponse<Vec<AlumniProfileDto>>))
)]
pub async fn list_public_alumni(
    State(ctx): State<AppContext>,
    Query(query): Query<AlumniSearchQuery>,
) -> AppResult<Json<ApiResponse<Vec<AlumniProfileDto>>>> {
    let (items, meta) =
        alumni_service::list_public_alumni(&ctx.db, &query.table, &query.filter()).await?;
    Ok(Json(ApiResponse::paginated(
        "Alumni Showcase berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/public/alumni/{id}",
    tag = "Alumni",
    params(("id" = Uuid, Path, description = "ID Profil Alumni")),
    responses((status = 200, description = "Detail profil Alumni Showcase opt-in beserta portofolio dan E-Sertifikat terverifikasi", body = ApiResponse<AlumniProfileDto>))
)]
pub async fn get_public_alumni(
    State(ctx): State<AppContext>,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<AlumniProfileDto>>> {
    let data = alumni_service::get_public_alumni(&ctx.db, id).await?;
    Ok(Json(ApiResponse::ok(
        "Detail alumni berhasil dimuat",
        data,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/talent",
    tag = "Talent",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Pencarian talenta alumni opt-in untuk Recruiter (filter skill, sertifikat, domisili, ketersediaan)", body = ApiResponse<Vec<AlumniProfileDto>>))
)]
pub async fn search_talent(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<AlumniSearchQuery>,
) -> AppResult<Json<ApiResponse<Vec<AlumniProfileDto>>>> {
    let (items, meta) =
        alumni_service::search_talent(&ctx.db, &auth, &query.table, &query.filter()).await?;
    Ok(Json(ApiResponse::paginated(
        "Pencarian talenta berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/talent/{id}",
    tag = "Talent",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Profil Alumni")),
    responses((status = 200, description = "Detail talenta alumni opt-in", body = ApiResponse<AlumniProfileDto>))
)]
pub async fn get_talent(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<AlumniProfileDto>>> {
    let data = alumni_service::get_talent_detail(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("Detail talenta dimuat", data)))
}

// ============================ JOB BOARD ============================

#[utoipa::path(
    get,
    path = "/api/v1/jobs",
    tag = "Jobs",
    responses((status = 200, description = "Daftar lowongan magang/penuh waktu/paruh waktu/freelance", body = ApiResponse<Vec<JobPostingDto>>))
)]
pub async fn list_jobs(
    State(ctx): State<AppContext>,
    OptionalAuthUser(viewer): OptionalAuthUser,
    Query(query): Query<JobListQuery>,
) -> AppResult<Json<ApiResponse<Vec<JobPostingDto>>>> {
    let (items, meta) = job_service::list_jobs(
        &ctx.db,
        viewer.as_ref(),
        &query.table,
        &query.filter(),
    )
    .await?;
    Ok(Json(ApiResponse::paginated(
        "Daftar lowongan berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/jobs",
    tag = "Jobs",
    security(("bearer_auth" = [])),
    request_body = CreateJobRequest,
    responses((status = 201, description = "Lowongan dipublikasikan oleh Recruiter/Mitra Industri", body = ApiResponse<JobPostingDto>))
)]
pub async fn create_job(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateJobRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<JobPostingDto>>)> {
    let data = job_service::create_job(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Lowongan berhasil dipublikasikan", data)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/jobs/{id}",
    tag = "Jobs",
    params(("id" = Uuid, Path, description = "ID Lowongan")),
    responses((status = 200, description = "Detail lowongan", body = ApiResponse<JobPostingDto>))
)]
pub async fn get_job(
    State(ctx): State<AppContext>,
    OptionalAuthUser(viewer): OptionalAuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<JobPostingDto>>> {
    let data = job_service::get_job(&ctx.db, viewer.as_ref(), id).await?;
    Ok(Json(ApiResponse::ok("Detail lowongan dimuat", data)))
}

#[utoipa::path(
    put,
    path = "/api/v1/jobs/{id}",
    tag = "Jobs",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Lowongan")),
    request_body = UpdateJobRequest,
    responses((status = 200, description = "Lowongan diperbarui", body = ApiResponse<JobPostingDto>))
)]
pub async fn update_job(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateJobRequest>,
) -> AppResult<Json<ApiResponse<JobPostingDto>>> {
    let data = job_service::update_job(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Lowongan berhasil diperbarui", data)))
}

#[utoipa::path(
    post,
    path = "/api/v1/jobs/{id}/apply",
    tag = "Jobs",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Lowongan")),
    request_body = ApplyJobRequest,
    responses((status = 201, description = "Lamaran terkirim", body = ApiResponse<JobApplicationDto>))
)]
pub async fn apply_job(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<ApplyJobRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<JobApplicationDto>>)> {
    let data = job_service::apply_to_job(&ctx.db, &auth, id, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Lamaran berhasil dikirim", data)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/job-applications",
    tag = "Jobs",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Daftar lamaran milik pelamar atau untuk lowongan milik Recruiter", body = ApiResponse<Vec<JobApplicationDto>>))
)]
pub async fn list_applications(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<ApplicationListQuery>,
) -> AppResult<Json<ApiResponse<Vec<JobApplicationDto>>>> {
    let (items, meta) = job_service::list_applications(
        &ctx.db,
        &auth,
        &query.table,
        query.status.as_deref(),
        query.job_posting_id,
    )
    .await?;
    Ok(Json(ApiResponse::paginated(
        "Daftar lamaran berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    put,
    path = "/api/v1/job-applications/{id}/status",
    tag = "Jobs",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Lamaran")),
    request_body = UpdateApplicationStatusRequest,
    responses((status = 200, description = "Status lamaran diperbarui oleh Recruiter", body = ApiResponse<JobApplicationDto>))
)]
pub async fn update_application_status(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateApplicationStatusRequest>,
) -> AppResult<Json<ApiResponse<JobApplicationDto>>> {
    let data = job_service::update_application_status(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Status lamaran berhasil diperbarui",
        data,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/industry-partners",
    tag = "Jobs",
    responses((status = 200, description = "Daftar mitra industri GENMATIKA", body = ApiResponse<Vec<IndustryPartnerDto>>))
)]
pub async fn list_partners(
    State(ctx): State<AppContext>,
) -> AppResult<Json<ApiResponse<Vec<IndustryPartnerDto>>>> {
    let items = job_service::list_partners(&ctx.db).await?;
    Ok(Json(ApiResponse::ok(
        "Daftar mitra industri berhasil dimuat",
        items,
    )))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/career/assessment-types", get(list_assessment_types))
        .add(
            "/career/assessments/{type_code}/start",
            post(start_assessment),
        )
        .add("/career/sessions/{id}/submit", post(submit_assessment))
        .add("/career/results", get(list_career_results))
        .add("/career/results/{id}", get(get_career_result))
        .add("/career/results/{id}/review", post(review_career_result))
        .add("/career/references", get(list_career_references))
        .add("/career/references", post(upsert_career_reference))
        .add("/alumni/profile", get(get_my_alumni_profile))
        .add("/alumni/profile", put(upsert_my_alumni_profile))
        .add("/alumni/visibility", post(set_alumni_visibility))
        .add("/alumni/portfolios", get(list_my_portfolios))
        .add("/alumni/portfolios", post(create_portfolio))
        .add("/alumni/portfolios/{id}", put(update_portfolio))
        .add("/alumni/portfolios/{id}", axum::routing::delete(delete_portfolio))
        .add("/public/alumni", get(list_public_alumni))
        .add("/public/alumni/{id}", get(get_public_alumni))
        .add("/talent", get(search_talent))
        .add("/talent/{id}", get(get_talent))
        .add("/jobs", get(list_jobs))
        .add("/jobs", post(create_job))
        .add("/jobs/{id}", get(get_job))
        .add("/jobs/{id}", put(update_job))
        .add("/jobs/{id}/apply", post(apply_job))
        .add("/job-applications", get(list_applications))
        .add(
            "/job-applications/{id}/status",
            put(update_application_status),
        )
        .add("/industry-partners", get(list_partners))
}
