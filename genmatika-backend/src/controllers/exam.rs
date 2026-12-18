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
    middlewares::AuthUser,
    services::exam_service::{
        self, CheatEventRequest, CheatEventResultDto, CreateExamRequest, CreateQuestionRequest,
        ExamAnalyticsDto, ExamDetailDto, ExamListItemDto, ExamResultDto, ExamSessionListItemDto,
        ExamSessionStartDto, GradeExamSessionRequest, QuestionDto, SaveAnswerResultDto,
        SaveExamAnswerRequest,
    },
};

#[derive(Debug, Deserialize)]
pub struct QuestionListQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub question_type: Option<String>,
    #[serde(default)]
    pub difficulty: Option<String>,
    #[serde(default)]
    pub category_code: Option<String>,
    #[serde(default)]
    pub competency_tag: Option<String>,
}

#[utoipa::path(
    get,
    path = "/api/v1/questions",
    tag = "Exam",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Bank soal terpusat (6 tipe soal)", body = ApiResponse<Vec<QuestionDto>>))
)]
pub async fn list_questions(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<QuestionListQuery>,
) -> AppResult<Json<ApiResponse<Vec<QuestionDto>>>> {
    let (items, meta) = exam_service::list_questions(
        &ctx.db,
        &auth,
        &query.table,
        query.question_type.as_deref(),
        query.difficulty.as_deref(),
        query.category_code.as_deref(),
        query.competency_tag.as_deref(),
    )
    .await?;
    Ok(Json(ApiResponse::paginated(
        "Bank soal berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/questions",
    tag = "Exam",
    security(("bearer_auth" = [])),
    request_body = CreateQuestionRequest,
    responses((status = 201, description = "Soal baru dibuat di Bank Soal", body = ApiResponse<QuestionDto>))
)]
pub async fn create_question(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateQuestionRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<QuestionDto>>)> {
    let q = exam_service::create_question(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Soal berhasil dibuat di Bank Soal", q)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/questions/{id}",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Soal")),
    responses((status = 200, description = "Detail soal beserta opsi dan kunci", body = ApiResponse<QuestionDto>))
)]
pub async fn get_question(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<QuestionDto>>> {
    let q = exam_service::get_question(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("Detail soal berhasil dimuat", q)))
}

#[utoipa::path(
    put,
    path = "/api/v1/questions/{id}",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Soal")),
    request_body = CreateQuestionRequest,
    responses((status = 200, description = "Soal berhasil diperbarui", body = ApiResponse<QuestionDto>))
)]
pub async fn update_question(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<CreateQuestionRequest>,
) -> AppResult<Json<ApiResponse<QuestionDto>>> {
    let q = exam_service::update_question(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Soal berhasil diperbarui", q)))
}

#[utoipa::path(
    delete,
    path = "/api/v1/questions/{id}",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Soal")),
    responses((status = 200, description = "Soal berhasil dihapus"))
)]
pub async fn delete_question(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<serde_json::Value>>> {
    exam_service::delete_question(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok(
        "Soal berhasil dihapus dari Bank Soal",
        serde_json::json!({ "deleted": true }),
    )))
}

#[derive(Debug, Deserialize)]
pub struct ExamListQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub exam_type: Option<String>,
}

#[utoipa::path(
    get,
    path = "/api/v1/exams",
    tag = "Exam",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Daftar paket ujian GM-EXAM", body = ApiResponse<Vec<ExamListItemDto>>))
)]
pub async fn list_exams(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<ExamListQuery>,
) -> AppResult<Json<ApiResponse<Vec<ExamListItemDto>>>> {
    let (items, meta) =
        exam_service::list_exams(&ctx.db, &auth, &query.table, query.exam_type.as_deref()).await?;
    Ok(Json(ApiResponse::paginated(
        "Daftar paket ujian berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/exams",
    tag = "Exam",
    security(("bearer_auth" = [])),
    request_body = CreateExamRequest,
    responses((status = 201, description = "Paket ujian baru dibuat", body = ApiResponse<ExamDetailDto>))
)]
pub async fn create_exam(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<CreateExamRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<ExamDetailDto>>)> {
    let exam = exam_service::create_exam(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Paket ujian berhasil dibuat", exam)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/exams/{id}",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Paket Ujian")),
    responses((status = 200, description = "Detail paket ujian", body = ApiResponse<ExamDetailDto>))
)]
pub async fn get_exam(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<ExamDetailDto>>> {
    let exam = exam_service::get_exam_detail(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("Detail paket ujian berhasil dimuat", exam)))
}

#[utoipa::path(
    put,
    path = "/api/v1/exams/{id}",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Paket Ujian")),
    request_body = CreateExamRequest,
    responses((status = 200, description = "Paket ujian diperbarui", body = ApiResponse<ExamDetailDto>))
)]
pub async fn update_exam(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<CreateExamRequest>,
) -> AppResult<Json<ApiResponse<ExamDetailDto>>> {
    let exam = exam_service::update_exam(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Paket ujian berhasil diperbarui", exam)))
}

#[utoipa::path(
    get,
    path = "/api/v1/exams/{id}/analytics",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Paket Ujian")),
    responses((status = 200, description = "Analitik kompetensi & anti-cheat ujian", body = ApiResponse<ExamAnalyticsDto>))
)]
pub async fn get_exam_analytics(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<ExamAnalyticsDto>>> {
    let analytics = exam_service::get_exam_analytics(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok(
        "Analitik ujian berhasil dimuat",
        analytics,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/exams/{id}/start",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Paket Ujian")),
    responses((status = 200, description = "Sesi CBT dimulai/di-resume", body = ApiResponse<ExamSessionStartDto>))
)]
pub async fn start_exam(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<ExamSessionStartDto>>> {
    let started = exam_service::start_exam(&ctx.db, &auth, id).await?;
    let msg = if started.resumed {
        "Sesi ujian aktif dilanjutkan"
    } else {
        "Sesi ujian dimulai"
    };
    Ok(Json(ApiResponse::ok(msg, started)))
}

#[derive(Debug, Deserialize)]
pub struct SessionListQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub all: Option<bool>,
}

#[utoipa::path(
    get,
    path = "/api/v1/exam-sessions",
    tag = "Exam",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Riwayat sesi ujian CBT", body = ApiResponse<Vec<ExamSessionListItemDto>>))
)]
pub async fn list_exam_sessions(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<SessionListQuery>,
) -> AppResult<Json<ApiResponse<Vec<ExamSessionListItemDto>>>> {
    let (items, meta) =
        exam_service::list_exam_sessions(&ctx.db, &auth, &query.table, query.all.unwrap_or(false))
            .await?;
    Ok(Json(ApiResponse::paginated(
        "Riwayat sesi ujian berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    get,
    path = "/api/v1/exam-sessions/{id}",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sesi Ujian")),
    responses((status = 200, description = "State sesi CBT (soal, jawaban tersimpan, deadline server)", body = ApiResponse<ExamSessionStartDto>))
)]
pub async fn get_exam_session(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<ExamSessionStartDto>>> {
    let state = exam_service::get_session_state(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("State sesi ujian berhasil dimuat", state)))
}

#[utoipa::path(
    put,
    path = "/api/v1/exam-sessions/{id}/answers",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sesi Ujian")),
    request_body = SaveExamAnswerRequest,
    responses((status = 200, description = "Jawaban tersimpan (offline buffer sync)", body = ApiResponse<SaveAnswerResultDto>))
)]
pub async fn save_exam_answer(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<SaveExamAnswerRequest>,
) -> AppResult<Json<ApiResponse<SaveAnswerResultDto>>> {
    let res = exam_service::save_answer(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok("Jawaban berhasil disimpan", res)))
}

#[utoipa::path(
    post,
    path = "/api/v1/exam-sessions/{id}/submit",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sesi Ujian")),
    responses((status = 200, description = "Ujian dikumpulkan dan dinilai otomatis", body = ApiResponse<ExamResultDto>))
)]
pub async fn submit_exam_session(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<ExamResultDto>>> {
    let result = exam_service::submit_exam(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("Ujian berhasil dikumpulkan", result)))
}

#[utoipa::path(
    get,
    path = "/api/v1/exam-sessions/{id}/result",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sesi Ujian")),
    responses((status = 200, description = "Hasil ujian, analitik kompetensi, rekomendasi remedial & sertifikat", body = ApiResponse<ExamResultDto>))
)]
pub async fn get_exam_result(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<ExamResultDto>>> {
    let result = exam_service::get_session_result(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("Hasil ujian berhasil dimuat", result)))
}

#[utoipa::path(
    post,
    path = "/api/v1/exam-sessions/{id}/grade",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sesi Ujian")),
    request_body = GradeExamSessionRequest,
    responses((status = 200, description = "Penilaian esai disimpan & skor akhir dihitung", body = ApiResponse<ExamResultDto>))
)]
pub async fn grade_exam_session(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<GradeExamSessionRequest>,
) -> AppResult<Json<ApiResponse<ExamResultDto>>> {
    let result = exam_service::grade_exam_session(&ctx.db, &auth, id, req).await?;
    Ok(Json(ApiResponse::ok(
        "Penilaian esai berhasil disimpan",
        result,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/exam-sessions/{id}/cheat-events",
    tag = "Exam",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sesi Ujian")),
    request_body = CheatEventRequest,
    responses((status = 200, description = "Event anti-cheat dicatat & eskalasi peringatan", body = ApiResponse<CheatEventResultDto>))
)]
pub async fn post_cheat_event(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(req): Json<CheatEventRequest>,
) -> AppResult<Json<ApiResponse<CheatEventResultDto>>> {
    let res = exam_service::record_cheat_event(&ctx.db, Some(auth.user_id), id, req).await?;
    Ok(Json(ApiResponse::ok("Event anti-cheat tercatat", res)))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add(
            "/questions",
            get(list_questions).post(create_question),
        )
        .add(
            "/questions/{id}",
            get(get_question).put(update_question).delete(delete_question),
        )
        .add("/exams", get(list_exams).post(create_exam))
        .add("/exams/{id}", get(get_exam).put(update_exam))
        .add("/exams/{id}/analytics", get(get_exam_analytics))
        .add("/exams/{id}/start", post(start_exam))
        .add("/exam-sessions", get(list_exam_sessions))
        .add("/exam-sessions/{id}", get(get_exam_session))
        .add("/exam-sessions/{id}/answers", put(save_exam_answer))
        .add("/exam-sessions/{id}/submit", post(submit_exam_session))
        .add("/exam-sessions/{id}/result", get(get_exam_result))
        .add("/exam-sessions/{id}/grade", post(grade_exam_session))
        .add("/exam-sessions/{id}/cheat-events", post(post_cheat_event))
}
