use axum::{
    Router,
    body::Body,
    http::{Request, StatusCode, header},
};
use genmatika_backend::{
    app::App,
    services::seed_service::{self, DEMO_DEFAULT_PASSWORD, DEMO_USERS_SEED},
};
use http_body_util::BodyExt;
use loco_rs::{
    boot::{StartMode, create_app},
    environment::Environment,
};
use migration::Migrator;
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use serde_json::{Value, json};
use tower::ServiceExt;

async fn boot_test_app() -> (Router, sea_orm::DatabaseConnection) {
    let env = Environment::Test;
    let config = env.load().expect("load config/test.yaml");
    let boot = create_app::<App, Migrator>(StartMode::ServerOnly, &env, config)
        .await
        .expect("boot test app");
    let db = boot.app_context.db.clone();
    let router = boot.router.expect("router");
    (router, db)
}

async fn read_json(body: Body) -> Value {
    let bytes = BodyExt::collect(body).await.unwrap().to_bytes();
    serde_json::from_slice(&bytes)
        .unwrap_or_else(|_| json!({ "_raw": String::from_utf8_lossy(&bytes) }))
}

#[tokio::test]
async fn test_demo_seed_idempotent_when_schools_exist_and_login_succeeds() {
    let (router, db) = boot_test_app().await;

    // 1. Seed pertama (memastikan tabel schools & user demo terisi)
    seed_service::seed_demo_data(&db)
        .await
        .expect("initial seed_demo_data");

    let schools_cnt: i64 = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM schools".to_string(),
        ))
        .await
        .expect("count schools")
        .expect("schools count row")
        .try_get("", "cnt")
        .expect("cnt value");
    assert!(schools_cnt > 0, "schools harus terisi sebelum uji idempotensi");

    // 2. Seed kedua saat schools sudah terisi (regresi bug early-return)
    seed_service::seed_demo_data(&db)
        .await
        .expect("second seed_demo_data");

    // 3. Pastikan seluruh akun demo ada, aktif, memiliki password hash & role yang tepat
    for (_name, email, expected_role, _status) in DEMO_USERS_SEED {
        let user_row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id, status, password_hash FROM users WHERE email = $1 AND deleted_at IS NULL",
                [(*email).into()],
            ))
            .await
            .expect("query demo user")
            .unwrap_or_else(|| panic!("demo user {email} harus ada"));

        let user_id: uuid::Uuid = user_row.try_get("", "id").unwrap();
        let status: String = user_row.try_get("", "status").unwrap();
        let hash: Option<String> = user_row.try_get("", "password_hash").unwrap();

        assert_eq!(status, "active", "status {email} harus active");
        assert!(
            hash.as_deref().is_some_and(|h| !h.is_empty()),
            "password_hash {email} tidak boleh kosong"
        );

        let role_row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT r.code
                FROM user_roles ur
                INNER JOIN roles r ON r.id = ur.role_id
                WHERE ur.user_id = $1 AND r.code = $2
                "#,
                [user_id.into(), (*expected_role).into()],
            ))
            .await
            .expect("query user role");
        assert!(
            role_row.is_some(),
            "demo user {email} harus memiliki peran {expected_role}"
        );
    }

    // 4. Pastikan login POST /api/v1/auth/login berhasil untuk semua akun showcase di /login
    for email in [
        "admin@genmatika.id",
        "admin.sman1@genmatika.id",
        "admin.smk2@genmatika.id",
        "siswa@genmatika.id",
    ] {
        let req = Request::builder()
            .method("POST")
            .uri("/api/v1/auth/login")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(
                json!({ "email": email, "password": DEMO_DEFAULT_PASSWORD }).to_string(),
            ))
            .unwrap();
        let res = router.clone().oneshot(req).await.unwrap();
        assert_eq!(res.status(), StatusCode::OK, "login gagal untuk {email}");
        let body = read_json(res.into_body()).await;
        assert_eq!(body["data"]["user"]["email"], email);
        assert!(body["data"]["access_token"].as_str().is_some());
    }
}
