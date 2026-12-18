use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, patch, post},
};
use loco_rs::{app::AppContext, controller::Routes};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    dto::{ApiResponse, TableQuery},
    error::AppResult,
    middlewares::{AuthUser, OptionalAuthUser},
    services::learning_service::{
        self, CourseCategoryDto, CourseDetailDto, CourseListItemDto, CourseModuleDto,
        CreateCourseRequest, CreateDiscussionRequest, CreateLessonRequest, CreateModuleRequest,
        DiscussionDto, GradeSubmissionRequest, LessonDto, LessonProgressRequest,
        LessonProgressResultDto, QuizAttemptResultDto, SubmissionDto, SubmitAssignmentRequest,
        SubmitQuizRequest,
    },
};

#[derive(Debug, Deserialize)]
pub struct CourseListQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub level: Option<String>,
    #[serde(default)]
    pub category: Option<String>,
}

#[utoipa::path(
    get,
    path = "/api/v1/course-categories",
    tag = "Learning",
    responses((status = 200, description = "Kategori course LMS", body = ApiResponse<Vec<CourseCategoryDto>>))
)]
pub async fn list_categories(
    State(ctx): State<AppContext>,
) -> AppResult<Json<ApiResponse<Vec<CourseCategoryDto>>>> {
    let cats = learning_service::list_course_categories(&ctx.db).await?;
    Ok(Json(ApiResponse::ok("Kategori course berhasil dimuat", cats)))
}

#[utoipa::path(
    get,
    path = "/api/v1/courses",
    tag = "Learning",
    responses((status = 200, description = "Katalog course GM-LEARN", body = ApiResponse<Vec<CourseListItemDto>>))
)]
pub async fn list_courses(
    State(ctx): State<AppContext>,
    OptionalAuthUser(viewer): OptionalAuthUser,
    Query(query): Query<CourseListQuery>,
) -> AppResult<Json<ApiResponse<Vec<CourseListItemDto>>>> {
    let (items, meta) = learning_service::list_courses(
        &ctx.db,
        viewer.as_ref(),
        &query.table,
        query.level.as_deref(),
        query.category.as_deref(),
    )
    .await?;
    Ok(Json(ApiResponse::paginated(
        "Katalog course berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/courses",
    tag = "Learning",
    security(("bearer_auth" = [])),
    request_body = CreateCourseRequest,
    responses((status = 201, description = "Course baru dibuat", body = ApiResponse<CourseDetailDto>))
)]
pub async fn create_course(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateCourseRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<CourseDetailDto>>)> {
    let course = learning_service::create_course(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Course baru berhasil dibuat", course)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/courses/{slug}",
    tag = "Learning",
    params(("slug" = String, Path, description = "Slug course")),
    responses((status = 200, description = "Detail kurikulum course, lesson, tugas, dan kuis", body = ApiResponse<CourseDetailDto>))
)]
pub async fn get_course(
    State(ctx): State<AppContext>,
    OptionalAuthUser(viewer): OptionalAuthUser,
    Path(slug): Path<String>,
) -> AppResult<Json<ApiResponse<CourseDetailDto>>> {
    let detail = learning_service::get_course_detail(&ctx.db, viewer.as_ref(), &slug).await?;
    Ok(Json(ApiResponse::ok("Detail course berhasil dimuat", detail)))
}

#[utoipa::path(
    post,
    path = "/api/v1/courses/{id}/modules",
    tag = "Learning",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Course")),
    request_body = CreateModuleRequest,
    responses((status = 201, description = "Modul ditambahkan", body = ApiResponse<CourseModuleDto>))
)]
pub async fn create_module(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<CreateModuleRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<CourseModuleDto>>)> {
    let module = learning_service::create_module(&ctx.db, &auth, id, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Modul berhasil ditambahkan", module)),
    ))
}

#[utoipa::path(
    post,
    path = "/api/v1/modules/{id}/lessons",
    tag = "Learning",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Module")),
    request_body = CreateLessonRequest,
    responses((status = 201, description = "Lesson ditambahkan (validasi YouTube URL otomatis)", body = ApiResponse<LessonDto>))
)]
pub async fn create_lesson(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<CreateLessonRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<LessonDto>>)> {
    let lesson = learning_service::create_lesson(&ctx.db, &auth, id, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Lesson berhasil ditambahkan", lesson)),
    ))
}

#[utoipa::path(
    post,
    path = "/api/v1/courses/{id}/enroll",
    tag = "Learning",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Course")),
    responses((status = 200, description = "Berhasil mendaftar course"))
)]
pub async fn enroll(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    let result = learning_service::enroll_course(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("Berhasil mendaftar pada course", result)))
}

#[utoipa::path(
    patch,
    path = "/api/v1/lessons/{id}/progress",
    tag = "Learning",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Lesson")),
    request_body = LessonProgressRequest,
    responses((status = 200, description = "Progres lesson & persentase course diperbarui", body = ApiResponse<LessonProgressResultDto>))
)]
pub async fn update_lesson_progress(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<LessonProgressRequest>,
) -> AppResult<Json<ApiResponse<LessonProgressResultDto>>> {
    let res = learning_service::update_lesson_progress(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Progres belajar berhasil disimpan", res)))
}

#[utoipa::path(
    get,
    path = "/api/v1/courses/{id}/discussions",
    tag = "Learning",
    params(("id" = Uuid, Path, description = "ID Course")),
    responses((status = 200, description = "Forum Q&A course", body = ApiResponse<Vec<DiscussionDto>>))
)]
pub async fn list_discussions(
    State(ctx): State<AppContext>,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<Vec<DiscussionDto>>>> {
    let items = learning_service::list_discussions(&ctx.db, id).await?;
    Ok(Json(ApiResponse::ok("Diskusi course berhasil dimuat", items)))
}

#[utoipa::path(
    post,
    path = "/api/v1/courses/{id}/discussions",
    tag = "Learning",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Course")),
    request_body = CreateDiscussionRequest,
    responses((status = 201, description = "Pesan forum Q&A terkirim", body = ApiResponse<DiscussionDto>))
)]
pub async fn create_discussion(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<CreateDiscussionRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<DiscussionDto>>)> {
    let item = learning_service::create_discussion(&ctx.db, &auth, id, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Pesan diskusi berhasil dikirim", item)),
    ))
}

#[utoipa::path(
    post,
    path = "/api/v1/assignments/{id}/submit",
    tag = "Learning",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Assignment")),
    request_body = SubmitAssignmentRequest,
    responses((status = 200, description = "Tugas berhasil dikumpulkan", body = ApiResponse<SubmissionDto>))
)]
pub async fn submit_assignment(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<SubmitAssignmentRequest>,
) -> AppResult<Json<ApiResponse<SubmissionDto>>> {
    let sub = learning_service::submit_assignment(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Tugas proyek berhasil dikumpulkan", sub)))
}

#[utoipa::path(
    get,
    path = "/api/v1/assignments/{id}/submissions",
    tag = "Learning",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Assignment")),
    responses((status = 200, description = "Daftar pengumpulan tugas untuk penilaian mentor", body = ApiResponse<Vec<SubmissionDto>>))
)]
pub async fn list_submissions(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<Vec<SubmissionDto>>>> {
    let list = learning_service::list_assignment_submissions(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("Daftar pengumpulan tugas berhasil dimuat", list)))
}

#[utoipa::path(
    post,
    path = "/api/v1/submissions/{id}/grade",
    tag = "Learning",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Submission")),
    request_body = GradeSubmissionRequest,
    responses((status = 200, description = "Submission berhasil dinilai menggunakan rubrik berbobot", body = ApiResponse<SubmissionDto>))
)]
pub async fn grade_submission(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<GradeSubmissionRequest>,
) -> AppResult<Json<ApiResponse<SubmissionDto>>> {
    let sub = learning_service::grade_submission(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Penilaian rubrik berhasil disimpan", sub)))
}

#[utoipa::path(
    post,
    path = "/api/v1/quizzes/{id}/submit",
    tag = "Learning",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Quiz")),
    request_body = SubmitQuizRequest,
    responses((status = 200, description = "Hasil kuis dasar terhitung otomatis", body = ApiResponse<QuizAttemptResultDto>))
)]
pub async fn submit_quiz(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<SubmitQuizRequest>,
) -> AppResult<Json<ApiResponse<QuizAttemptResultDto>>> {
    let res = learning_service::submit_quiz(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Kuis berhasil dinilai otomatis", res)))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/course-categories", get(list_categories))
        .add("/courses", get(list_courses).post(create_course))
        .add("/courses/{slug}", get(get_course))
        .add("/courses/{id}/modules", post(create_module))
        .add("/modules/{id}/lessons", post(create_lesson))
        .add("/courses/{id}/enroll", post(enroll))
        .add("/lessons/{id}/progress", patch(update_lesson_progress))
        .add("/courses/{id}/discussions", get(list_discussions).post(create_discussion))
        .add("/assignments/{id}/submit", post(submit_assignment))
        .add("/assignments/{id}/submissions", get(list_submissions))
        .add("/submissions/{id}/grade", post(grade_submission))
        .add("/quizzes/{id}/submit", post(submit_quiz))
}
