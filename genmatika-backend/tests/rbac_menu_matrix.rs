use axum::{
    Router,
    body::Body,
    http::{Request, StatusCode, header},
};
use genmatika_backend::{
    app::App,
    middlewares::AuthUser,
    services::{
        rbac_service::{CrudAction, check_menu_permission},
        seed_service,
    },
};
use http_body_util::BodyExt;
use loco_rs::{
    app::AppContext,
    boot::{StartMode, create_app},
    environment::Environment,
};
use migration::Migrator;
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
async fn test_rbac_menu_database_and_role_matrix_crud() {
    let (ctx, router) = boot_app().await;
    let admin_token = login_as(&router, "admin@genmatika.id").await;
    let student_token = login_as(&router, "siswa@genmatika.id").await;

    // 1. Siswa tidak boleh mengakses manajemen RBAC
    let (status, _) = call(&router, "GET", "/api/v1/rbac/matrix", Some(&student_token), None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = call(&router, "GET", "/api/v1/rbac/menus", Some(&student_token), None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // 2. Super admin mendapat seluruh menu aktif dengan izin CRUD penuh
    let (status, admin_menus) =
        call(&router, "GET", "/api/v1/rbac/my-menus", Some(&admin_token), None).await;
    assert_eq!(status, StatusCode::OK, "admin menus: {admin_menus}");
    let admin_list = admin_menus["data"].as_array().unwrap();
    assert!(admin_list.len() >= 13, "minimal 13 menu bawaan tersimpan di DB");
    let rbac_menu = admin_list.iter().find(|m| m["code"] == "rbac").unwrap();
    assert_eq!(rbac_menu["can_create"], true);
    assert_eq!(rbac_menu["can_read"], true);
    assert_eq!(rbac_menu["can_update"], true);
    assert_eq!(rbac_menu["can_delete"], true);

    // 3. Siswa hanya mendapat menu yang dipetakan untuk student (tanpa rbac/users/schools)
    let (status, student_menus) =
        call(&router, "GET", "/api/v1/rbac/my-menus", Some(&student_token), None).await;
    assert_eq!(status, StatusCode::OK);
    let student_list = student_menus["data"].as_array().unwrap();
    assert!(student_list.iter().any(|m| m["code"] == "dashboard"));
    assert!(!student_list.iter().any(|m| m["code"] == "rbac"));
    assert!(!student_list.iter().any(|m| m["code"] == "users"));

    // 4. Super admin membuat menu baru di database & peran kustom
    let suffix = &Uuid::new_v4().simple().to_string()[..8];
    let menu_code = format!("audit_{suffix}");
    let (status, created_menu) = call(
        &router,
        "POST",
        "/api/v1/rbac/menus",
        Some(&admin_token),
        Some(json!({
            "code": menu_code,
            "label": "Audit Kepatuhan",
            "href": "/audit",
            "icon": "ShieldCheck",
            "group_name": "ORGANISASI & DATA",
            "badge": "NEW",
            "sort_order": 99,
            "is_external": false,
            "is_active": true
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "create menu: {created_menu}");
    let menu_id = created_menu["data"]["id"].as_str().unwrap().to_string();

    // Update menu
    let (status, updated_menu) = call(
        &router,
        "PUT",
        &format!("/api/v1/rbac/menus/{menu_id}"),
        Some(&admin_token),
        Some(json!({
            "code": menu_code,
            "label": "Audit Kepatuhan Updated",
            "href": "/audit",
            "icon": "ShieldCheck",
            "group_name": "ORGANISASI & DATA",
            "badge": null,
            "sort_order": 98,
            "is_external": false,
            "is_active": true
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "update menu: {updated_menu}");
    assert_eq!(updated_menu["data"]["label"], "Audit Kepatuhan Updated");

    // Create custom role
    let role_code = format!("auditor_{suffix}");
    let (status, created_role) = call(
        &router,
        "POST",
        "/api/v1/rbac/roles",
        Some(&admin_token),
        Some(json!({
            "code": role_code,
            "name": "Auditor Internal",
            "description": "Peran kustom untuk audit kepatuhan"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "create role: {created_role}");
    let role_id = created_role["data"]["id"].as_str().unwrap().to_string();

    // 5. Atur matrix CRUD untuk peran kustom: Create=true, Read=true, Update=false, Delete=false
    let (status, matrix_res) = call(
        &router,
        "PUT",
        &format!("/api/v1/rbac/roles/{role_id}/matrix"),
        Some(&admin_token),
        Some(json!({
            "permissions": [{
                "menu_id": menu_id,
                "can_create": true,
                "can_read": true,
                "can_update": false,
                "can_delete": false
            }]
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "update matrix: {matrix_res}");

    // Registrasi user baru, lalu assign peran kustom
    let user_email = format!("auditor.{suffix}@rbac.test");
    let (status, reg) = call(
        &router,
        "POST",
        "/api/v1/auth/register",
        None,
        Some(json!({
            "full_name": "Auditor Uji",
            "email": user_email,
            "password": "password123",
            "accept_privacy_policy": true,
            "role": "student"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "register: {reg}");
    let user_id_str = reg["data"]["user"]["id"].as_str().unwrap().to_string();
    let user_id = Uuid::parse_str(&user_id_str).unwrap();
    let user_token = reg["data"]["access_token"].as_str().unwrap().to_string();

    let (status, assigned) = call(
        &router,
        "PUT",
        &format!("/api/v1/users/{user_id}/roles"),
        Some(&admin_token),
        Some(json!({ "role_codes": [role_code] })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "assign role: {assigned}");

    // 6. Verifikasi menu user & helper check_menu_permission sesuai matrix CRUD
    let (status, user_menus) =
        call(&router, "GET", "/api/v1/rbac/my-menus", Some(&user_token), None).await;
    assert_eq!(status, StatusCode::OK, "user menus: {user_menus}");
    let user_list = user_menus["data"].as_array().unwrap();
    assert_eq!(user_list.len(), 1);
    assert_eq!(user_list[0]["code"], menu_code);
    assert_eq!(user_list[0]["can_create"], true);
    assert_eq!(user_list[0]["can_read"], true);
    assert_eq!(user_list[0]["can_update"], false);
    assert_eq!(user_list[0]["can_delete"], false);

    let auth_user = AuthUser {
        user_id,
        full_name: "Auditor Uji".to_string(),
        email: user_email,
        roles: vec![role_code.clone()],
        permissions: vec![],
    };
    assert!(check_menu_permission(&ctx.db, &auth_user, &menu_code, CrudAction::Create).await.unwrap());
    assert!(check_menu_permission(&ctx.db, &auth_user, &menu_code, CrudAction::Read).await.unwrap());
    assert!(!check_menu_permission(&ctx.db, &auth_user, &menu_code, CrudAction::Update).await.unwrap());
    assert!(!check_menu_permission(&ctx.db, &auth_user, &menu_code, CrudAction::Delete).await.unwrap());

    // 7. Cleanup menu & peran kustom
    let (status, _) = call(
        &router,
        "DELETE",
        &format!("/api/v1/rbac/menus/{menu_id}"),
        Some(&admin_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (status, _) = call(
        &router,
        "DELETE",
        &format!("/api/v1/rbac/roles/{role_id}"),
        Some(&admin_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
}
