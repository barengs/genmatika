use axum::{
    Router,
    body::Body,
    http::{Request, StatusCode, header},
};
use genmatika_backend::{app::App, services::seed_service};
use http_body_util::BodyExt;
use loco_rs::{
    app::AppContext,
    boot::{StartMode, create_app},
    environment::Environment,
};
use migration::Migrator;
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use serde_json::{Value, json};
use tower::ServiceExt;
use uuid::Uuid;

async fn boot_app() -> (AppContext, Router) {
    let env = Environment::Test;
    let config = env.load().expect("load config/test.yaml");
    let boot = create_app::<App, Migrator>(StartMode::ServerOnly, &env, config)
        .await
        .expect("boot test app");
    seed_service::seed_demo_data(&boot.app_context.db)
        .await
        .expect("seed demo data");
    (boot.app_context, boot.router.expect("router"))
}

async fn call(
    router: &Router,
    method: &str,
    uri: &str,
    token: Option<&str>,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(t) = token {
        builder = builder.header(header::AUTHORIZATION, format!("Bearer {t}"));
    }
    let req = if let Some(b) = body {
        builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(b.to_string()))
            .unwrap()
    } else {
        builder.body(Body::empty()).unwrap()
    };
    let res = router.clone().oneshot(req).await.unwrap();
    let status = res.status();
    let bytes = http_body_util::BodyExt::collect(res.into_body()).await.unwrap().to_bytes();
    let body = serde_json::from_slice(&bytes)
        .unwrap_or_else(|_| json!({ "_raw": String::from_utf8_lossy(&bytes) }));
    (status, body)
}

async fn login_as(router: &Router, email: &str) -> String {
    let (status, body) = call(
        router,
        "POST",
        "/api/v1/auth/login",
        None,
        Some(json!({ "email": email, "password": "password123" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "login failed: {body}");
    body["data"]["access_token"].as_str().unwrap().to_string()
}

#[tokio::test]
async fn test_phase4_ai_essay_rubric_worker_and_mentor_review() {
    let (ctx, router) = boot_app().await;
    let mentor = login_as(&router, "mentor@genmatika.id").await;
    let student = login_as(&router, "siswa@genmatika.id").await;

    // Siapkan submission dengan PII untuk menguji filter sebelum LLM.
    let assignment_row = ctx
        .db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id, course_id FROM assignments ORDER BY id LIMIT 1".to_string(),
        ))
        .await
        .unwrap()
        .unwrap();
    let source_assignment_id: Uuid = assignment_row.try_get("", "id").unwrap();
    let course_id: Uuid = assignment_row.try_get("", "course_id").unwrap();
    let assignment_id = Uuid::now_v7();
    ctx.db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO assignments (id, course_id, title) VALUES ($1, $2, $3)",
            [assignment_id.into(), course_id.into(), "Esai Penilaian AI Fase 4".into()],
        ))
        .await
        .unwrap();
    let _ = source_assignment_id;
    let student_row = ctx
        .db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM users WHERE email = 'siswa@genmatika.id'".to_string(),
        ))
        .await
        .unwrap()
        .unwrap();
    let student_id: Uuid = student_row.try_get("", "id").unwrap();
    let submission_id = Uuid::now_v7();
    let answer = "Esai saya ditulis oleh Nadia Kusuma. Email nadia@sekolah.sch.id, \
                  telepon 0812-3456-7890. Saya menjelaskan tiga prompt RTF dan verifikasi fakta.";
    ctx.db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO submissions (id, assignment_id, user_id, submission_text) VALUES ($1, $2, $3, $4)",
            [submission_id.into(), assignment_id.into(), student_id.into(), answer.into()],
        ))
        .await
        .unwrap();

    // Siswa tidak boleh meminta penilaian AI
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/ai/essays/draft",
        Some(&student),
        Some(json!({ "submission_id": submission_id })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Mentor membuat draf — worker berjalan sinkron pada mode ForegroundBlocking
    let (status, draft_body) = call(
        &router,
        "POST",
        "/api/v1/ai/essays/draft",
        Some(&mentor),
        Some(json!({ "submission_id": submission_id })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "draft: {draft_body}");
    let draft = &draft_body["data"];
    let draft_id = draft["id"].as_str().unwrap().to_string();
    assert_eq!(draft["status"], "ready", "worker did not finish: {draft_body}");
    assert!(draft["draft_feedback"].as_str().unwrap().len() > 10);
    let score = draft["suggested_score"].as_f64().unwrap();
    assert!((0.0..=100.0).contains(&score), "score: {score}");
    assert!(!draft["rubric_breakdown"].as_array().unwrap().is_empty());
    assert_eq!(draft["student_name"], "Nadia Kusuma");

    // Audit log tidak boleh menyimpan PII mentah
    let (status, usage) = call(&router, "GET", "/api/v1/ai/usage?limit=20", Some(&mentor), None).await;
    assert_eq!(status, StatusCode::OK);
    let logs = usage["data"].as_array().unwrap();
    let essay_logs: Vec<&Value> = logs.iter().filter(|l| l["pii_redactions"].as_i64().unwrap_or(0) > 0).collect();
    assert!(!essay_logs.is_empty(), "no PII-redacted essay log found: {usage}");
    for log in essay_logs {
        let prompt = log["redacted_prompt"].as_str().unwrap();
        assert!(!prompt.contains("Nadia Kusuma"), "name leaked: {prompt}");
        assert!(!prompt.contains("nadia@sekolah.sch.id"), "email leaked: {prompt}");
        assert!(!prompt.contains("0812-3456-7890"), "phone leaked: {prompt}");
        assert!(prompt.contains("[NAMA]") || prompt.contains("[EMAIL]"));
    }

    // Daftar draf hanya untuk mentor/admin
    let (status, _) = call(&router, "GET", "/api/v1/ai/essay-drafts", Some(&student), None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, list) = call(
        &router,
        "GET",
        "/api/v1/ai/essay-drafts?status=ready",
        Some(&mentor),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "list: {list}");
    assert!(list["data"].as_array().unwrap().iter().any(|d| d["id"] == draft_id));

    // Mentor menyetujui dan menetapkan nilai final ke submission
    let (status, reviewed) = call(
        &router,
        "PUT",
        &format!("/api/v1/ai/essay-drafts/{draft_id}/review"),
        Some(&mentor),
        Some(json!({
            "status": "approved",
            "reviewer_note": "Draf AI sesuai rubrik, saya setujui.",
            "final_score": 85.0,
            "feedback": "Penilaian final mentor."
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "review: {reviewed}");
    assert_eq!(reviewed["data"]["status"], "approved");
    assert_eq!(reviewed["data"]["reviewer_note"], "Draf AI sesuai rubrik, saya setujui.");

    let row = ctx
        .db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT score::double precision AS score, feedback FROM submissions WHERE id = $1",
            [submission_id.into()],
        ))
        .await
        .unwrap()
        .unwrap();
    let final_score: f64 = row.try_get("", "score").unwrap();
    assert!((final_score - 85.0).abs() < 0.01, "final score not persisted: {final_score}");
    assert_eq!(row.try_get::<String>("", "feedback").unwrap(), "Penilaian final mentor.");

    // Validasi status review
    let (status, _) = call(
        &router,
        "PUT",
        &format!("/api/v1/ai/essay-drafts/{draft_id}/review"),
        Some(&mentor),
        Some(json!({ "status": "bukan_status" })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}
