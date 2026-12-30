use axum::{
    Router,
    body::Body,
    http::{HeaderValue, Request, StatusCode, header},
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

fn extract_cookie_pair(headers: &axum::http::HeaderMap, name: &str) -> Option<String> {
    let prefix = format!("{name}=");
    headers
        .get_all(header::SET_COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .find_map(|raw| {
            let pair = raw.split(';').next()?.trim();
            pair.starts_with(&prefix).then(|| pair.to_string())
        })
}

async fn read_json(body: Body) -> Value {
    let bytes = BodyExt::collect(body).await.unwrap().to_bytes();
    serde_json::from_slice(&bytes)
        .unwrap_or_else(|_| json!({ "_raw": String::from_utf8_lossy(&bytes) }))
}

#[tokio::test]
async fn test_auth_refresh_and_stale_bearer_cookie_fallback() {
    let router = boot_app().await;

    // 1. Login returns access & refresh HttpOnly cookies
    let login_req = Request::builder()
        .method("POST")
        .uri("/api/v1/auth/login")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            json!({ "email": "admin@genmatika.id", "password": "password123" }).to_string(),
        ))
        .unwrap();
    let login_res = router.clone().oneshot(login_req).await.unwrap();
    assert_eq!(login_res.status(), StatusCode::OK);
    let access_cookie = extract_cookie_pair(login_res.headers(), "genmatika_access_token")
        .expect("access cookie must be set");
    let refresh_cookie = extract_cookie_pair(login_res.headers(), "genmatika_refresh_token")
        .expect("refresh cookie must be set");
    let _login_json = read_json(login_res.into_body()).await;

    // 2. Refresh endpoint without cookie returns 401
    let no_cookie_req = Request::builder()
        .method("POST")
        .uri("/api/v1/auth/refresh")
        .body(Body::empty())
        .unwrap();
    let no_cookie_res = router.clone().oneshot(no_cookie_req).await.unwrap();
    assert_eq!(no_cookie_res.status(), StatusCode::UNAUTHORIZED);

    // 3. Refresh endpoint with valid refresh cookie returns 200 and fresh tokens/cookies
    let refresh_req = Request::builder()
        .method("POST")
        .uri("/api/v1/auth/refresh")
        .header(
            header::COOKIE,
            HeaderValue::from_str(&refresh_cookie).unwrap(),
        )
        .body(Body::empty())
        .unwrap();
    let refresh_res = router.clone().oneshot(refresh_req).await.unwrap();
    assert_eq!(refresh_res.status(), StatusCode::OK);
    let refreshed_access_cookie =
        extract_cookie_pair(refresh_res.headers(), "genmatika_access_token")
            .expect("refreshed access cookie must be set");
    let refreshed_json = read_json(refresh_res.into_body()).await;
    assert!(refreshed_json["data"]["access_token"].as_str().is_some());

    // 4. Stale/invalid Bearer header falls back to valid access cookie on GET /api/v1/auth/me
    let fallback_req = Request::builder()
        .method("GET")
        .uri("/api/v1/auth/me")
        .header(header::AUTHORIZATION, "Bearer invalid.stale.token")
        .header(
            header::COOKIE,
            HeaderValue::from_str(&refreshed_access_cookie).unwrap(),
        )
        .body(Body::empty())
        .unwrap();
    let fallback_res = router.clone().oneshot(fallback_req).await.unwrap();
    assert_eq!(fallback_res.status(), StatusCode::OK);
    let me_json = read_json(fallback_res.into_body()).await;
    assert_eq!(me_json["data"]["email"], "admin@genmatika.id");

    // 5. Original valid cookie alone also works
    let cookie_only_req = Request::builder()
        .method("GET")
        .uri("/api/v1/auth/me")
        .header(
            header::COOKIE,
            HeaderValue::from_str(&access_cookie).unwrap(),
        )
        .body(Body::empty())
        .unwrap();
    let cookie_only_res = router.clone().oneshot(cookie_only_req).await.unwrap();
    assert_eq!(cookie_only_res.status(), StatusCode::OK);
}
