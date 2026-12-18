use axum::{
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

async fn read_json(body: Body) -> Value {
    let bytes = body.collect().await.unwrap().to_bytes();
    serde_json::from_slice(&bytes).unwrap()
}

#[tokio::test]
async fn test_auth_and_multi_school_scope_isolation() {
    let env = Environment::Test;
    let config = env.load().expect("load config/test.yaml");
    let boot = create_app::<App, Migrator>(StartMode::ServerOnly, &env, config)
        .await
        .expect("boot test app");

    let db = &boot.app_context.db;
    seed_service::seed_demo_data(db)
        .await
        .expect("seed demo data");

    let router = boot.router.expect("router");

    // 1. Login as School Admin A (SMAN 1 Nusantara Bandung)
    let login_req = Request::builder()
        .method("POST")
        .uri("/api/v1/auth/login")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            json!({
                "email": "admin.sman1@genmatika.id",
                "password": "password123"
            })
            .to_string(),
        ))
        .unwrap();

    let login_res = router.clone().oneshot(login_req).await.unwrap();
    assert_eq!(login_res.status(), StatusCode::OK);
    let login_json = read_json(login_res.into_body()).await;
    let token_school_a = login_json["data"]["access_token"]
        .as_str()
        .expect("access_token")
        .to_string();

    // Lookup School A (SMAN 1) and School B (SMK Telkom)
    let school_a_id: Uuid = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM schools WHERE npsn = '20219271'".to_string(),
        ))
        .await
        .unwrap()
        .unwrap()
        .try_get("", "id")
        .unwrap();

    let school_b_id: Uuid = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM schools WHERE npsn = '20107241'".to_string(),
        ))
        .await
        .unwrap()
        .unwrap()
        .try_get("", "id")
        .unwrap();

    // 2. School Admin A CAN access School A students -> 200 OK
    let req_own = Request::builder()
        .method("GET")
        .uri(format!("/api/v1/schools/{school_a_id}/students"))
        .header(header::AUTHORIZATION, format!("Bearer {token_school_a}"))
        .body(Body::empty())
        .unwrap();
    let res_own = router.clone().oneshot(req_own).await.unwrap();
    assert_eq!(res_own.status(), StatusCode::OK);

    // 3. School Admin A CANNOT access School B students -> 403 FORBIDDEN_SCHOOL_SCOPE
    let req_cross = Request::builder()
        .method("GET")
        .uri(format!("/api/v1/schools/{school_b_id}/students"))
        .header(header::AUTHORIZATION, format!("Bearer {token_school_a}"))
        .body(Body::empty())
        .unwrap();
    let res_cross = router.clone().oneshot(req_cross).await.unwrap();
    assert_eq!(res_cross.status(), StatusCode::FORBIDDEN);
    let cross_json = read_json(res_cross.into_body()).await;
    assert_eq!(cross_json["error_code"], "FORBIDDEN_SCHOOL_SCOPE");

    // 4. School Admin A list_schools ONLY sees School A (count == 1)
    let req_list = Request::builder()
        .method("GET")
        .uri("/api/v1/schools")
        .header(header::AUTHORIZATION, format!("Bearer {token_school_a}"))
        .body(Body::empty())
        .unwrap();
    let res_list = router.clone().oneshot(req_list).await.unwrap();
    assert_eq!(res_list.status(), StatusCode::OK);
    let list_json = read_json(res_list.into_body()).await;
    assert_eq!(list_json["data"].as_array().unwrap().len(), 1);
    assert_eq!(list_json["data"][0]["id"], school_a_id.to_string());

    // 5. Super Admin CAN access School B students -> 200 OK
    let super_login = Request::builder()
        .method("POST")
        .uri("/api/v1/auth/login")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            json!({
                "email": "admin@genmatika.id",
                "password": "password123"
            })
            .to_string(),
        ))
        .unwrap();
    let super_res = router.clone().oneshot(super_login).await.unwrap();
    assert_eq!(super_res.status(), StatusCode::OK);
    let super_token = read_json(super_res.into_body()).await["data"]["access_token"]
        .as_str()
        .unwrap()
        .to_string();

    let req_super = Request::builder()
        .method("GET")
        .uri(format!("/api/v1/schools/{school_b_id}/students"))
        .header(header::AUTHORIZATION, format!("Bearer {super_token}"))
        .body(Body::empty())
        .unwrap();
    let res_super = router.clone().oneshot(req_super).await.unwrap();
    assert_eq!(res_super.status(), StatusCode::OK);
}
