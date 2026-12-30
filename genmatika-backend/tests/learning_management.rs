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
async fn test_learning_full_crud_and_course_manager_upload() {
    let (router, db) = boot_app().await;
    let admin = login_as(&router, "admin@genmatika.id").await;
    let student = login_as(&router, "siswa@genmatika.id").await;
    let suffix = &Uuid::new_v4().simple().to_string()[..8];

    // Create a temporary course_manager user and re-login to get role claim in JWT
    let cm_email = format!("cm.{suffix}@genmatika.id");
    let (reg_status, reg_body) = call(
        &router,
        "POST",
        "/api/v1/auth/register",
        None,
        Some(json!({
            "full_name": "Manajer Kurikulum Uji",
            "email": cm_email,
            "password": "password123",
            "accept_privacy_policy": true
        })),
    )
    .await;
    assert_eq!(reg_status, StatusCode::CREATED, "register cm: {reg_body}");
    let cm_id = Uuid::parse_str(reg_body["data"]["user"]["id"].as_str().unwrap()).unwrap();
    let role_row = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM roles WHERE code = 'course_manager'".to_string(),
        ))
        .await
        .unwrap()
        .expect("course_manager role must exist");
    let role_id: Uuid = role_row.try_get("", "id").unwrap();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "DELETE FROM user_roles WHERE user_id = $1",
        [cm_id.into()],
    ))
    .await
    .unwrap();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)",
        [cm_id.into(), role_id.into()],
    ))
    .await
    .unwrap();
    let cm_token = login_as(&router, &cm_email).await;

    // 1. course_manager can upload WebP inline image via /api/v1/news/upload-thumbnail
    let mut png_bytes = Vec::new();
    {
        use image::{ImageFormat, RgbImage};
        let img = RgbImage::from_pixel(16, 16, image::Rgb([22, 136, 212]));
        let mut cursor = std::io::Cursor::new(&mut png_bytes);
        img.write_to(&mut cursor, ImageFormat::Png).unwrap();
    }
    let boundary = "----genmatika-lms-boundary";
    let mut mp_body = Vec::new();
    mp_body.extend_from_slice(
        format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"lesson-diagram.png\"\r\nContent-Type: image/png\r\n\r\n"
        )
        .as_bytes(),
    );
    mp_body.extend_from_slice(&png_bytes);
    mp_body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
    let upload_res = router
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/news/upload-thumbnail")
                .header(header::AUTHORIZATION, format!("Bearer {cm_token}"))
                .header(
                    header::CONTENT_TYPE,
                    format!("multipart/form-data; boundary={boundary}"),
                )
                .body(Body::from(mp_body))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(upload_res.status(), StatusCode::CREATED);
    let upload_bytes = BodyExt::collect(upload_res.into_body()).await.unwrap().to_bytes();
    let upload_json: Value = serde_json::from_slice(&upload_bytes).unwrap();
    let img_url = upload_json["data"]["url"].as_str().unwrap().to_string();
    let img_filename = upload_json["data"]["filename"].as_str().unwrap().to_string();
    assert!(img_url.ends_with(".webp"));

    // 2. Create draft course -> hidden from student, visible to course_manager
    let (sc, created_course) = call(
        &router,
        "POST",
        "/api/v1/courses",
        Some(&cm_token),
        Some(json!({
            "title": format!("Course Draft Uji {suffix}"),
            "description": "Deskripsi awal course uji.",
            "level": "intermediate",
            "duration_hours": 12,
            "passing_score": 80.0,
            "status": "draft"
        })),
    )
    .await;
    assert_eq!(sc, StatusCode::CREATED, "create course: {created_course}");
    let course_id = created_course["data"]["id"].as_str().unwrap().to_string();
    let course_slug = created_course["data"]["slug"].as_str().unwrap().to_string();
    assert_eq!(created_course["data"]["status"], "draft");

    let (sd_student, _) = call(
        &router,
        "GET",
        &format!("/api/v1/courses/{course_slug}"),
        Some(&student),
        None,
    )
    .await;
    assert_eq!(sd_student, StatusCode::NOT_FOUND, "draft course must be hidden from student");

    let (sl_student, student_list) = call(&router, "GET", "/api/v1/courses?per_page=50", Some(&student), None).await;
    assert_eq!(sl_student, StatusCode::OK);
    assert!(
        !student_list["data"]
            .as_array()
            .unwrap()
            .iter()
            .any(|c| c["id"] == course_id)
    );

    // Duplicate slug conflict check
    let (sdup, _) = call(
        &router,
        "PUT",
        &format!("/api/v1/courses/manage/{course_id}"),
        Some(&cm_token),
        Some(json!({
            "title": format!("Course Draft Uji {suffix}"),
            "slug": "fondasi-ai-literacy",
            "status": "published"
        })),
    )
    .await;
    assert_eq!(sdup, StatusCode::CONFLICT, "duplicate slug must return 409");

    // Update course to published with custom slug
    let new_slug = format!("course-resmi-uji-{suffix}");
    let (su, updated_course) = call(
        &router,
        "PUT",
        &format!("/api/v1/courses/manage/{course_id}"),
        Some(&cm_token),
        Some(json!({
            "title": format!("Course Resmi Uji {suffix}"),
            "slug": new_slug,
            "description": "<p>Deskripsi <strong>terbaru</strong>.</p>",
            "level": "advanced",
            "duration_hours": 16,
            "passing_score": 82.0,
            "status": "published"
        })),
    )
    .await;
    assert_eq!(su, StatusCode::OK, "update course: {updated_course}");
    assert_eq!(updated_course["data"]["slug"], new_slug);
    assert_eq!(updated_course["data"]["status"], "published");

    // 3. Student forbidden from managing course
    let (sf_stu, _) = call(
        &router,
        "PUT",
        &format!("/api/v1/courses/manage/{course_id}"),
        Some(&student),
        Some(json!({ "title": "Hack Course" })),
    )
    .await;
    assert_eq!(sf_stu, StatusCode::FORBIDDEN);

    // 4. Module CRUD
    let (sm_c, mod_res) = call(
        &router,
        "POST",
        &format!("/api/v1/courses/{course_id}/modules"),
        Some(&cm_token),
        Some(json!({ "title": "Modul Awal", "description": "Ket awal", "order_index": 1 })),
    )
    .await;
    assert_eq!(sm_c, StatusCode::CREATED, "create module: {mod_res}");
    let mod_id = mod_res["data"]["id"].as_str().unwrap().to_string();

    let (sm_u, mod_upd) = call(
        &router,
        "PUT",
        &format!("/api/v1/modules/{mod_id}"),
        Some(&cm_token),
        Some(json!({ "title": "Modul Diperbarui", "description": "Ket baru", "order_index": 2 })),
    )
    .await;
    assert_eq!(sm_u, StatusCode::OK, "update module: {mod_upd}");
    assert_eq!(mod_upd["data"]["title"], "Modul Diperbarui");
    assert_eq!(mod_upd["data"]["order_index"], 2);

    // 5. Lesson CRUD with rich HTML + embedded WebP image
    let html_content = format!("<h2>Pengantar</h2><p>Isi materi lengkap.</p><img src=\"{img_url}\" alt=\"Diagram\" />");
    let (sl_c, les_res) = call(
        &router,
        "POST",
        &format!("/api/v1/modules/{mod_id}/lessons"),
        Some(&cm_token),
        Some(json!({
            "title": "Materi Artikel Rich",
            "lesson_type": "article",
            "content_markdown": html_content,
            "duration_minutes": 15,
            "order_index": 1
        })),
    )
    .await;
    assert_eq!(sl_c, StatusCode::CREATED, "create lesson: {les_res}");
    let les_id = les_res["data"]["id"].as_str().unwrap().to_string();

    let (sl_u, les_upd) = call(
        &router,
        "PUT",
        &format!("/api/v1/lessons/{les_id}"),
        Some(&cm_token),
        Some(json!({
            "module_id": mod_id,
            "title": "Materi Artikel Diperbarui",
            "lesson_type": "article",
            "content_markdown": format!("{html_content}<p>Tambahan paragraf.</p>"),
            "duration_minutes": 20,
            "order_index": 1,
            "is_preview": true
        })),
    )
    .await;
    assert_eq!(sl_u, StatusCode::OK, "update lesson: {les_upd}");
    assert_eq!(les_upd["data"]["title"], "Materi Artikel Diperbarui");
    assert_eq!(les_upd["data"]["is_preview"], true);

    // 6. Assignment + Weighted Rubric CRUD
    let (sa_c, asg_res) = call(
        &router,
        "POST",
        &format!("/api/v1/courses/{course_id}/assignments"),
        Some(&cm_token),
        Some(json!({
            "title": "Tugas Proyek Awal",
            "description": "<p>Bangun prototipe AI sederhana.</p>",
            "max_score": 100.0,
            "rubric_name": "Rubrik Awal",
            "rubric_criteria": [
                { "criterion_name": "Konsep", "weight": 60.0, "max_points": 100.0, "description": "Kejelasan ide" },
                { "criterion_name": "Implementasi", "weight": 40.0, "max_points": 100.0, "description": "Kerapian hasil" }
            ]
        })),
    )
    .await;
    assert_eq!(sa_c, StatusCode::CREATED, "create assignment: {asg_res}");
    let asg_id = asg_res["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(asg_res["data"]["rubric_criteria"].as_array().unwrap().len(), 2);

    let (sa_u, asg_upd) = call(
        &router,
        "PUT",
        &format!("/api/v1/assignments/{asg_id}"),
        Some(&cm_token),
        Some(json!({
            "title": "Tugas Proyek Final",
            "description": "<p>Bangun prototipe AI lengkap.</p>",
            "max_score": 100.0,
            "rubric_name": "Rubrik Final v2",
            "rubric_criteria": [
                { "criterion_name": "Konsep", "weight": 40.0, "max_points": 100.0, "description": "Kejelasan" },
                { "criterion_name": "Implementasi", "weight": 60.0, "max_points": 100.0, "description": "Kualitas" }
            ]
        })),
    )
    .await;
    assert_eq!(sa_u, StatusCode::OK, "update assignment: {asg_upd}");
    assert_eq!(asg_upd["data"]["title"], "Tugas Proyek Final");
    assert_eq!(asg_upd["data"]["rubric_name"], "Rubrik Final v2");

    // 7. Quiz CRUD + confirm student cannot read answer keys
    let (sq_c, qz_res) = call(
        &router,
        "POST",
        &format!("/api/v1/courses/{course_id}/quizzes"),
        Some(&cm_token),
        Some(json!({
            "title": "Kuis Dasar AI",
            "description": "Evaluasi pemahaman dasar",
            "passing_score": 70.0,
            "time_limit_minutes": 10,
            "questions": [
                {
                    "question_text": "Apa fungsi utama prompt engineering?",
                    "options": ["Menghapus database", "Mengarahkan output model AI secara terstruktur"],
                    "correct_option_index": 1,
                    "explanation": "Prompt terstruktur menghasilkan respons AI lebih relevan."
                }
            ]
        })),
    )
    .await;
    assert_eq!(sq_c, StatusCode::CREATED, "create quiz: {qz_res}");
    let quiz_id = qz_res["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(qz_res["data"]["questions"][0]["correct_option_index"], 1);

    let (sq_stu_manage, _) = call(
        &router,
        "GET",
        &format!("/api/v1/quizzes/{quiz_id}/manage"),
        Some(&student),
        None,
    )
    .await;
    assert_eq!(sq_stu_manage, StatusCode::FORBIDDEN);

    let (sq_pub, pub_detail) = call(
        &router,
        "GET",
        &format!("/api/v1/courses/{new_slug}"),
        Some(&student),
        None,
    )
    .await;
    assert_eq!(sq_pub, StatusCode::OK);
    assert!(
        pub_detail["data"]["quizzes"][0]["questions"][0]
            .get("correct_option_index")
            .is_none(),
        "public course detail must never leak quiz answer keys"
    );

    let (sq_u, qz_upd) = call(
        &router,
        "PUT",
        &format!("/api/v1/quizzes/{quiz_id}"),
        Some(&cm_token),
        Some(json!({
            "title": "Kuis Dasar AI v2",
            "description": "Evaluasi diperbarui",
            "passing_score": 80.0,
            "time_limit_minutes": 20,
            "questions": [
                {
                    "question_text": "Mana yang termasuk etika penggunaan AI?",
                    "options": ["Membagikan data pribadi", "Verifikasi fakta dan privasi data"],
                    "correct_option_index": 1,
                    "explanation": "Verifikasi dan privasi wajib dijaga."
                }
            ]
        })),
    )
    .await;
    assert_eq!(sq_u, StatusCode::OK, "update quiz: {qz_upd}");
    assert_eq!(qz_upd["data"]["title"], "Kuis Dasar AI v2");

    // 8. Delete quiz, assignment, lesson, module, archive course
    assert_eq!(call(&router, "DELETE", &format!("/api/v1/quizzes/{quiz_id}"), Some(&cm_token), None).await.0, StatusCode::OK);
    assert_eq!(call(&router, "DELETE", &format!("/api/v1/assignments/{asg_id}"), Some(&cm_token), None).await.0, StatusCode::OK);
    assert_eq!(call(&router, "DELETE", &format!("/api/v1/lessons/{les_id}"), Some(&cm_token), None).await.0, StatusCode::OK);
    assert_eq!(call(&router, "DELETE", &format!("/api/v1/modules/{mod_id}"), Some(&cm_token), None).await.0, StatusCode::OK);
    assert_eq!(call(&router, "DELETE", &format!("/api/v1/courses/manage/{course_id}"), Some(&admin), None).await.0, StatusCode::OK);

    // Archived course hidden from detail endpoint
    let (s_arch, _) = call(&router, "GET", &format!("/api/v1/courses/{new_slug}"), Some(&admin), None).await;
    assert_eq!(s_arch, StatusCode::NOT_FOUND);

    // Cleanup temporary user & uploaded WebP test file
    let _ = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM users WHERE id = $1",
            [cm_id.into()],
        ))
        .await;
    let _ = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM courses WHERE id = $1",
            [Uuid::parse_str(&course_id).unwrap().into()],
        ))
        .await;
    let upload_path = std::path::PathBuf::from(
        std::env::var("GENMATIKA_UPLOAD_DIR").unwrap_or_else(|_| "uploads".to_string()),
    )
    .join("news")
    .join(&img_filename);
    let _ = std::fs::remove_file(&upload_path);
}
