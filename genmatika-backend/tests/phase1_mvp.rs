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

async fn read_json(body: Body) -> Value {
    let bytes = body.collect().await.unwrap().to_bytes();
    serde_json::from_slice(&bytes).unwrap()
}

async fn login_as(router: &Router, email: &str) -> String {
    let req = Request::builder()
        .method("POST")
        .uri("/api/v1/auth/login")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            json!({ "email": email, "password": "password123" }).to_string(),
        ))
        .unwrap();
    let res = router.clone().oneshot(req).await.unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    read_json(res.into_body()).await["data"]["access_token"]
        .as_str()
        .unwrap()
        .to_string()
}

#[tokio::test]
async fn test_phase1_csv_import_news_and_lms_end_to_end() {
    let env = Environment::Test;
    let config = env.load().expect("load config/test.yaml");
    let boot = create_app::<App, Migrator>(StartMode::ServerOnly, &env, config)
        .await
        .expect("boot test app");

    let db = &boot.app_context.db;
    seed_service::seed_demo_data(db)
        .await
        .expect("seed phase 0 & phase 1");

    let router = boot.router.expect("router");

    let admin_token = login_as(&router, "admin@genmatika.id").await;
    let school_a_token = login_as(&router, "admin.sman1@genmatika.id").await;
    let mentor_token = login_as(&router, "mentor@genmatika.id").await;
    let student_token = login_as(&router, "siswa@genmatika.id").await;

    // ---------------------------------------------------------
    // 1. Multi-School CSV Import & Anti-IDOR SchoolScope Check
    // ---------------------------------------------------------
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

    let unique_email = format!("csv.siswa.{}@sman1.sch.id", &Uuid::new_v4().simple().to_string()[..10]);
    let csv_body = format!("full_name,email,member_role,nisn_or_nip,phone\nRaka Pratama,{unique_email},student,0099112233,0812345678");

    // School A admin CAN import into School A
    let import_ok = router
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/api/v1/schools/{school_a_id}/import-users"))
                .header(header::AUTHORIZATION, format!("Bearer {school_a_token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "csv_content": csv_body }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(import_ok.status(), StatusCode::OK);
    let import_json = read_json(import_ok.into_body()).await;
    assert_eq!(import_json["data"]["imported_count"], 1);

    // School A admin CANNOT import into School B -> 403 FORBIDDEN_SCHOOL_SCOPE
    let import_cross = router
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/api/v1/schools/{school_b_id}/import-users"))
                .header(header::AUTHORIZATION, format!("Bearer {school_a_token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "csv_content": csv_body }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(import_cross.status(), StatusCode::FORBIDDEN);

    // ---------------------------------------------------------
    // 2. GM-NEWS: Full-Text Search, Detail, Like, Comment, Events
    // ---------------------------------------------------------
    let news_res = router
        .clone()
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/news?search=Prompt")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(news_res.status(), StatusCode::OK);
    let news_json = read_json(news_res.into_body()).await;
    assert!(!news_json["data"].as_array().unwrap().is_empty());

    let detail_res = router
        .clone()
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/news/panduan-prompt-engineering-pelajar-era-ai")
                .header(header::AUTHORIZATION, format!("Bearer {student_token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(detail_res.status(), StatusCode::OK);
    let article_id = read_json(detail_res.into_body()).await["data"]["id"]
        .as_str()
        .unwrap()
        .to_string();

    let like_res = router
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/api/v1/news/{article_id}/interactions"))
                .header(header::AUTHORIZATION, format!("Bearer {student_token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "interaction_type": "like" }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(like_res.status(), StatusCode::OK);

    let events_res = router
        .clone()
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/events")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(events_res.status(), StatusCode::OK);
    assert!(!read_json(events_res.into_body()).await["data"].as_array().unwrap().is_empty());

    // ---------------------------------------------------------
    // 3. GM-LEARN: Course Detail, YouTube Lesson Progress, Rubric Grading & Basic Quiz
    // ---------------------------------------------------------
    let course_res = router
        .clone()
        .oneshot(
            Request::builder()
                .method("GET")
                .uri("/api/v1/courses/fondasi-ai-literacy")
                .header(header::AUTHORIZATION, format!("Bearer {student_token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(course_res.status(), StatusCode::OK);
    let course_json = read_json(course_res.into_body()).await;
    let first_lesson_id = course_json["data"]["modules"][0]["lessons"][0]["id"]
        .as_str()
        .unwrap()
        .to_string();
    let assignment = &course_json["data"]["assignments"][0];
    let assignment_id = assignment["id"].as_str().unwrap().to_string();
    let criteria = assignment["rubric_criteria"].as_array().unwrap();
    let quiz = &course_json["data"]["quizzes"][0];
    let quiz_id = quiz["id"].as_str().unwrap().to_string();
    let quiz_questions = quiz["questions"].as_array().unwrap();

    // Verify answer keys are NEVER leaked in quiz payload
    assert!(quiz_questions[0].get("correct_option_index").is_none());

    // Update YouTube lesson progress -> completed
    let prog_res = router
        .clone()
        .oneshot(
            Request::builder()
                .method("PATCH")
                .uri(format!("/api/v1/lessons/{first_lesson_id}/progress"))
                .header(header::AUTHORIZATION, format!("Bearer {student_token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({ "watched_seconds": 1000, "completed": true }).to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(prog_res.status(), StatusCode::OK);
    let prog_json = read_json(prog_res.into_body()).await;
    assert_eq!(prog_json["data"]["status"], "completed");
    assert!(prog_json["data"]["course_progress_percentage"].as_f64().unwrap() > 0.0);

    // Student submits assignment
    let sub_res = router
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/api/v1/assignments/{assignment_id}/submit"))
                .header(header::AUTHORIZATION, format!("Bearer {student_token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "submission_text": "Implementasi 3 prompt RTF dan verifikasi fakta lengkap.",
                        "repo_or_demo_url": "https://github.com/genmatika/demo-submission"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(sub_res.status(), StatusCode::OK);
    let submission_id = read_json(sub_res.into_body()).await["data"]["id"]
        .as_str()
        .unwrap()
        .to_string();

    // Mentor grades submission with weighted rubric (90*40% + 85*35% + 100*25% = 90.75)
    let grade_payload = json!({
        "criteria_scores": [
            { "criterion_id": criteria[0]["id"], "score": 90.0, "feedback": "Sangat paham" },
            { "criterion_id": criteria[1]["id"], "score": 85.0, "feedback": "Prompt rapi" },
            { "criterion_id": criteria[2]["id"], "score": 100.0, "feedback": "Patuh UU PDP" }
        ],
        "feedback": "Karya sangat baik dan terstruktur!"
    });
    let grade_res = router
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/api/v1/submissions/{submission_id}/grade"))
                .header(header::AUTHORIZATION, format!("Bearer {mentor_token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(grade_payload.to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(grade_res.status(), StatusCode::OK);
    let grade_json = read_json(grade_res.into_body()).await;
    assert_eq!(grade_json["data"]["status"], "graded");
    assert_eq!(grade_json["data"]["score"], 90.75);

    // Student submits Basic Quiz (all correct index = 1 -> 100%)
    let answers: Vec<Value> = quiz_questions
        .iter()
        .map(|q| json!({ "question_id": q["id"], "selected_index": 1 }))
        .collect();
    let quiz_submit = router
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/api/v1/quizzes/{quiz_id}/submit"))
                .header(header::AUTHORIZATION, format!("Bearer {student_token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(json!({ "answers": answers }).to_string()))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(quiz_submit.status(), StatusCode::OK);
    let quiz_json = read_json(quiz_submit.into_body()).await;
    assert_eq!(quiz_json["data"]["score"], 100.0);
    assert_eq!(quiz_json["data"]["passed"], true);

    // Admin creates a new article via CMS
    let new_article = router
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/news")
                .header(header::AUTHORIZATION, format!("Bearer {admin_token}"))
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "title": "Rilis Pilot Fase 1 GENMATIKA News & LMS",
                        "content": "Seluruh modul GM-NEWS dan GM-LEARN kini aktif beroperasi penuh pada pilot sekolah mitra GENMATIKA.",
                        "status": "published",
                        "tags": ["Fase 1", "LMS"]
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    let new_article_status = new_article.status();
    let new_article_body = read_json(new_article.into_body()).await;
    assert_eq!(new_article_status, StatusCode::CREATED, "create article failed: {new_article_body}");
}
