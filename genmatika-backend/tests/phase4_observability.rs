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
use serde_json::{Value, json};
use tower::ServiceExt;

async fn boot_app() -> Router {
    let env = Environment::Test;
    let config = env.load().expect("load config/test.yaml");
    let boot = create_app::<App, Migrator>(StartMode::ServerOnly, &env, config)
        .await
        .expect("boot test app");
    seed_service::seed_demo_data(&boot.app_context.db)
        .await
        .expect("seed demo data");
    boot.router.expect("router")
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
async fn test_phase4_observability_and_ai_endpoint_hardening() {
    let router = boot_app().await;
    let student = login_as(&router, "siswa@genmatika.id").await;
    let admin = login_as(&router, "admin@genmatika.id").await;

    // Health & readiness publik
    let (status, health) = call(&router, "GET", "/api/v1/health/ready", None, None).await;
    assert_eq!(status, StatusCode::OK, "ready: {health}");
    assert_eq!(health["data"]["database"], "connected");

    // Endpoint AI wajib autentikasi
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/ai/chat",
        None,
        Some(json!({ "message": "tanpa token" })),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    // Metrik hanya admin
    let (status, _) = call(&router, "GET", "/api/v1/metrics", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, _) = call(&router, "GET", "/api/v1/metrics", Some(&student), None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, before) = call(&router, "GET", "/api/v1/metrics", Some(&admin), None).await;
    assert_eq!(status, StatusCode::OK, "metrics: {before}");
    assert!(before["data"]["ai_provider"].as_str().unwrap().len() > 0);
    assert!(before["data"]["uptime_seconds"].as_u64().unwrap() < 600);

    // Aktivitas AI tercatat sebagai metrik
    let (status, chat) = call(
        &router,
        "POST",
        "/api/v1/ai/chat",
        Some(&student),
        Some(json!({ "message": "Jelaskan AI literacy untuk siswa" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "chat: {chat}");

    let (status, after) = call(&router, "GET", "/api/v1/metrics", Some(&admin), None).await;
    assert_eq!(status, StatusCode::OK);
    assert!(
        after["data"]["ai_requests"].as_i64().unwrap()
            > before["data"]["ai_requests"].as_i64().unwrap()
    );
    assert!(after["data"]["ai_total_tokens"].as_i64().unwrap() > 0);
    assert!(
        after["data"]["ai_errors"].as_i64().unwrap()
            >= before["data"]["ai_errors"].as_i64().unwrap()
    );
    assert!(!after["data"]["by_provider"].as_array().unwrap().is_empty());

    // Endpoint scrape Prometheus
    let (status, prom) = call(&router, "GET", "/api/v1/metrics/prometheus", None, None).await;
    assert_eq!(status, StatusCode::OK, "prometheus: {prom}");
    let raw = prom["_raw"].as_str().unwrap_or("");
    assert!(raw.contains("# TYPE genmatika_up gauge"), "prom body: {raw}");
    assert!(raw.contains("genmatika_up 1"), "prom body: {raw}");
    assert!(raw.contains("genmatika_ai_requests "), "prom body: {raw}");
    assert!(raw.contains("genmatika_ai_tokens "), "prom body: {raw}");
}
