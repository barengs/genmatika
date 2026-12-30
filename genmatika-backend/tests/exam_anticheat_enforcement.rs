use axum::{
    Router,
    body::Body,
    http::{Request, StatusCode, header},
};
use genmatika_backend::{app::App, services::seed_service};
use http_body_util::BodyExt;
use loco_rs::{
    boot::{StartMode, create_app},
    environment::Environment,
};
use migration::Migrator;
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use serde_json::{Value, json};
use tower::ServiceExt;
use uuid::Uuid;

async fn boot_app() -> (Router, sea_orm::DatabaseConnection) {
    let env = Environment::Test;
    let config = env.load().expect("load config/test.yaml");
    let boot = create_app::<App, Migrator>(StartMode::ServerOnly, &env, config)
        .await
        .expect("boot test app");
    seed_service::seed_demo_data(&boot.app_context.db)
        .await
        .expect("seed demo data");
    let db = boot.app_context.db.clone();
    (boot.router.expect("router"), db)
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
    let bytes = BodyExt::collect(res.into_body()).await.unwrap().to_bytes();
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
async fn test_anticheat_enforced_for_all_cbt_sessions() {
    let (router, db) = boot_app().await;
    let admin = login_as(&router, "admin@genmatika.id").await;
    let student = login_as(&router, "siswa@genmatika.id").await;
    let suffix = &Uuid::new_v4().simple().to_string()[..8];

    // Fetch one existing question id
    let (sq, qlist) = call(&router, "GET", "/api/v1/questions?per_page=1", Some(&admin), None).await;
    assert_eq!(sq, StatusCode::OK);
    let qid = qlist["data"][0]["id"].as_str().unwrap().to_string();

    // 1. Exam omitting strict_anticheat must default to true
    let (sd_status, default_exam) = call(
        &router,
        "POST",
        "/api/v1/exams",
        Some(&admin),
        Some(json!({
            "title": format!("Default Anti-Cheat Exam {suffix}"),
            "exam_type": "tryout",
            "duration_minutes": 30,
            "passing_score": 70.0,
            "max_attempts": 1,
            "status": "published",
            "questions": [{ "question_id": qid, "points": 100.0, "order_index": 1 }]
        })),
    )
    .await;
    assert_eq!(sd_status, StatusCode::CREATED, "create default exam: {default_exam}");
    let default_exam_id = Uuid::parse_str(default_exam["data"]["id"].as_str().unwrap()).unwrap();
    assert_eq!(default_exam["data"]["strict_anticheat"], true);

    // 2. Exam explicitly setting strict_anticheat: false MUST still warn & disqualify
    let (se_status, non_strict_exam) = call(
        &router,
        "POST",
        "/api/v1/exams",
        Some(&admin),
        Some(json!({
            "title": format!("Explicit False Anti-Cheat Exam {suffix}"),
            "exam_type": "tryout",
            "duration_minutes": 30,
            "passing_score": 70.0,
            "max_attempts": 2,
            "strict_anticheat": false,
            "max_cheat_warnings": 2,
            "status": "published",
            "questions": [{ "question_id": qid, "points": 100.0, "order_index": 1 }]
        })),
    )
    .await;
    assert_eq!(se_status, StatusCode::CREATED, "create exam: {non_strict_exam}");
    let exam_id_str = non_strict_exam["data"]["id"].as_str().unwrap().to_string();
    let exam_id = Uuid::parse_str(&exam_id_str).unwrap();

    let (ss, started) = call(
        &router,
        "POST",
        &format!("/api/v1/exams/{exam_id_str}/start"),
        Some(&student),
        None,
    )
    .await;
    assert_eq!(ss, StatusCode::OK, "start exam: {started}");
    let session_id = started["data"]["session_id"].as_str().unwrap().to_string();

    // Non-violation event remains logged without warning
    let (sl, log_res) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session_id}/cheat-events"),
        Some(&student),
        Some(json!({ "event_type": "reconnect" })),
    )
    .await;
    assert_eq!(sl, StatusCode::OK);
    assert_eq!(log_res["data"]["action"], "logged");
    assert_eq!(log_res["data"]["warnings_count"], 0);

    // Violation 1: tab_switch -> warned
    let (s1, r1) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session_id}/cheat-events"),
        Some(&student),
        Some(json!({ "event_type": "tab_switch" })),
    )
    .await;
    assert_eq!(s1, StatusCode::OK);
    assert_eq!(r1["data"]["action"], "warned");
    assert_eq!(r1["data"]["warnings_count"], 1);
    assert_eq!(r1["data"]["max_cheat_warnings"], 2);
    assert_eq!(r1["data"]["session_status"], "in_progress");

    // Violation 2: fullscreen_exit -> warned
    let (s2, r2) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session_id}/cheat-events"),
        Some(&student),
        Some(json!({ "event_type": "fullscreen_exit" })),
    )
    .await;
    assert_eq!(s2, StatusCode::OK);
    assert_eq!(r2["data"]["action"], "warned");
    assert_eq!(r2["data"]["warnings_count"], 2);
    assert_eq!(r2["data"]["session_status"], "in_progress");

    // Violation 3: window_blur -> exceeds max (2) -> disqualified
    let (s3, r3) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session_id}/cheat-events"),
        Some(&student),
        Some(json!({ "event_type": "window_blur" })),
    )
    .await;
    assert_eq!(s3, StatusCode::OK);
    assert_eq!(r3["data"]["action"], "disqualified");
    assert_eq!(r3["data"]["warnings_count"], 3);
    assert_eq!(r3["data"]["session_status"], "disqualified");

    // Cleanup created test exams (cascades sessions & cheat logs)
    let _ = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM exams WHERE id IN ($1, $2)",
            [default_exam_id.into(), exam_id.into()],
        ))
        .await;
}
