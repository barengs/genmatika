use std::time::Duration;

use axum::{
    Router,
    body::Body,
    http::{HeaderMap, Request, StatusCode, header},
};
use futures_util::{SinkExt, StreamExt};
use genmatika_backend::{app::App, services::seed_service};
use http_body_util::BodyExt;
use loco_rs::{
    boot::{StartMode, create_app},
    environment::Environment,
};
use migration::Migrator;
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use serde_json::{Value, json};
use tokio::net::TcpStream;
use tokio_tungstenite::{
    MaybeTlsStream, WebSocketStream, connect_async,
    tungstenite::Message as WsMessage,
};
use tower::ServiceExt;
use uuid::Uuid;

async fn boot_app() -> (loco_rs::app::AppContext, Router) {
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

async fn read_json(body: Body) -> Value {
    let bytes = body.collect().await.unwrap().to_bytes();
    serde_json::from_slice(&bytes).unwrap_or_else(|_| {
        json!({ "_raw": String::from_utf8_lossy(&bytes).to_string() })
    })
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
    let text_body = read_json(res.into_body()).await;
    (status, text_body)
}

async fn call_raw(
    router: &Router,
    method: &str,
    uri: &str,
    token: Option<&str>,
) -> (StatusCode, HeaderMap, Vec<u8>) {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(t) = token {
        builder = builder.header(header::AUTHORIZATION, format!("Bearer {t}"));
    }
    let req = builder.body(Body::empty()).unwrap();
    let res = router.clone().oneshot(req).await.unwrap();
    let status = res.status();
    let headers = res.headers().clone();
    let bytes = res.into_body().collect().await.unwrap().to_bytes().to_vec();
    (status, headers, bytes)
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
    body["data"]["access_token"]
        .as_str()
        .unwrap()
        .to_string()
}

struct TestUser {
    token: String,
    user_id: Uuid,
    full_name: String,
}

async fn register_student(router: &Router, label: &str) -> TestUser {
    let unique = Uuid::new_v4().simple().to_string();
    let email = format!("{label}.{}@phase2.test", &unique[..10]);
    let full_name = format!("Siswa Phase2 {}", &unique[..6]);
    let (status, body) = call(
        router,
        "POST",
        "/api/v1/auth/register",
        None,
        Some(json!({
            "full_name": full_name,
            "email": email,
            "password": "password123",
            "accept_privacy_policy": true,
            "role": "student"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "register failed: {body}");
    let token = body["data"]["access_token"].as_str().unwrap().to_string();
    let user_id = Uuid::parse_str(body["data"]["user"]["id"].as_str().unwrap()).unwrap();
    TestUser {
        token,
        user_id,
        full_name,
    }
}

async fn create_question(router: &Router, token: &str, payload: Value) -> Value {
    let (status, body) = call(router, "POST", "/api/v1/questions", Some(token), Some(payload)).await;
    assert_eq!(status, StatusCode::CREATED, "create question failed: {body}");
    body["data"].clone()
}

fn opt_input(label: &str, text: &str, correct: bool) -> Value {
    json!({ "option_label": label, "option_text": text, "is_correct": correct })
}

async fn create_six_type_questions(router: &Router, manager_token: &str) -> Value {
    let unique = Uuid::new_v4().simple().to_string();
    let suffix = &unique[..8];

    let mc = create_question(
        router,
        manager_token,
        json!({
            "category_code": "ai-literacy",
            "competency_tag": "Literasi AI",
            "difficulty": "easy",
            "question_type": "multiple_choice",
            "question_text": format!("MC {suffix}: Apa fungsi utama menetapkan Role pada prompt AI?"),
            "explanation": "Role mengarahkan perspektif jawaban.",
            "answer_key_json": {},
            "options": [
                opt_input("A", "Membatasi panjang teks", false),
                opt_input("B", "Mengarahkan gaya bahasa dan sudut pandang AI", true),
                opt_input("C", "Menghapus verifikasi fakta", false),
                opt_input("D", "Mengubah model menjadi SQL", false),
            ]
        }),
    )
    .await;

    let tf = create_question(
        router,
        manager_token,
        json!({
            "category_code": "ai-literacy",
            "competency_tag": "Etika & Verifikasi",
            "difficulty": "easy",
            "question_type": "true_false",
            "question_text": format!("TF {suffix}: Model generatif selalu 100% akurat tanpa verifikasi."),
            "answer_key_json": {},
            "options": [
                opt_input("Benar", "Benar", false),
                opt_input("Salah", "Salah", true),
            ]
        }),
    )
    .await;

    let complex = create_question(
        router,
        manager_token,
        json!({
            "category_code": "digital-ethics",
            "competency_tag": "Etika Digital",
            "difficulty": "medium",
            "question_type": "complex_multiple_choice",
            "question_text": format!("COMPLEX {suffix}: Manakah tindakan yang sesuai UU PDP?"),
            "answer_key_json": {},
            "options": [
                opt_input("A", "Menyamarkan PII sebelum masuk prompt", true),
                opt_input("B", "Membagi akun login ke kelas", false),
                opt_input("C", "Menghapus NISN dan nomor HP dari teks", true),
                opt_input("D", "Mengunggah kartu pelajar", false),
            ]
        }),
    )
    .await;

    let short = create_question(
        router,
        manager_token,
        json!({
            "category_code": "ai-literacy",
            "competency_tag": "Literasi AI",
            "difficulty": "easy",
            "question_type": "short_answer",
            "question_text": format!("SHORT {suffix}: Sebutkan singkatan model bahasa besar dalam bahasa Inggris."),
            "answer_key_json": {
                "accepted_answers": ["LLM", "Large Language Model"],
                "case_sensitive": false
            }
        }),
    )
    .await;

    let matching = create_question(
        router,
        manager_token,
        json!({
            "category_code": "ai-literacy",
            "competency_tag": "Kolaborasi & Peran Digital",
            "difficulty": "medium",
            "question_type": "matching",
            "question_text": format!("MATCH {suffix}: Jodohkan peran dengan tugasnya."),
            "answer_key_json": {},
            "options": [
                { "option_label": "L1", "option_text": "Prompt Engineer", "match_pair_key": "pair_prompt" },
                { "option_label": "R1", "option_text": "Merancang instruksi dan konteks", "match_pair_key": "pair_prompt" },
                { "option_label": "L2", "option_text": "Data Analyst", "match_pair_key": "pair_data" },
                { "option_label": "R2", "option_text": "Membersihkan data dan visualisasi", "match_pair_key": "pair_data" },
            ]
        }),
    )
    .await;

    let essay = create_question(
        router,
        manager_token,
        json!({
            "category_code": "digital-ethics",
            "competency_tag": "Etika & Verifikasi",
            "difficulty": "hard",
            "question_type": "essay",
            "question_text": format!("ESSAY {suffix}: Jelaskan 3 langkah verifikasi fakta saat memakai AI generatif."),
            "explanation": "Minimal 3 langkah konkret verifikasi.",
            "answer_key_json": {
                "guidelines": "Cek sumber primer, cross-check referensi, verifikasi angka."
            }
        }),
    )
    .await;

    json!({
        "multiple_choice": mc,
        "true_false": tf,
        "complex_multiple_choice": complex,
        "short_answer": short,
        "matching": matching,
        "essay": essay
    })
}

fn correct_option_id(question: &Value) -> String {
    question["options"]
        .as_array()
        .unwrap()
        .iter()
        .find(|o| o["is_correct"].as_bool() == Some(true))
        .unwrap()["id"]
        .as_str()
        .unwrap()
        .to_string()
}

fn correct_option_ids(question: &Value) -> Vec<String> {
    question["options"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|o| o["is_correct"].as_bool() == Some(true))
        .map(|o| o["id"].as_str().unwrap().to_string())
        .collect()
}

fn option_by_label(question: &Value, label: &str) -> String {
    question["options"]
        .as_array()
        .unwrap()
        .iter()
        .find(|o| o["option_label"].as_str() == Some(label))
        .unwrap()["id"]
        .as_str()
        .unwrap()
        .to_string()
}

async fn create_exam(router: &Router, token: &str, payload: Value) -> Value {
    let (status, body) = call(router, "POST", "/api/v1/exams", Some(token), Some(payload)).await;
    assert_eq!(status, StatusCode::CREATED, "create exam failed: {body}");
    body["data"].clone()
}

async fn start_exam(router: &Router, token: &str, exam_id: &str) -> Value {
    let (status, body) = call(
        router,
        "POST",
        &format!("/api/v1/exams/{exam_id}/start"),
        Some(token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "start exam failed: {body}");
    body["data"].clone()
}

async fn save_answer(
    router: &Router,
    token: &str,
    session_id: &str,
    question_id: &str,
    payload: Value,
) -> (StatusCode, Value) {
    call(
        router,
        "PUT",
        &format!("/api/v1/exam-sessions/{session_id}/answers"),
        Some(token),
        Some(json!({ "question_id": question_id, "answer_payload": payload })),
    )
    .await
}

// =========================================================================
// TEST 1: Question Bank (6 types) + Exam CRUD + SchoolScope + Analytics
// =========================================================================

#[tokio::test]
async fn test_phase2_question_bank_exam_package_and_school_scope() {
    let (ctx, router) = boot_app().await;
    let db = &ctx.db;

    let manager_token = login_as(&router, "exammgr@genmatika.id").await;
    let admin_token = login_as(&router, "admin@genmatika.id").await;
    let student = register_student(&router, "scope").await;
    let outsider = register_student(&router, "outsider").await;

    // Student cannot create questions or exams
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/questions",
        Some(&student.token),
        Some(json!({
            "question_type": "true_false",
            "question_text": "Soal tidak boleh dibuat siswa.",
            "options": [opt_input("Benar", "Benar", true), opt_input("Salah", "Salah", false)]
        })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Invalid multiple_choice: 0 correct options -> 422
    let (status, body) = call(
        &router,
        "POST",
        "/api/v1/questions",
        Some(&manager_token),
        Some(json!({
            "question_type": "multiple_choice",
            "question_text": "Soal tanpa jawaban benar sama sekali",
            "options": [opt_input("A", "Opsi A", false), opt_input("B", "Opsi B", false)]
        })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");

    // Invalid matching: odd number of options -> 422
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/questions",
        Some(&manager_token),
        Some(json!({
            "question_type": "matching",
            "question_text": "Soal menjodohkan dengan opsi ganjil",
            "options": [
                { "option_label": "L1", "option_text": "Kiri", "match_pair_key": "k1" },
                { "option_label": "R1", "option_text": "Kanan", "match_pair_key": "k1" },
                { "option_label": "L2", "option_text": "Kiri 2", "match_pair_key": "k2" },
            ]
        })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);

    // Create all 6 types
    let questions = create_six_type_questions(&router, &manager_token).await;
    for key in [
        "multiple_choice",
        "true_false",
        "complex_multiple_choice",
        "short_answer",
        "matching",
        "essay",
    ] {
        assert_eq!(questions[key]["question_type"].as_str().unwrap(), key);
    }
    assert_eq!(questions["multiple_choice"]["options"].as_array().unwrap().len(), 4);
    assert_eq!(questions["essay"]["options"].as_array().unwrap().len(), 0);
    assert!(questions["matching"]["answer_key_json"]["pairs"].as_array().unwrap().len() == 2);

    // Get + update + filter list
    let mc_id = questions["multiple_choice"]["id"].as_str().unwrap();
    let (status, fetched) = call(
        &router,
        "GET",
        &format!("/api/v1/questions/{mc_id}"),
        Some(&manager_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{fetched}");
    assert_eq!(fetched["data"]["id"].as_str().unwrap(), mc_id);

    let (status, listed) = call(
        &router,
        "GET",
        "/api/v1/questions?question_type=essay&per_page=50",
        Some(&manager_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "list questions failed: {listed}");
    let essays = listed["data"].as_array().unwrap();
    assert!(!essays.is_empty());
    assert!(essays.iter().all(|q| q["question_type"] == "essay"));
    assert!(essays.iter().any(|q| q["id"].as_str().unwrap() == questions["essay"]["id"].as_str().unwrap()));

    // Update question
    let (status, updated) = call(
        &router,
        "PUT",
        &format!("/api/v1/questions/{mc_id}"),
        Some(&manager_token),
        Some(json!({
            "category_code": "ai-literacy",
            "competency_tag": "Literasi AI",
            "difficulty": "medium",
            "question_type": "multiple_choice",
            "question_text": format!("Updated {}", questions["multiple_choice"]["question_text"].as_str().unwrap()),
            "explanation": "Diperbarui",
            "options": [
                opt_input("A", "Opsi salah", false),
                opt_input("B", "Opsi benar baru", true),
                opt_input("C", "Opsi salah 2", false),
                opt_input("D", "Opsi salah 3", false),
            ]
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{updated}");
    assert_eq!(updated["data"]["difficulty"].as_str().unwrap(), "medium");

    // Delete unused temp question
    let tmp_q = create_question(
        &router,
        &manager_token,
        json!({
            "question_type": "short_answer",
            "question_text": format!("TEMP DELETE {}", Uuid::new_v4()),
            "answer_key_json": { "accepted_answers": ["ya"] }
        }),
    )
    .await;
    let tmp_qid = tmp_q["id"].as_str().unwrap();
    let (status, _) = call(
        &router,
        "DELETE",
        &format!("/api/v1/questions/{tmp_qid}"),
        Some(&manager_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = call(
        &router,
        "GET",
        &format!("/api/v1/questions/{tmp_qid}"),
        Some(&manager_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    // Resolve SMAN 1 Nusantara Bandung id (20219271)
    let school_id: Uuid = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM schools WHERE npsn = '20219271' LIMIT 1".to_string(),
        ))
        .await
        .unwrap()
        .unwrap()
        .try_get("", "id")
        .unwrap();

    let exam_title = format!("Asesmen Sekolah Phase2 {}", Uuid::new_v4());
    let exam = create_exam(
        &router,
        &manager_token,
        json!({
            "title": exam_title,
            "description": "Ujian terisolasi sekolah",
            "school_id": school_id,
            "exam_type": "midterm",
            "duration_minutes": 30,
            "passing_score": 75.0,
            "max_attempts": 2,
            "is_randomized": true,
            "strict_anticheat": true,
            "max_cheat_warnings": 2,
            "status": "published",
            "questions": [
                { "question_id": questions["multiple_choice"]["id"], "points": 50.0, "order_index": 1 },
                { "question_id": questions["true_false"]["id"], "points": 50.0, "order_index": 2 }
            ]
        }),
    )
    .await;
    let exam_id = exam["id"].as_str().unwrap().to_string();
    assert_eq!(exam["questions_count"], 2);
    assert_eq!(exam["total_points"].as_f64().unwrap(), 100.0);
    assert_eq!(exam["strict_anticheat"], true);

    // Outsider (not a member of SMAN 1) gets 403 on detail, list excludes, start blocked
    let (status, body) = call(
        &router,
        "GET",
        &format!("/api/v1/exams/{exam_id}"),
        Some(&outsider.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN, "{body}");
    assert_eq!(body["error_code"], "FORBIDDEN_SCHOOL_SCOPE");

    let (status, body) = call(
        &router,
        "POST",
        &format!("/api/v1/exams/{exam_id}/start"),
        Some(&outsider.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN, "{body}");
    assert_eq!(body["error_code"], "FORBIDDEN_SCHOOL_SCOPE");

    let (status, listed) = call(
        &router,
        "GET",
        "/api/v1/exams?per_page=100&search=Asesmen%20Sekolah%20Phase2",
        Some(&outsider.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(listed["data"]
        .as_array()
        .unwrap()
        .iter()
        .all(|e| e["id"].as_str().unwrap() != exam_id));

    // Add student to SMAN 1 as active member -> now allowed
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO school_members (id, school_id, user_id, member_role, status) VALUES ($1, $2, $3, 'student', 'active')",
        [Uuid::now_v7().into(), school_id.into(), student.user_id.into()],
    ))
    .await
    .unwrap();

    let (status, body) = call(
        &router,
        "GET",
        &format!("/api/v1/exams/{exam_id}"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["data"]["school_id"].as_str().unwrap(), school_id.to_string());

    let started = start_exam(&router, &student.token, &exam_id).await;
    assert_eq!(started["status"], "in_progress");
    assert_eq!(started["questions"].as_array().unwrap().len(), 2);

    // Analytics accessible to manager
    let (status, analytics) = call(
        &router,
        "GET",
        &format!("/api/v1/exams/{exam_id}/analytics"),
        Some(&manager_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{analytics}");
    assert_eq!(analytics["data"]["exam_id"].as_str().unwrap(), exam_id);
    assert!(analytics["data"]["in_progress_sessions"].as_i64().unwrap() >= 1);

    // Analytics blocked for unrelated school admin (SMK2) due to school scope
    let smk2_admin = login_as(&router, "admin.smk2@genmatika.id").await;
    let (status, body) = call(
        &router,
        "GET",
        &format!("/api/v1/exams/{exam_id}/analytics"),
        Some(&smk2_admin),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN, "{body}");

    // School admin of SMAN 1 can view analytics
    let sman1_admin = login_as(&router, "admin.sman1@genmatika.id").await;
    let (status, _) = call(
        &router,
        "GET",
        &format!("/api/v1/exams/{exam_id}/analytics"),
        Some(&sman1_admin),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // Admin cannot delete question currently used in exam -> 409
    let used_q_id = questions["true_false"]["id"].as_str().unwrap();
    let (status, body) = call(
        &router,
        "DELETE",
        &format!("/api/v1/questions/{used_q_id}"),
        Some(&admin_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT, "{body}");
}

// =========================================================================
// TEST 2: Full CBT Flow — 6 types, offline save, submit, essay grading,
//         certificate PDF/QR, public verify, revoke, analytics
// =========================================================================

#[tokio::test]
async fn test_phase2_cbt_flow_grading_and_esertifikat() {
    let (_ctx, router) = boot_app().await;

    let manager_token = login_as(&router, "exammgr@genmatika.id").await;
    let mentor_token = login_as(&router, "mentor@genmatika.id").await;
    let student = register_student(&router, "cbt").await;
    let other_student = register_student(&router, "cbtother").await;

    let questions = create_six_type_questions(&router, &manager_token).await;
    let exam_title = format!("CBT Sertifikasi Phase2 {}", Uuid::new_v4());
    let exam = create_exam(
        &router,
        &manager_token,
        json!({
            "title": exam_title,
            "description": "Ujian CBT 6 tipe soal dengan esai",
            "exam_type": "certification",
            "duration_minutes": 60,
            "passing_score": 75.0,
            "max_attempts": 1,
            "is_randomized": true,
            "strict_anticheat": false,
            "max_cheat_warnings": 3,
            "status": "published",
            "questions": [
                { "question_id": questions["multiple_choice"]["id"], "points": 10.0, "order_index": 1 },
                { "question_id": questions["true_false"]["id"], "points": 10.0, "order_index": 2 },
                { "question_id": questions["complex_multiple_choice"]["id"], "points": 10.0, "order_index": 3 },
                { "question_id": questions["short_answer"]["id"], "points": 10.0, "order_index": 4 },
                { "question_id": questions["matching"]["id"], "points": 20.0, "order_index": 5 },
                { "question_id": questions["essay"]["id"], "points": 40.0, "order_index": 6 }
            ]
        }),
    )
    .await;
    let exam_id = exam["id"].as_str().unwrap().to_string();
    assert_eq!(exam["questions_count"], 6);
    assert_eq!(exam["total_points"].as_f64().unwrap(), 100.0);

    // Cannot start non-existent exam
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/exams/{}/start", Uuid::new_v4()),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    // Start CBT session
    let started = start_exam(&router, &student.token, &exam_id).await;
    let session_id = started["session_id"].as_str().unwrap().to_string();
    assert_eq!(started["status"], "in_progress");
    assert_eq!(started["questions"].as_array().unwrap().len(), 6);
    assert_eq!(started["resumed"], false);
    assert!(started["remaining_seconds"].as_i64().unwrap() > 3500);
    assert!(started["server_deadline_at"].is_string());
    assert_eq!(started["ws_url"].as_str().unwrap(), format!("/ws/exam/{session_id}"));
    assert_eq!(started["answers"].as_array().unwrap().len(), 0);
    // Public questions must never leak correctness/answer keys
    let serialized_questions = serde_json::to_string(&started["questions"]).unwrap();
    assert!(!serialized_questions.contains("is_correct"));
    assert!(!serialized_questions.contains("accepted_answers"));
    assert!(!serialized_questions.contains("match_pair_key"));

    // Single active session lock: second start resumes same session
    let resumed = start_exam(&router, &student.token, &exam_id).await;
    assert_eq!(resumed["session_id"].as_str().unwrap(), session_id);
    assert_eq!(resumed["resumed"], true);
    let active_count: i64 = _ctx
        .db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM exam_sessions WHERE exam_id = $1 AND user_id = $2 AND status = 'in_progress'",
            [Uuid::parse_str(&exam_id).unwrap().into(), student.user_id.into()],
        ))
        .await
        .unwrap()
        .unwrap()
        .try_get("", "cnt")
        .unwrap();
    assert_eq!(active_count, 1);

    // Another student cannot save answers into this session
    let (status, _) = save_answer(
        &router,
        &other_student.token,
        &session_id,
        questions["multiple_choice"]["id"].as_str().unwrap(),
        json!({ "selected_option_id": correct_option_id(&questions["multiple_choice"]) }),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Save answers for all 6 types (simulating offline buffer sync)
    let mc_correct = correct_option_id(&questions["multiple_choice"]);
    let (status, body) = save_answer(
        &router,
        &student.token,
        &session_id,
        questions["multiple_choice"]["id"].as_str().unwrap(),
        json!({ "selected_option_id": mc_correct }),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["data"]["synced"], true);

    let tf_correct = correct_option_id(&questions["true_false"]);
    let (status, _) = save_answer(
        &router,
        &student.token,
        &session_id,
        questions["true_false"]["id"].as_str().unwrap(),
        json!({ "selected_option_id": tf_correct }),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let complex_ids = correct_option_ids(&questions["complex_multiple_choice"]);
    let (status, _) = save_answer(
        &router,
        &student.token,
        &session_id,
        questions["complex_multiple_choice"]["id"].as_str().unwrap(),
        json!({ "selected_option_ids": complex_ids }),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // Short answer case-insensitive normalization
    let (status, _) = save_answer(
        &router,
        &student.token,
        &session_id,
        questions["short_answer"]["id"].as_str().unwrap(),
        json!({ "text": "  large   language model  " }),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // Matching: correct only 1 of 2 pairs -> partial credit (10 of 20)
    let match_q = &questions["matching"];
    let l1 = option_by_label(match_q, "L1");
    let r1 = option_by_label(match_q, "R1");
    let (status, _) = save_answer(
        &router,
        &student.token,
        &session_id,
        match_q["id"].as_str().unwrap(),
        json!({ "matches": [{ "left_option_id": l1, "right_option_id": r1 }] }),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // Essay answer
    let (status, _) = save_answer(
        &router,
        &student.token,
        &session_id,
        questions["essay"]["id"].as_str().unwrap(),
        json!({ "text": "1) Periksa sumber primer. 2) Cross-check dua referensi. 3) Verifikasi angka dan nama." }),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // Submit -> essay pending, objective score 50
    let (status, submit_body) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session_id}/submit"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{submit_body}");
    let result = &submit_body["data"];
    assert_eq!(result["status"], "submitted");
    assert_eq!(result["total_score"].as_f64().unwrap(), 50.0);
    assert_eq!(result["passed"], false);
    assert_eq!(result["essay_pending_count"], 1);
    assert_eq!(result["essay_count"], 1);
    assert_eq!(result["correct_count"], 4);
    assert!(result["certificate"].is_null());
    // Check matching partial credit
    let matching_result = result["questions"]
        .as_array()
        .unwrap()
        .iter()
        .find(|q| q["question_id"].as_str().unwrap() == match_q["id"].as_str().unwrap())
        .unwrap();
    assert_eq!(matching_result["awarded_score"].as_f64().unwrap(), 10.0);
    assert_eq!(matching_result["is_correct"], false);
    // Competency analytics present
    let comps = result["competencies"].as_array().unwrap();
    assert!(!comps.is_empty());
    assert!(comps.iter().any(|c| c["competency_tag"] == "Literasi AI"));
    // Remedial recommendation present since not yet passed
    assert!(!result["remedial_recommendations"].as_array().unwrap().is_empty());

    // Submitting again is idempotent (returns result)
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session_id}/submit"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // Student cannot grade essay; mentor can
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session_id}/grade"),
        Some(&student.token),
        Some(json!({ "essay_scores": [{ "question_id": questions["essay"]["id"], "score": 35.0 }] })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Mentor with invalid score > max points -> 422
    let (status, body) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session_id}/grade"),
        Some(&mentor_token),
        Some(json!({ "essay_scores": [{ "question_id": questions["essay"]["id"], "score": 99.0 }] })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");

    // Mentor grades essay 35/40 -> total 85, passed, certificate auto-issued
    let (status, graded_body) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session_id}/grade"),
        Some(&mentor_token),
        Some(json!({
            "essay_scores": [{
                "question_id": questions["essay"]["id"],
                "score": 35.0,
                "feedback": "Analisis langkah verifikasi sangat baik."
            }]
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{graded_body}");
    let graded = &graded_body["data"];
    assert_eq!(graded["status"], "graded");
    assert_eq!(graded["total_score"].as_f64().unwrap(), 85.0);
    assert_eq!(graded["passed"], true);
    assert_eq!(graded["essay_pending_count"], 0);
    let cert = graded["certificate"].clone();
    assert!(!cert.is_null(), "certificate must be auto-issued on pass");
    let cert_id = cert["id"].as_str().unwrap().to_string();
    let cert_number = cert["certificate_number"].as_str().unwrap().to_string();
    let verify_code = cert["verification_code"].as_str().unwrap().to_string();
    assert!(cert_number.starts_with("GM-"));
    assert!(verify_code.starts_with("GM-VERIFY-"));
    assert_eq!(cert["is_valid"], true);
    assert_eq!(cert["user_name"].as_str().unwrap(), student.full_name);
    assert_eq!(cert["score"].as_f64().unwrap(), 85.0);

    // Server-side total verification directly from DB
    let db_row = _ctx
        .db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT status, total_score::float8 AS total_score FROM exam_sessions WHERE id = $1",
            [Uuid::parse_str(&session_id).unwrap().into()],
        ))
        .await
        .unwrap()
        .unwrap();
    let db_status: String = db_row.try_get("", "status").unwrap();
    let db_score: f64 = db_row.try_get("", "total_score").unwrap();
    assert_eq!(db_status, "graded");
    assert_eq!(db_score, 85.0);

    // Certificate list & detail
    let (status, list_body) = call(
        &router,
        "GET",
        "/api/v1/certificates?per_page=50",
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{list_body}");
    assert!(list_body["data"]
        .as_array()
        .unwrap()
        .iter()
        .any(|c| c["id"].as_str().unwrap() == cert_id));

    // Other user cannot access certificate detail (IDOR blocked)
    let (status, _) = call(
        &router,
        "GET",
        &format!("/api/v1/certificates/{cert_id}"),
        Some(&other_student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Authenticated PDF download
    let (status, headers, pdf_bytes) = call_raw(
        &router,
        "GET",
        &format!("/api/v1/certificates/{cert_id}/pdf"),
        Some(&student.token),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(headers
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap()
        .starts_with("application/pdf"));
    assert!(pdf_bytes.starts_with(b"%PDF-1.4"));
    let pdf_text = String::from_utf8_lossy(&pdf_bytes);
    assert!(pdf_text.contains("GENMATIKA"));
    assert!(pdf_text.contains(&cert_number));

    // PUBLIC verification (no auth) — JSON, PDF, QR SVG
    let (status, verify_body) = call(
        &router,
        "GET",
        &format!("/api/v1/public/certificates/verify/{verify_code}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{verify_body}");
    let verify = &verify_body["data"];
    assert_eq!(verify["valid"], true);
    assert_eq!(verify["revoked"], false);
    assert_eq!(verify["holder_name"].as_str().unwrap(), student.full_name);
    assert_eq!(verify["certificate_number"].as_str().unwrap(), cert_number);
    assert_eq!(verify["score"].as_f64().unwrap(), 85.0);
    assert!(verify["verification_url"]
        .as_str()
        .unwrap()
        .ends_with(&format!("/verify/{verify_code}")));

    let (status, headers, public_pdf) = call_raw(
        &router,
        "GET",
        &format!("/api/v1/public/certificates/verify/{verify_code}/pdf"),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(headers
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap()
        .contains("application/pdf"));
    assert!(public_pdf.starts_with(b"%PDF-1.4"));

    let (status, headers, svg_bytes) = call_raw(
        &router,
        "GET",
        &format!("/api/v1/public/certificates/verify/{verify_code}/qr.svg"),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(headers
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap()
        .contains("image/svg+xml"));
    let svg_text = String::from_utf8_lossy(&svg_bytes);
    assert!(svg_text.contains("<svg"));
    assert!(svg_text.contains("<path") || svg_text.contains("<rect"));

    // Non-existent code -> 404
    let (status, _) = call(
        &router,
        "GET",
        "/api/v1/public/certificates/verify/GM-VERIFY-TIDAKADA",
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    // Manager analytics for exam reflects completion, grading & cheat summary
    let (status, analytics_body) = call(
        &router,
        "GET",
        &format!("/api/v1/exams/{exam_id}/analytics"),
        Some(&manager_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{analytics_body}");
    let analytics = &analytics_body["data"];
    assert_eq!(analytics["graded_sessions"].as_i64().unwrap(), 1);
    assert_eq!(analytics["passed_count"].as_i64().unwrap(), 1);
    assert_eq!(analytics["average_score"].as_f64().unwrap(), 85.0);
    assert_eq!(analytics["score_distribution"].as_array().unwrap().len(), 6);
    let qstats = analytics["question_stats"].as_array().unwrap();
    assert_eq!(qstats.len(), 6);
    assert!(analytics["competency_mastery"].as_array().unwrap().len() >= 2);

    // Manager can list all certificates
    let (status, all_certs) = call(
        &router,
        "GET",
        "/api/v1/certificates?all=true&per_page=100",
        Some(&manager_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(all_certs["data"]
        .as_array()
        .unwrap()
        .iter()
        .any(|c| c["id"].as_str().unwrap() == cert_id));

    // Revoke certificate -> public verify marks revoked, result certificate cleared
    let (status, revoked_body) = call(
        &router,
        "POST",
        &format!("/api/v1/certificates/{cert_id}/revoke"),
        Some(&manager_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{revoked_body}");
    assert_eq!(revoked_body["data"]["is_valid"], false);
    assert!(revoked_body["data"]["revoked_at"].is_string());

    let (status, verify_after) = call(
        &router,
        "GET",
        &format!("/api/v1/public/certificates/verify/{verify_code}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(verify_after["data"]["valid"], false);
    assert_eq!(verify_after["data"]["revoked"], true);

    let (status, result_after) = call(
        &router,
        "GET",
        &format!("/api/v1/exam-sessions/{session_id}/result"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(result_after["data"]["certificate"].is_null());

    // Student cannot revoke certificates
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/certificates/{cert_id}/revoke"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

// =========================================================================
// TEST 3: Deadline manipulation rejection, auto-submit, anti-cheat escalation
// =========================================================================

#[tokio::test]
async fn test_phase2_deadline_and_anticheat_enforcement() {
    let (ctx, router) = boot_app().await;
    let db = &ctx.db;
    let manager_token = login_as(&router, "exammgr@genmatika.id").await;
    let student = register_student(&router, "deadline").await;

    let q = create_question(
        &router,
        &manager_token,
        json!({
            "question_type": "multiple_choice",
            "competency_tag": "Literasi AI",
            "question_text": format!("Deadline test {}: Pilih opsi yang benar.", Uuid::new_v4()),
            "options": [
                opt_input("A", "Jawaban benar", true),
                opt_input("B", "Jawaban salah", false)
            ]
        }),
    )
    .await;
    let qid = q["id"].as_str().unwrap().to_string();
    let correct = correct_option_id(&q);

    // Strict anti-cheat exam with 1 warning tolerance
    let exam = create_exam(
        &router,
        &manager_token,
        json!({
            "title": format!("AntiCheat Phase2 {}", Uuid::new_v4()),
            "exam_type": "final",
            "duration_minutes": 10,
            "passing_score": 70.0,
            "max_attempts": 3,
            "is_randomized": false,
            "strict_anticheat": true,
            "max_cheat_warnings": 1,
            "status": "published",
            "questions": [{ "question_id": qid, "points": 100.0, "order_index": 1 }]
        }),
    )
    .await;
    let exam_id = exam["id"].as_str().unwrap().to_string();

    // --- A. Deadline manipulation: within grace accepted, beyond grace rejected + auto-submit
    let started = start_exam(&router, &student.token, &exam_id).await;
    let session_id = started["session_id"].as_str().unwrap().to_string();
    let sid_uuid = Uuid::parse_str(&session_id).unwrap();

    // Simulate server clock deadline: 2 seconds ago (still inside 5s grace)
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "UPDATE exam_sessions SET server_deadline_at = NOW() - INTERVAL '2 seconds' WHERE id = $1",
        [sid_uuid.into()],
    ))
    .await
    .unwrap();

    let (status, body) = save_answer(
        &router,
        &student.token,
        &session_id,
        &qid,
        json!({ "selected_option_id": correct }),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "grace save should succeed: {body}");
    assert_eq!(body["data"]["remaining_seconds"].as_i64().unwrap(), 0);

    // Push deadline 30 seconds in the past -> beyond grace -> rejected & auto-submitted
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "UPDATE exam_sessions SET server_deadline_at = NOW() - INTERVAL '30 seconds' WHERE id = $1",
        [sid_uuid.into()],
    ))
    .await
    .unwrap();

    let (status, body) = save_answer(
        &router,
        &student.token,
        &session_id,
        &qid,
        json!({ "selected_option_id": correct }),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT, "late answer must be rejected: {body}");

    let (status, result_body) = call(
        &router,
        "GET",
        &format!("/api/v1/exam-sessions/{session_id}/result"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{result_body}");
    assert_eq!(result_body["data"]["status"], "auto_submitted");
    assert_eq!(result_body["data"]["total_score"].as_f64().unwrap(), 100.0);
    assert_eq!(result_body["data"]["passed"], true);
    // Certificate auto-issued for auto_submitted passing objective exam
    assert!(!result_body["data"]["certificate"].is_null());

    // Attempt number 1 used; max_attempts 3 -> can start new session
    let started2 = start_exam(&router, &student.token, &exam_id).await;
    assert_ne!(started2["session_id"].as_str().unwrap(), session_id);

    // --- B. Integrity event scoring + escalation via REST
    let started3 = start_exam(&router, &student.token, &exam_id).await;
    let session3 = started3["session_id"].as_str().unwrap().to_string();

    // Non-violation event is logged without warning
    let (status, body) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session3}/cheat-events"),
        Some(&student.token),
        Some(json!({ "event_type": "reconnect", "metadata": { "client": "test" } })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["data"]["warnings_count"], 0);
    assert_eq!(body["data"]["action"], "logged");

    // Violation 1 (tolerance = 1) -> warned
    let (status, body) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session3}/cheat-events"),
        Some(&student.token),
        Some(json!({ "event_type": "tab_switch", "metadata": { "source": "visibilitychange" } })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["data"]["warnings_count"], 1);
    assert_eq!(body["data"]["action"], "warned");
    assert_eq!(body["data"]["session_status"], "in_progress");

    // Violation 2 -> exceeds max_cheat_warnings (1) -> disqualified
    let (status, body) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session3}/cheat-events"),
        Some(&student.token),
        Some(json!({ "event_type": "copy_paste_attempt", "metadata": { "key": "Ctrl+C" } })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["data"]["warnings_count"], 2);
    assert_eq!(body["data"]["action"], "disqualified");
    assert_eq!(body["data"]["session_status"], "disqualified");

    // Answer save rejected after disqualification
    let (status, _) = save_answer(
        &router,
        &student.token,
        &session3,
        &qid,
        json!({ "selected_option_id": correct }),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);

    // Result shows disqualified, no pass, cheat logs persisted
    let (status, result_body) = call(
        &router,
        "GET",
        &format!("/api/v1/exam-sessions/{session3}/result"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{result_body}");
    assert_eq!(result_body["data"]["status"], "disqualified");
    assert_eq!(result_body["data"]["passed"], false);
    assert_eq!(result_body["data"]["cheat_warnings_count"], 2);
    let logs = result_body["data"]["cheat_logs"].as_array().unwrap();
    assert!(logs.len() >= 3);
    assert!(logs.iter().any(|l| l["event_type"] == "copy_paste_attempt"));

    // Other user cannot post cheat events to this session
    let intruder = register_student(&router, "intruder").await;
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session3}/cheat-events"),
        Some(&intruder.token),
        Some(json!({ "event_type": "window_blur" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Disqualified session cannot be graded
    let mentor_token = login_as(&router, "mentor@genmatika.id").await;
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/exam-sessions/{session3}/grade"),
        Some(&mentor_token),
        Some(json!({ "essay_scores": [{ "question_id": qid, "score": 10.0 }] })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // Analytics includes disqualified & cheat summary
    let (status, analytics_body) = call(
        &router,
        "GET",
        &format!("/api/v1/exams/{exam_id}/analytics"),
        Some(&manager_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(analytics_body["data"]["disqualified_sessions"].as_i64().unwrap() >= 1);
    assert!(analytics_body["data"]["total_cheat_events"].as_i64().unwrap() >= 3);
}

// =========================================================================
// TEST 4: Native WebSocket — timer ticks, single active connection,
//         cheat event over WS, unauthorized handshake, auto-submit on expiry
// =========================================================================

async fn ws_wait_for_type(
    ws: &mut WebSocketStream<MaybeTlsStream<TcpStream>>,
    wanted: &str,
    timeout: Duration,
) -> Option<Value> {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        let now = tokio::time::Instant::now();
        if now >= deadline {
            return None;
        }
        let remaining = deadline - now;
        let msg = tokio::time::timeout(remaining, ws.next()).await.ok()??;
        if let Ok(WsMessage::Text(txt)) = msg {
            if let Ok(val) = serde_json::from_str::<Value>(txt.as_str()) {
                if val["type"].as_str() == Some(wanted) {
                    return Some(val);
                }
            }
        }
    }
}

#[tokio::test]
async fn test_phase2_websocket_timer_single_connection_and_anticheat() {
    let (ctx, router) = boot_app().await;
    let db = &ctx.db;
    let manager_token = login_as(&router, "exammgr@genmatika.id").await;
    let student = register_student(&router, "ws").await;
    let other_student = register_student(&router, "wsother").await;

    let q = create_question(
        &router,
        &manager_token,
        json!({
            "question_type": "true_false",
            "competency_tag": "Etika Digital",
            "question_text": format!("WS test {}: AI selalu benar.", Uuid::new_v4()),
            "options": [
                opt_input("Benar", "Benar", false),
                opt_input("Salah", "Salah", true)
            ]
        }),
    )
    .await;
    let qid = q["id"].as_str().unwrap().to_string();

    let exam = create_exam(
        &router,
        &manager_token,
        json!({
            "title": format!("WS Exam Phase2 {}", Uuid::new_v4()),
            "exam_type": "final",
            "duration_minutes": 5,
            "passing_score": 70.0,
            "max_attempts": 3,
            "is_randomized": false,
            "strict_anticheat": true,
            "max_cheat_warnings": 1,
            "status": "published",
            "questions": [{ "question_id": qid, "points": 100.0, "order_index": 1 }]
        }),
    )
    .await;
    let exam_id = exam["id"].as_str().unwrap().to_string();

    // Serve router on an ephemeral TCP port for real WebSocket upgrade
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server_router = router.clone();
    let server_handle = tokio::spawn(async move {
        axum::serve(listener, server_router.into_make_service())
            .await
            .unwrap();
    });

    let started = start_exam(&router, &student.token, &exam_id).await;
    let session_id = started["session_id"].as_str().unwrap().to_string();
    let ws_url = format!("ws://{addr}/ws/exam/{session_id}?token={}", student.token);

    // 1) Unauthorized: no token -> handshake rejected
    let no_token_url = format!("ws://{addr}/ws/exam/{session_id}");
    assert!(connect_async(no_token_url).await.is_err());

    // Wrong user token -> handshake rejected (403)
    let other_url = format!("ws://{addr}/ws/exam/{session_id}?token={}", other_student.token);
    assert!(connect_async(other_url).await.is_err());

    // 2) Connect authenticated WS
    let (mut ws1, _) = connect_async(&ws_url).await.expect("ws1 connect");
    let connected = ws_wait_for_type(&mut ws1, "connected", Duration::from_secs(5))
        .await
        .expect("connected frame");
    assert_eq!(connected["session_id"].as_str().unwrap(), session_id);
    assert_eq!(connected["status"], "in_progress");
    assert!(connected["remaining_seconds"].as_i64().unwrap() <= 300);
    assert!(connected["server_deadline_at"].is_string());

    // Timer tick arrives with server time & decreasing/counted remaining
    let tick = ws_wait_for_type(&mut ws1, "timer_tick", Duration::from_secs(5))
        .await
        .expect("timer tick");
    assert!(tick["remaining_seconds"].as_i64().unwrap() <= 300);
    assert!(tick["server_time"].is_string());
    assert_eq!(tick["session_id"].as_str().unwrap(), session_id);

    // Ping/pong heartbeat
    ws1.send(WsMessage::Text(json!({ "type": "ping" }).to_string().into()))
        .await
        .unwrap();
    let pong = ws_wait_for_type(&mut ws1, "pong", Duration::from_secs(5))
        .await
        .expect("pong");
    assert_eq!(pong["session_id"].as_str().unwrap(), session_id);

    // 3) Single active connection lock: connecting ws2 replaces ws1
    let (mut ws2, _) = connect_async(&ws_url).await.expect("ws2 connect");
    let replaced = ws_wait_for_type(&mut ws1, "session_replaced", Duration::from_secs(5))
        .await
        .expect("ws1 should be replaced by ws2");
    assert_eq!(replaced["type"], "session_replaced");
    // ws1 should be closed by server
    let mut closed = false;
    for _ in 0..4 {
        match tokio::time::timeout(Duration::from_secs(2), ws1.next()).await {
            Ok(Some(Ok(WsMessage::Close(_)))) | Ok(None) => {
                closed = true;
                break;
            }
            Ok(Some(Ok(_))) => continue,
            _ => break,
        }
    }
    assert!(closed, "old websocket connection should be closed after replacement");

    ws_wait_for_type(&mut ws2, "connected", Duration::from_secs(5))
        .await
        .expect("ws2 connected frame");

    // 4) Cheat events over WS: warning then disqualification
    ws2.send(
        WsMessage::Text(
            json!({
                "type": "cheat_event",
                "event_type": "tab_switch",
                "metadata": { "via": "ws" }
            })
            .to_string()
            .into(),
        ),
    )
    .await
    .unwrap();
    let ack1 = ws_wait_for_type(&mut ws2, "cheat_ack", Duration::from_secs(5))
        .await
        .expect("cheat_ack 1");
    assert_eq!(ack1["warnings_count"], 1);
    assert_eq!(ack1["action"], "warned");
    assert_eq!(ack1["session_status"], "in_progress");

    ws2.send(
        WsMessage::Text(
            json!({
                "type": "cheat_event",
                "event_type": "fullscreen_exit",
                "metadata": { "via": "ws" }
            })
            .to_string()
            .into(),
        ),
    )
    .await
    .unwrap();
    let ack2 = ws_wait_for_type(&mut ws2, "cheat_ack", Duration::from_secs(5))
        .await
        .expect("cheat_ack 2");
    assert_eq!(ack2["warnings_count"], 2);
    assert_eq!(ack2["action"], "disqualified");
    let ended = ws_wait_for_type(&mut ws2, "session_ended", Duration::from_secs(5))
        .await
        .expect("session_ended after disqualification");
    assert_eq!(ended["status"], "disqualified");

    let sid_uuid = Uuid::parse_str(&session_id).unwrap();
    let status_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT status, cheat_warnings_count FROM exam_sessions WHERE id = $1",
            [sid_uuid.into()],
        ))
        .await
        .unwrap()
        .unwrap();
    let db_status: String = status_row.try_get("", "status").unwrap();
    let warnings: i32 = status_row.try_get("", "cheat_warnings_count").unwrap();
    assert_eq!(db_status, "disqualified");
    assert_eq!(warnings, 2);

    // Disconnect/reconnect audit logs exist for this session
    let log_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT event_type FROM exam_cheat_logs WHERE session_id = $1",
            [sid_uuid.into()],
        ))
        .await
        .unwrap();
    let event_types: Vec<String> = log_rows
        .iter()
        .map(|r| r.try_get::<String>("", "event_type").unwrap())
        .collect();
    assert!(event_types.iter().any(|e| e == "reconnect"));
    assert!(event_types.iter().any(|e| e == "disconnect"));
    assert!(event_types.iter().any(|e| e == "tab_switch"));
    assert!(event_types.iter().any(|e| e == "fullscreen_exit"));

    // 5) Server timer auto-finalizes expired session on WS tick
    let started2 = start_exam(&router, &student.token, &exam_id).await;
    let session2 = started2["session_id"].as_str().unwrap().to_string();
    let ws_url2 = format!("ws://{addr}/ws/exam/{session2}?token={}", student.token);
    let (mut ws3, _) = connect_async(&ws_url2).await.expect("ws3 connect");
    ws_wait_for_type(&mut ws3, "connected", Duration::from_secs(5))
        .await
        .expect("ws3 connected");

    // Force deadline far in the past (manipulasi waktu server-side)
    let sid2_uuid = Uuid::parse_str(&session2).unwrap();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "UPDATE exam_sessions SET server_deadline_at = NOW() - INTERVAL '1 minute' WHERE id = $1",
        [sid2_uuid.into()],
    ))
    .await
    .unwrap();

    let expired = ws_wait_for_type(&mut ws3, "session_ended", Duration::from_secs(6))
        .await
        .expect("session_ended auto_submitted");
    assert_eq!(expired["status"], "auto_submitted");

    let row2 = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT status FROM exam_sessions WHERE id = $1",
            [sid2_uuid.into()],
        ))
        .await
        .unwrap()
        .unwrap();
    let db_status2: String = row2.try_get("", "status").unwrap();
    assert_eq!(db_status2, "auto_submitted");

    server_handle.abort();
}

// =========================================================================
// TEST 5: Course completion auto-issues E-Sertifikat
// =========================================================================

#[tokio::test]
async fn test_phase2_course_completion_issues_certificate() {
    let (_ctx, router) = boot_app().await;
    let admin_token = login_as(&router, "admin@genmatika.id").await;
    let student = register_student(&router, "course").await;

    let unique = Uuid::new_v4().simple().to_string();
    let course_title = format!("Course Sertifikat Phase2 {}", &unique[..8]);

    let (status, course_body) = call(
        &router,
        "POST",
        "/api/v1/courses",
        Some(&admin_token),
        Some(json!({
            "title": course_title,
            "description": "Course untuk menguji auto-issue e-sertifikat",
            "level": "beginner",
            "duration_hours": 4,
            "passing_score": 75.0
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "{course_body}");
    let course_id = course_body["data"]["id"].as_str().unwrap().to_string();

    let (status, module_body) = call(
        &router,
        "POST",
        &format!("/api/v1/courses/{course_id}/modules"),
        Some(&admin_token),
        Some(json!({ "title": "Modul 1: Dasar Literasi AI", "order_index": 1 })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "{module_body}");
    let module_id = module_body["data"]["id"].as_str().unwrap().to_string();

    let (status, lesson_body) = call(
        &router,
        "POST",
        &format!("/api/v1/modules/{module_id}/lessons"),
        Some(&admin_token),
        Some(json!({
            "title": "Lesson 1: Pengenalan AI",
            "lesson_type": "article",
            "content_markdown": "Materi pengenalan AI untuk siswa.",
            "duration_minutes": 15,
            "order_index": 1
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "{lesson_body}");
    let lesson_id = lesson_body["data"]["id"].as_str().unwrap().to_string();

    // Student enrolls
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/courses/{course_id}/enroll"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // Complete lesson -> course progress 100% -> certificate auto-issued
    let (status, progress_body) = call(
        &router,
        "PATCH",
        &format!("/api/v1/lessons/{lesson_id}/progress"),
        Some(&student.token),
        Some(json!({ "watched_seconds": 900, "completed": true })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{progress_body}");
    assert_eq!(progress_body["data"]["enrollment_status"], "completed");
    assert_eq!(
        progress_body["data"]["course_progress_percentage"].as_f64().unwrap(),
        100.0
    );

    let (status, certs_body) = call(
        &router,
        "GET",
        "/api/v1/certificates?per_page=50",
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{certs_body}");
    let cert = certs_body["data"]
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["course_id"].as_str() == Some(course_id.as_str()))
        .cloned()
        .expect("course completion certificate must exist");
    assert_eq!(cert["is_valid"], true);
    assert!(cert["title"]
        .as_str()
        .unwrap()
        .contains(&course_title));

    // Certificate PDF & public verify work for course certificate
    let verify_code = cert["verification_code"].as_str().unwrap();
    let (status, verify_body) = call(
        &router,
        "GET",
        &format!("/api/v1/public/certificates/verify/{verify_code}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{verify_body}");
    assert_eq!(verify_body["data"]["valid"], true);
    assert_eq!(verify_body["data"]["course_title"].as_str().unwrap(), course_title);

    let (status, _, pdf) = call_raw(
        &router,
        "GET",
        &format!("/api/v1/public/certificates/verify/{verify_code}/pdf"),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(pdf.starts_with(b"%PDF-1.4"));

    // Re-completing lesson does not duplicate certificate (idempotent)
    let (status, _) = call(
        &router,
        "PATCH",
        &format!("/api/v1/lessons/{lesson_id}/progress"),
        Some(&student.token),
        Some(json!({ "watched_seconds": 900, "completed": true })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let (_, certs_after) = call(
        &router,
        "GET",
        "/api/v1/certificates?per_page=50",
        Some(&student.token),
        None,
    )
    .await;
    let matching_count = certs_after["data"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|c| c["course_id"].as_str() == Some(course_id.as_str()))
        .count();
    assert_eq!(matching_count, 1);
}
