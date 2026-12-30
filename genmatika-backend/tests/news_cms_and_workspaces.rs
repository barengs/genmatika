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
use uuid::Uuid;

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
async fn test_three_workspaces_and_news_cms_crud() {
    let router = boot_app().await;
    let admin = login_as(&router, "admin@genmatika.id").await;
    let school_admin = login_as(&router, "admin.sman1@genmatika.id").await;
    let student = login_as(&router, "siswa@genmatika.id").await;

    // 1. Cek pemisahan workspace menu untuk 3 persona
    let (s1, admin_ws) = call(&router, "GET", "/api/v1/rbac/my-menus?workspace=admin", Some(&admin), None).await;
    assert_eq!(s1, StatusCode::OK);
    assert!(admin_ws["data"].as_array().unwrap().iter().all(|m| m["workspace"] == "admin"));

    let (s2, school_menus) = call(&router, "GET", "/api/v1/rbac/my-menus", Some(&school_admin), None).await;
    assert_eq!(s2, StatusCode::OK);
    let school_list = school_menus["data"].as_array().unwrap();
    assert!(school_list.iter().any(|m| m["workspace"] == "school"));
    assert!(!school_list.iter().any(|m| m["workspace"] == "admin"));

    let (s3, student_menus) = call(&router, "GET", "/api/v1/rbac/my-menus", Some(&student), None).await;
    assert_eq!(s3, StatusCode::OK);
    let student_list = student_menus["data"].as_array().unwrap();
    assert!(student_list.iter().any(|m| m["workspace"] == "portal"));
    assert!(!student_list.iter().any(|m| m["workspace"] == "admin"));

    // 2. CMS News: CRUD kategori berita
    let suffix = &Uuid::new_v4().simple().to_string()[..8];
    let cat_slug = format!("riset-ai-{suffix}");
    let (sc, cat_res) = call(
        &router,
        "POST",
        "/api/v1/news/categories",
        Some(&admin),
        Some(json!({
            "name": format!("Riset AI {suffix}"),
            "slug": cat_slug,
            "description": "Kategori riset AI siswa"
        })),
    )
    .await;
    assert_eq!(sc, StatusCode::CREATED, "create category: {cat_res}");
    let cat_id = cat_res["data"]["id"].as_str().unwrap().to_string();

    let (su, cat_upd) = call(
        &router,
        "PUT",
        &format!("/api/v1/news/categories/{cat_id}"),
        Some(&admin),
        Some(json!({
            "name": format!("Riset & Inovasi AI {suffix}"),
            "slug": cat_slug,
            "description": "Deskripsi baru"
        })),
    )
    .await;
    assert_eq!(su, StatusCode::OK, "update category: {cat_upd}");

    // Siswa tidak boleh membuat kategori CMS
    let (sf, _) = call(
        &router,
        "POST",
        "/api/v1/news/categories",
        Some(&student),
        Some(json!({ "name": "Ilegal" })),
    )
    .await;
    assert_eq!(sf, StatusCode::FORBIDDEN);

    // 3. CMS News: Buat artikel draft -> edit judul, slug, dan publikasikan -> hapus
    let custom_slug = format!("panduan-cms-berita-{suffix}");
    let (sa, art_res) = call(
        &router,
        "POST",
        "/api/v1/news",
        Some(&admin),
        Some(json!({
            "title": "Draf Panduan CMS Berita GENMATIKA",
            "slug": custom_slug,
            "category_id": cat_id,
            "excerpt": "Ringkasan uji CMS berita.",
            "content": "Konten lengkap untuk pengujian CMS berita GENMATIKA dengan slug kustom dan status draf.",
            "status": "draft",
            "tags": ["CMS", "Berita"]
        })),
    )
    .await;
    assert_eq!(sa, StatusCode::CREATED, "create article: {art_res}");
    let art_id = art_res["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(art_res["data"]["slug"], custom_slug);
    assert_eq!(art_res["data"]["status"], "draft");

    let updated_slug = format!("panduan-cms-resmi-{suffix}");
    let (sua, art_upd) = call(
        &router,
        "PUT",
        &format!("/api/v1/news/articles/{art_id}"),
        Some(&admin),
        Some(json!({
            "title": "Panduan Resmi CMS Berita GENMATIKA",
            "slug": updated_slug,
            "category_id": cat_id,
            "excerpt": "Ringkasan diperbarui.",
            "content": "Konten resmi yang telah diperbarui dan dipublikasikan melalui halaman CMS berita.",
            "status": "published",
            "tags": ["CMS", "Publikasi"]
        })),
    )
    .await;
    assert_eq!(sua, StatusCode::OK, "update article: {art_upd}");
    assert_eq!(art_upd["data"]["slug"], updated_slug);
    assert_eq!(art_upd["data"]["status"], "published");

    // 3b. Cek GET artikel by ID & daftar tags
    let (sget, art_by_id) = call(
        &router,
        "GET",
        &format!("/api/v1/news/articles/{art_id}"),
        Some(&admin),
        None,
    )
    .await;
    assert_eq!(sget, StatusCode::OK, "get article by id: {art_by_id}");
    assert_eq!(art_by_id["data"]["slug"], updated_slug);

    let (stags, tags_res) = call(&router, "GET", "/api/v1/news/tags", None, None).await;
    assert_eq!(stags, StatusCode::OK, "list tags: {tags_res}");
    assert!(tags_res["data"].as_array().unwrap().iter().any(|t| t["name"] == "CMS"));

    // 3c. Upload thumbnail PNG -> backend konversi & simpan sebagai WebP -> layani sebagai image/webp
    let mut png_bytes = Vec::new();
    {
        use image::{ImageFormat, RgbImage};
        let img = RgbImage::from_pixel(16, 16, image::Rgb([11, 40, 87]));
        let mut cursor = std::io::Cursor::new(&mut png_bytes);
        img.write_to(&mut cursor, ImageFormat::Png).unwrap();
    }
    let boundary = "----genmatika-test-boundary";
    let mut mp_body = Vec::new();
    mp_body.extend_from_slice(
        format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"sample.png\"\r\nContent-Type: image/png\r\n\r\n"
        )
        .as_bytes(),
    );
    mp_body.extend_from_slice(&png_bytes);
    mp_body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());

    let upload_req = Request::builder()
        .method("POST")
        .uri("/api/v1/news/upload-thumbnail")
        .header(header::AUTHORIZATION, format!("Bearer {admin}"))
        .header(
            header::CONTENT_TYPE,
            format!("multipart/form-data; boundary={boundary}"),
        )
        .body(Body::from(mp_body))
        .unwrap();
    let upload_res = router.clone().oneshot(upload_req).await.unwrap();
    assert_eq!(upload_res.status(), StatusCode::CREATED);
    let upload_bytes = BodyExt::collect(upload_res.into_body()).await.unwrap().to_bytes();
    let upload_json: Value = serde_json::from_slice(&upload_bytes).unwrap();
    assert_eq!(upload_json["data"]["format"], "webp");
    let thumb_url = upload_json["data"]["url"].as_str().unwrap().to_string();
    let thumb_filename = upload_json["data"]["filename"].as_str().unwrap().to_string();
    assert!(thumb_url.ends_with(".webp"));

    let serve_req = Request::builder()
        .method("GET")
        .uri(&thumb_url)
        .body(Body::empty())
        .unwrap();
    let serve_res = router.clone().oneshot(serve_req).await.unwrap();
    assert_eq!(serve_res.status(), StatusCode::OK);
    assert_eq!(
        serve_res.headers().get(header::CONTENT_TYPE).unwrap(),
        "image/webp"
    );
    let served_bytes = BodyExt::collect(serve_res.into_body()).await.unwrap().to_bytes();
    assert!(served_bytes.starts_with(b"RIFF"), "output must be valid WebP RIFF header");

    // 3d. Update dengan konten HTML + entity dan excerpt kosong + thumbnail WebP
    let (suh, art_html_upd) = call(
        &router,
        "PUT",
        &format!("/api/v1/news/articles/{art_id}"),
        Some(&admin),
        Some(json!({
            "title": "Panduan Resmi CMS Berita GENMATIKA",
            "slug": updated_slug,
            "category_id": cat_id,
            "excerpt": "",
            "content": "<h2>Panduan&nbsp;CMS</h2><p>Belajar AI &amp; TIK melalui editor berita modern GENMATIKA.</p>",
            "thumbnail_url": thumb_url,
            "status": "published",
            "tags": ["CMS", "Publikasi"]
        })),
    )
    .await;
    assert_eq!(suh, StatusCode::OK, "update article with html: {art_html_upd}");
    let excerpt_out = art_html_upd["data"]["excerpt"].as_str().unwrap();
    assert!(!excerpt_out.contains('<') && !excerpt_out.contains('>'), "excerpt must strip HTML tags: {excerpt_out}");
    assert!(excerpt_out.contains("Panduan CMS"), "excerpt must decode &nbsp;: {excerpt_out}");
    assert!(excerpt_out.contains("AI & TIK"), "excerpt must decode &amp;: {excerpt_out}");
    assert_eq!(art_html_upd["data"]["thumbnail_url"], thumb_url);

    // Komentar oleh siswa lalu moderasi oleh admin
    let (sk, kom) = call(
        &router,
        "POST",
        &format!("/api/v1/news/{art_id}/comments"),
        Some(&student),
        Some(json!({ "body": "Artikel CMS ini sangat informatif!" })),
    )
    .await;
    assert_eq!(sk, StatusCode::CREATED, "comment: {kom}");
    let comment_id = kom["data"]["id"].as_str().unwrap().to_string();

    let (sm, moderated) = call(
        &router,
        "PUT",
        &format!("/api/v1/news/comments/{comment_id}"),
        Some(&admin),
        Some(json!({ "status": "hidden" })),
    )
    .await;
    assert_eq!(sm, StatusCode::OK, "moderate: {moderated}");
    assert_eq!(moderated["data"]["status"], "hidden");

    // Cleanup komentar, artikel, kategori, dan file thumbnail WebP pengujian
    let (sd1, _) = call(&router, "DELETE", &format!("/api/v1/news/comments/{comment_id}"), Some(&admin), None).await;
    assert_eq!(sd1, StatusCode::OK);
    let (sd2, _) = call(&router, "DELETE", &format!("/api/v1/news/articles/{art_id}"), Some(&admin), None).await;
    assert_eq!(sd2, StatusCode::OK);
    let (sd3, _) = call(&router, "DELETE", &format!("/api/v1/news/categories/{cat_id}"), Some(&admin), None).await;
    assert_eq!(sd3, StatusCode::OK);
    let upload_path = std::path::PathBuf::from(
        std::env::var("GENMATIKA_UPLOAD_DIR").unwrap_or_else(|_| "uploads".to_string()),
    )
    .join("news")
    .join(&thumb_filename);
    let _ = std::fs::remove_file(&upload_path);
}
