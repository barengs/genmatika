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
async fn test_phase4_ai_career_helper_and_content_assistant() {
    let (ctx, router) = boot_app().await;
    let student = login_as(&router, "siswa@genmatika.id").await;
    let other = login_as(&router, "farhan.siswa@genmatika.id").await;
    let advisor = login_as(&router, "advisor@genmatika.id").await;
    let editor = login_as(&router, "content_editor@genmatika.id").await;

    // Buat satu hasil asesment privat milik siswa
    let row = ctx
        .db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM assessment_types WHERE status = 'active' ORDER BY code LIMIT 1".to_string(),
        ))
        .await
        .unwrap()
        .unwrap();
    let type_id: Uuid = row.try_get("", "id").unwrap();
    let user_row = ctx
        .db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM users WHERE email = 'siswa@genmatika.id'".to_string(),
        ))
        .await
        .unwrap()
        .unwrap();
    let user_id: Uuid = user_row.try_get("", "id").unwrap();
    let session_id = Uuid::now_v7();
    let result_id = Uuid::now_v7();
    ctx.db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO assessment_sessions (id, user_id, assessment_type_id, instrument_version, status) VALUES ($1,$2,$3,'v1.0','completed')",
            [session_id.into(), user_id.into(), type_id.into()],
        ))
        .await
        .unwrap();
    ctx.db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO career_results (id, session_id, user_id, summary_text, dimension_scores, career_roadmap) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb)",
            [
                result_id.into(),
                session_id.into(),
                user_id.into(),
                "Kekuatan utama Anda adalah Investigatif dan Realistik.".into(),
                json!([{ "dimension_code": "I", "dimension_name": "Investigatif", "percentage": 90.0 }]).to_string().into(),
                json!({ "disclaimer": "indikatif, bukan keputusan mutlak" }).to_string().into(),
            ],
        ))
        .await
        .unwrap();

    // Privasi hasil asesmen
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/ai/career/interpret",
        Some(&other),
        Some(json!({ "result_id": result_id })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, result) = call(
        &router,
        "POST",
        "/api/v1/ai/career/interpret",
        Some(&student),
        Some(json!({ "result_id": result_id })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "career helper: {result}");
    assert!(result["data"]["narrative"].as_str().unwrap().contains("Investigatif"));
    assert!(result["data"]["disclaimer"].as_str().unwrap().contains("Bukan Keputusan Final"));

    let (status, advisor_result) = call(
        &router,
        "POST",
        "/api/v1/ai/career/interpret",
        Some(&advisor),
        Some(json!({ "result_id": result_id })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "advisor access: {advisor_result}");

    // Content Assistant: hanya editor/course manager/admin
    let source = "Siswa Nadia Kusuma dari SMAN 1 Nusantara Bandung menulis artikel tentang AI. Email nadia@sekolah.sch.id.";
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/ai/content/assist",
        Some(&student),
        Some(json!({ "kind": "summarize", "source_text": source })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, invalid) = call(
        &router,
        "POST",
        "/api/v1/ai/content/assist",
        Some(&editor),
        Some(json!({ "kind": "unknown", "source_text": source })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY, "invalid kind: {invalid}");

    let (status, assisted) = call(
        &router,
        "POST",
        "/api/v1/ai/content/assist",
        Some(&editor),
        Some(json!({ "kind": "idea", "source_text": source })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "content assist: {assisted}");
    assert!(assisted["data"]["output"].as_str().unwrap().len() > 20);
    assert!(!assisted["data"]["output"].as_str().unwrap().contains("nadia@sekolah.sch.id"));
    assert!(!assisted["data"]["output"].as_str().unwrap().contains("Nadia Kusuma"));

    let (status, usage) = call(
        &router,
        "GET",
        "/api/v1/ai/usage?limit=20",
        Some(&editor),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let logs = usage["data"].as_array().unwrap();
    assert!(logs.iter().any(|l| l["redacted_prompt"].as_str().unwrap_or("").contains("[EMAIL]")));
}
