use axum::{
    Router,
    body::Body,
    http::{Request, StatusCode, header},
};
use chrono::{Duration, Utc};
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

async fn login_as(router: &Router, email: &str) -> String {
    let (status, body) = call(
        router,
        "POST",
        "/api/v1/auth/login",
        None,
        Some(json!({ "email": email, "password": "password123" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "login failed for {email}: {body}");
    body["data"]["access_token"]
        .as_str()
        .unwrap()
        .to_string()
}

struct TestUser {
    token: String,
    #[allow(dead_code)]
    user_id: Uuid,
    full_name: String,
}

async fn register_user(router: &Router, role: &str, label: &str) -> TestUser {
    let unique = Uuid::new_v4().simple().to_string();
    let suffix = &unique[..10];
    let email = format!("{label}.{suffix}@phase3.test");
    let full_name = format!("Pengguna Phase3 {label} {suffix}");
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
            "role": role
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

fn find_by_id<'a>(items: &'a Value, id: &str) -> Option<&'a Value> {
    items
        .as_array()?
        .iter()
        .find(|item| item["id"].as_str() == Some(id))
}

#[tokio::test]
async fn test_phase3_career_assessment_privacy_and_advisor_review() {
    let (_ctx, router) = boot_app().await;
    let student = register_user(&router, "student", "asesmen").await;
    let other_student = register_user(&router, "student", "asesmenlain").await;
    let advisor_token = login_as(&router, "advisor@genmatika.id").await;

    // 1. Assessment instrument catalog
    let (status, body) = call(
        &router,
        "GET",
        "/api/v1/career/assessment-types",
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "assessment types: {body}");
    let types = &body["data"];
    let riasec = types
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["code"] == "riasec")
        .expect("riasec type seeded");
    assert_eq!(riasec["dimensions"].as_array().unwrap().len(), 6);
    assert_eq!(riasec["items_count"].as_i64().unwrap(), 12);

    // Reference database is readable by any authenticated user
    let (status, refs_body) = call(
        &router,
        "GET",
        "/api/v1/career/references",
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "references: {refs_body}");
    assert!(!refs_body["data"].as_array().unwrap().is_empty());

    // Advisor cannot take the student assessment
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/career/assessments/riasec/start",
        Some(&advisor_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // 2. Start RIASEC session
    let (status, start_body) = call(
        &router,
        "POST",
        "/api/v1/career/assessments/riasec/start",
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "start: {start_body}");
    let session_id = start_body["data"]["session_id"].as_str().unwrap().to_string();
    let items = start_body["data"]["items"].as_array().unwrap();
    assert_eq!(items.len(), 12);
    for item in items {
        assert!(item.get("scoring_config").is_none(), "scoring config must not leak");
    }

    // 3. Incomplete submission is rejected
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/career/sessions/{session_id}/submit"),
        Some(&student.token),
        Some(json!({ "responses": [] })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);

    // 4. Submit valid responses: R is strongly endorsed including reverse-scored item
    let responses: Vec<Value> = items
        .iter()
        .map(|item| {
            let value = if item["dimension_code"] == "R" {
                if item["order_index"] == 2 { 1 } else { 5 }
            } else {
                5
            };
            json!({ "item_id": item["id"], "value": value })
        })
        .collect();
    let (status, submit_body) = call(
        &router,
        "POST",
        &format!("/api/v1/career/sessions/{session_id}/submit"),
        Some(&student.token),
        Some(json!({ "responses": responses })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "submit: {submit_body}");
    let result = &submit_body["data"];
    let result_id = result["id"].as_str().unwrap().to_string();
    assert_eq!(result["assessment_type_code"], "riasec");
    assert!(
        result["summary_text"]
            .as_str()
            .unwrap()
            .contains("indikatif")
    );
    assert!(
        result["career_roadmap"]["disclaimer"]
            .as_str()
            .unwrap()
            .contains("bukan keputusan mutlak")
    );
    let top = &result["dimension_scores"][0];
    assert_eq!(top["dimension_code"], "R");
    assert!((top["score"].as_f64().unwrap() - 100.0).abs() < 0.01);
    let recs = result["recommendations"].as_array().unwrap();
    assert!(!recs.is_empty());
    assert!(
        recs.iter().any(|r| r["recommended_course_id"].is_string()),
        "at least one recommendation should point to a GENMATIKA course: {recs:?}"
    );

    // Re-submitting a completed session is rejected
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/career/sessions/{session_id}/submit"),
        Some(&student.token),
        Some(json!({ "responses": responses })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // 5. Privacy: another student cannot read the private result
    let (status, _) = call(
        &router,
        "GET",
        &format!("/api/v1/career/results/{result_id}"),
        Some(&other_student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN, "private results leak");
    let (status, list_body) = call(
        &router,
        "GET",
        "/api/v1/career/results",
        Some(&other_student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(list_body["meta"]["total"].as_i64().unwrap(), 0);

    // Student cannot review their own result
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/career/results/{result_id}/review"),
        Some(&student.token),
        Some(json!({ "advisor_notes": "Mencoba meninjau sendiri" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // 6. Advisor can list/read and review
    let (status, advisor_list) = call(
        &router,
        "GET",
        &format!("/api/v1/career/results?search={}", &student.full_name.replace(' ', "%20")),
        Some(&advisor_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "advisor list: {advisor_list}");
    assert!(
        advisor_list["data"]
            .as_array()
            .unwrap()
            .iter()
            .any(|r| r["id"] == result_id),
        "advisor should see student's result in private review queue"
    );
    let (status, review_body) = call(
        &router,
        "POST",
        &format!("/api/v1/career/results/{result_id}/review"),
        Some(&advisor_token),
        Some(json!({
            "advisor_notes": "Kekuatan analitis sangat baik. Lanjutkan dengan proyek data dan pertimbangkan jurusan Teknik Informatika."
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "review: {review_body}");
    assert_eq!(review_body["data"]["review_status"], "reviewed");
    assert_eq!(review_body["data"]["reviewer_name"], "Dewi Lestari, S.Psi");

    let (status, own_result) = call(
        &router,
        "GET",
        &format!("/api/v1/career/results/{result_id}"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(own_result["data"]["review_status"], "reviewed");
    assert!(
        own_result["data"]["advisor_notes"]
            .as_str()
            .unwrap()
            .contains("analitis")
    );

    // 7. Completing first assessment awards career_explorer points/badge
    let (status, achievements) = call(
        &router,
        "GET",
        "/api/v1/users/me/achievements",
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "achievements: {achievements}");
    assert!(achievements["data"]["total_points"].as_i64().unwrap() >= 40);
    let explorer = achievements["data"]["achievements"]
        .as_array()
        .unwrap()
        .iter()
        .find(|a| a["code"] == "career_explorer")
        .expect("career_explorer achievement seeded");
    assert_eq!(explorer["earned"], true);
}

#[tokio::test]
async fn test_phase3_alumni_pdp_gate_talent_and_job_board() {
    let (_ctx, router) = boot_app().await;
    let recruiter_token = login_as(&router, "recruiter@genmatika.id").await;
    let alumni = register_user(&router, "alumni", "alumni").await;
    let student = register_user(&router, "student", "pelamar").await;
    let unique = Uuid::new_v4().simple().to_string();
    let suffix = &unique[..10];
    let unique_skill = format!("SkillUnik{suffix}");
    let unique_company = format!("PT Uji Phase3 {suffix}");

    // Student (below 18, no alumni role) cannot create an alumni profile
    let (status, _) = call(
        &router,
        "PUT",
        "/api/v1/alumni/profile",
        Some(&student.token),
        Some(json!({ "headline": "Siswa aktif" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // New alumni has no profile yet
    let (status, body) = call(
        &router,
        "GET",
        "/api/v1/alumni/profile",
        Some(&alumni.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["data"].is_null());

    // Public visibility without explicit consent must be rejected
    let (status, _) = call(
        &router,
        "PUT",
        "/api/v1/alumni/profile",
        Some(&alumni.token),
        Some(json!({
            "graduation_batch": 2025,
            "headline": "Junior Backend Engineer",
            "current_role": "Backend Intern",
            "company_or_campus": "PT Uji Nusantara",
            "city": "Bandung",
            "bio": "Alumni yang fokus pada pengembangan layanan backend.",
            "skills": [unique_skill, "Rust"],
            "is_open_to_work": true,
            "is_public_profile": true
        })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Save private profile (default is_public_profile = false)
    let (status, profile_body) = call(
        &router,
        "PUT",
        "/api/v1/alumni/profile",
        Some(&alumni.token),
        Some(json!({
            "graduation_batch": 2025,
            "headline": "Junior Backend Engineer",
            "current_role": "Backend Intern",
            "company_or_campus": "PT Uji Nusantara",
            "city": "Bandung",
            "bio": "Alumni yang fokus pada pengembangan layanan backend.",
            "skills": [unique_skill, "Rust"],
            "is_open_to_work": true
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "profile upsert: {profile_body}");
    let profile_id = profile_body["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(profile_body["data"]["is_public_profile"], false);
    assert_eq!(profile_body["data"]["eligible_for_public"], true);
    assert_eq!(profile_body["data"]["public_consent_granted"], false);
    assert_eq!(profile_body["data"]["current_role"], "Backend Intern");

    // Portfolio CRUD + ownership
    let (status, portfolio_body) = call(
        &router,
        "POST",
        "/api/v1/alumni/portfolios",
        Some(&alumni.token),
        Some(json!({
            "title": format!("Proyek API {suffix}"),
            "summary": "Layanan REST untuk manajemen pembelajaran.",
            "category": "project",
            "tech_stack": ["Rust", "PostgreSQL"],
            "repo_url": "https://github.com/example/proyek-phase3",
            "is_featured": true
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "portfolio create: {portfolio_body}");
    let portfolio_id = portfolio_body["data"]["id"].as_str().unwrap().to_string();
    let (status, _) = call(
        &router,
        "PUT",
        &format!("/api/v1/alumni/portfolios/{portfolio_id}"),
        Some(&student.token),
        Some(json!({ "title": "Ambil alih" })),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, updated_portfolio) = call(
        &router,
        "PUT",
        &format!("/api/v1/alumni/portfolios/{portfolio_id}"),
        Some(&alumni.token),
        Some(json!({
            "title": format!("Proyek API {suffix} v2"),
            "summary": "Diperbarui dengan pengujian integrasi.",
            "category": "project",
            "tech_stack": ["Rust", "PostgreSQL", "Axum"],
            "repo_url": "https://github.com/example/proyek-phase3",
            "is_featured": true
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "portfolio update: {updated_portfolio}");
    assert_eq!(updated_portfolio["data"]["title"], format!("Proyek API {suffix} v2"));
    // Invalid URL rejected
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/alumni/portfolios",
        Some(&alumni.token),
        Some(json!({ "title": "Tautan salah", "project_url": "javascript:alert(1)" })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);

    // Before consent: invisible publicly and to recruiter talent search
    let (status, _) = call(
        &router,
        "GET",
        &format!("/api/v1/public/alumni/{profile_id}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, body) = call(
        &router,
        "GET",
        &format!("/api/v1/public/alumni?skill={unique_skill}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["meta"]["total"].as_i64().unwrap(), 0);
    let (status, body) = call(
        &router,
        "GET",
        &format!("/api/v1/talent?skill={unique_skill}"),
        Some(&recruiter_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["meta"]["total"].as_i64().unwrap(), 0);

    // Grant explicit PDP opt-in consent then enable public visibility
    let (status, consent_body) = call(
        &router,
        "POST",
        "/api/v1/users/me/consents",
        Some(&alumni.token),
        Some(json!({
            "consent_type": "alumni_public_showcase",
            "is_granted": true
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "consent: {consent_body}");
    let (status, vis_body) = call(
        &router,
        "POST",
        "/api/v1/alumni/visibility",
        Some(&alumni.token),
        Some(json!({ "is_public": true })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "visibility: {vis_body}");
    assert_eq!(vis_body["data"]["is_public_profile"], true);

    // Public showcase & recruiter talent now include the opted-in profile
    let (status, public_list) = call(
        &router,
        "GET",
        &format!("/api/v1/public/alumni?skill={unique_skill}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(public_list["meta"]["total"].as_i64().unwrap(), 1);
    let public_detail = call(
        &router,
        "GET",
        &format!("/api/v1/public/alumni/{profile_id}"),
        None,
        None,
    )
    .await;
    assert_eq!(public_detail.0, StatusCode::OK, "public detail: {}", public_detail.1);
    assert_eq!(public_detail.1["data"]["portfolios"].as_array().unwrap().len(), 1);
    assert_eq!(public_detail.1["data"]["verified_certificates"].as_array().unwrap().len(), 0);

    // Demo seeded alumni should be discoverable with verified E-Sertifikat
    let (status, demo_list) = call(&router, "GET", "/api/v1/public/alumni?search=Dimas", None, None).await;
    assert_eq!(status, StatusCode::OK, "demo public alumni: {demo_list}");
    let demo = demo_list["data"]
        .as_array()
        .unwrap()
        .iter()
        .find(|a| a["full_name"] == "Dimas Prakoso")
        .expect("seeded demo alumni must be visible");
    assert!(demo["is_public_profile"].as_bool().unwrap());
    let demo_id = demo["id"].as_str().unwrap();
    let (status, demo_detail) = call(
        &router,
        "GET",
        &format!("/api/v1/public/alumni/{demo_id}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "demo alumni detail: {demo_detail}");
    assert!(!demo_detail["data"]["verified_certificates"]
        .as_array()
        .unwrap()
        .is_empty());

    // Students cannot use recruiter talent search
    let (status, _) = call(
        &router,
        "GET",
        &format!("/api/v1/talent?skill={unique_skill}"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, talent_list) = call(
        &router,
        "GET",
        &format!("/api/v1/talent?skill={unique_skill}&open_to_work=true"),
        Some(&recruiter_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "talent: {talent_list}");
    assert_eq!(talent_list["meta"]["total"].as_i64().unwrap(), 1);
    let (status, talent_detail) = call(
        &router,
        "GET",
        &format!("/api/v1/talent/{profile_id}"),
        Some(&recruiter_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "talent detail: {talent_detail}");
    assert_eq!(talent_detail["data"]["skills"][0], unique_skill);

    // ---- Job Board ----
    let (status, jobs_body) = call(&router, "GET", "/api/v1/jobs", None, None).await;
    assert_eq!(status, StatusCode::OK, "jobs: {jobs_body}");
    assert!(jobs_body["meta"]["total"].as_i64().unwrap() >= 3);
    let (status, partners_body) = call(&router, "GET", "/api/v1/industry-partners", None, None).await;
    assert_eq!(status, StatusCode::OK, "partners: {partners_body}");
    assert!(!partners_body["data"].as_array().unwrap().is_empty());

    let deadline = (Utc::now() + Duration::days(14)).to_rfc3339();
    // Students cannot post jobs
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/jobs",
        Some(&student.token),
        Some(json!({
            "company_name": unique_company,
            "title": "Pekerjaan Liar",
            "job_type": "internship",
            "work_mode": "remote",
            "location": "Bandung"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, job_body) = call(
        &router,
        "POST",
        "/api/v1/jobs",
        Some(&recruiter_token),
        Some(json!({
            "company_name": unique_company,
            "industry_sector": "Teknologi",
            "company_city": "Bandung",
            "title": format!("Magang Backend {suffix}"),
            "job_type": "internship",
            "work_mode": "remote",
            "location": "Bandung (Remote)",
            "description": "Membangun layanan backend Rust dan PostgreSQL.",
            "required_skills": ["Rust", "SQL"],
            "deadline_at": deadline
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "create job: {job_body}");
    let job_id = job_body["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(job_body["data"]["status"], "open");

    let (status, job_detail) = call(&router, "GET", &format!("/api/v1/jobs/{job_id}"), None, None).await;
    assert_eq!(status, StatusCode::OK, "job detail: {job_detail}");
    assert_eq!(job_detail["data"]["has_applied"], false);

    // Recruiter cannot apply
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/jobs/{job_id}/apply"),
        Some(&recruiter_token),
        Some(json!({ "cover_note": "Melamar sendiri" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Alumni applies using opt-in public profile/portfolio
    let (status, apply_body) = call(
        &router,
        "POST",
        &format!("/api/v1/jobs/{job_id}/apply"),
        Some(&alumni.token),
        Some(json!({ "cover_note": "Saya tertarik mengembangkan layanan backend." })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "apply: {apply_body}");
    let application_id = apply_body["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(apply_body["data"]["status"], "applied");
    assert_eq!(apply_body["data"]["applicant_public_profile_id"], profile_id);
    assert_eq!(apply_body["data"]["applicant_headline"], "Junior Backend Engineer");

    // Duplicate application conflict
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/jobs/{job_id}/apply"),
        Some(&alumni.token),
        Some(json!({ "cover_note": "Kirim lagi" })),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);

    // Recruiter sees application + opted-in snapshot; student sees none
    let (status, apps_body) = call(
        &router,
        "GET",
        &format!("/api/v1/job-applications?job_posting_id={job_id}"),
        Some(&recruiter_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "recruiter applications: {apps_body}");
    assert_eq!(apps_body["meta"]["total"].as_i64().unwrap(), 1);
    let app_row = &apps_body["data"][0];
    assert_eq!(app_row["id"], application_id);
    assert_eq!(app_row["applicant_public_profile_id"], profile_id);
    let skills = app_row["applicant_skills"].as_array().unwrap();
    assert!(skills
        .iter()
        .any(|s| s.as_str() == Some(unique_skill.as_str())));
    let (status, student_apps) = call(
        &router,
        "GET",
        "/api/v1/job-applications",
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(student_apps["meta"]["total"].as_i64().unwrap(), 0);

    let (status, status_body) = call(
        &router,
        "PUT",
        &format!("/api/v1/job-applications/{application_id}/status"),
        Some(&recruiter_token),
        Some(json!({ "status": "shortlisted", "note": "Lanjut wawancara" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "status update: {status_body}");
    assert_eq!(status_body["data"]["status"], "shortlisted");
    let (status, _) = call(
        &router,
        "PUT",
        &format!("/api/v1/job-applications/{application_id}/status"),
        Some(&student.token),
        Some(json!({ "status": "accepted" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = call(
        &router,
        "PUT",
        &format!("/api/v1/job-applications/{application_id}/status"),
        Some(&recruiter_token),
        Some(json!({ "status": "bukan_status_valid" })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);

    // Draft job is invisible publicly, visible to owner recruiter with mine=true
    let (status, draft_body) = call(
        &router,
        "POST",
        "/api/v1/jobs",
        Some(&recruiter_token),
        Some(json!({
            "company_name": unique_company,
            "title": format!("Draft Lowongan {suffix}"),
            "job_type": "part_time",
            "work_mode": "hybrid",
            "location": "Jakarta",
            "description": "Masih draf internal.",
            "status": "draft"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "draft job: {draft_body}");
    let draft_id = draft_body["data"]["id"].as_str().unwrap().to_string();
    let (status, _) = call(&router, "GET", &format!("/api/v1/jobs/{draft_id}"), None, None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, mine) = call(
        &router,
        "GET",
        &format!("/api/v1/jobs?mine=true&search={suffix}"),
        Some(&recruiter_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "my jobs: {mine}");
    assert!(mine["data"].as_array().unwrap().iter().any(|j| j["id"] == draft_id));

    // Closing a job blocks new applications and hides it publicly
    let (status, closed_body) = call(
        &router,
        "PUT",
        &format!("/api/v1/jobs/{job_id}"),
        Some(&recruiter_token),
        Some(json!({ "status": "closed" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "close job: {closed_body}");
    let (status, _) = call(&router, "GET", &format!("/api/v1/jobs/{job_id}"), None, None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, _) = call(
        &router,
        "POST",
        &format!("/api/v1/jobs/{job_id}/apply"),
        Some(&student.token),
        Some(json!({ "cover_note": "Terlambat" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // ---- PDP revocation: hiding profile also revokes consent and blocks all exposure ----
    let (status, hidden_body) = call(
        &router,
        "POST",
        "/api/v1/alumni/visibility",
        Some(&alumni.token),
        Some(json!({ "is_public": false })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "hide: {hidden_body}");
    assert_eq!(hidden_body["data"]["is_public_profile"], false);
    assert_eq!(hidden_body["data"]["public_consent_granted"], false);

    let (status, _) = call(
        &router,
        "GET",
        &format!("/api/v1/public/alumni/{profile_id}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, body) = call(
        &router,
        "GET",
        &format!("/api/v1/public/alumni?skill={unique_skill}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["meta"]["total"].as_i64().unwrap(), 0);
    let (status, body) = call(
        &router,
        "GET",
        &format!("/api/v1/talent?skill={unique_skill}"),
        Some(&recruiter_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["meta"]["total"].as_i64().unwrap(), 0);

    // Existing application snapshots must also disappear after revocation
    let (status, apps_after) = call(
        &router,
        "GET",
        &format!("/api/v1/job-applications?job_posting_id={job_id}"),
        Some(&recruiter_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let app_after = &apps_after["data"][0];
    assert!(app_after["applicant_public_profile_id"].is_null());
    assert!(app_after["applicant_headline"].is_null());
    assert!(app_after["applicant_skills"].as_array().unwrap().is_empty());

    // Without explicit consent, visibility cannot be re-enabled
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/alumni/visibility",
        Some(&alumni.token),
        Some(json!({ "is_public": true })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Re-opt-in works and restores visibility
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/users/me/consents",
        Some(&alumni.token),
        Some(json!({ "consent_type": "alumni_public_showcase", "is_granted": true })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/alumni/visibility",
        Some(&alumni.token),
        Some(json!({ "is_public": true })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = call(
        &router,
        "GET",
        &format!("/api/v1/public/alumni/{profile_id}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn test_phase3_inspire_quotes_stories_reflections_gamification_and_moderation() {
    let (_ctx, router) = boot_app().await;
    let editor_token = login_as(&router, "content_editor@genmatika.id").await;
    let student = register_user(&router, "student", "inspire").await;
    let other_student = register_user(&router, "student", "inspirelain").await;
    let suffix = &Uuid::new_v4().simple().to_string()[..10];

    // Public daily quote and published stories
    let (status, daily) = call(&router, "GET", "/api/v1/inspire/quotes/daily", None, None).await;
    assert_eq!(status, StatusCode::OK, "daily quote: {daily}");
    assert_eq!(daily["data"]["quote"]["type"], "quote");
    assert!(daily["data"]["share_text"].as_str().unwrap().contains("#GENMATIKA"));
    let (status, quotes_body) = call(&router, "GET", "/api/v1/inspire/quotes", None, None).await;
    assert_eq!(status, StatusCode::OK);
    assert!(quotes_body["meta"]["total"].as_i64().unwrap() >= 5);
    let (status, stories_body) = call(&router, "GET", "/api/v1/inspire/stories", None, None).await;
    assert_eq!(status, StatusCode::OK, "stories: {stories_body}");
    assert!(stories_body["meta"]["total"].as_i64().unwrap() >= 3);
    assert!(
        stories_body["data"][0]["youtube_video_id"].is_string(),
        "seeded success stories must include YouTube embed id"
    );

    // Non-editors cannot create content
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/inspire/quotes",
        Some(&student.token),
        Some(json!({ "content": "Kutipan tidak sah" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/inspire/challenges",
        Some(&student.token),
        Some(json!({ "title": "Tantangan tidak sah" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Editor quote CRUD + draft invisibility
    let quote_text = format!("Kutipan Phase3 {suffix}: terus belajar dan berbagi.");
    let (status, quote_body) = call(
        &router,
        "POST",
        "/api/v1/inspire/quotes",
        Some(&editor_token),
        Some(json!({
            "content": quote_text,
            "author_name": "Editor Phase3",
            "theme_category": "motivasi",
            "is_featured": true
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "create quote: {quote_body}");
    let quote_id = quote_body["data"]["id"].as_str().unwrap().to_string();
    let (status, updated_quote) = call(
        &router,
        "PUT",
        &format!("/api/v1/inspire/quotes/{quote_id}"),
        Some(&editor_token),
        Some(json!({ "content": format!("{quote_text} (v2)"), "author_name": "Editor Phase3" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "update quote: {updated_quote}");
    assert!(updated_quote["data"]["content"].as_str().unwrap().ends_with("(v2)"));
    let (status, _draft_quote) = call(
        &router,
        "POST",
        "/api/v1/inspire/quotes",
        Some(&editor_token),
        Some(json!({ "content": format!("Kutipan draf {suffix}"), "status": "draft" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let (status, search_quotes) = call(
        &router,
        "GET",
        &format!("/api/v1/inspire/quotes?search={suffix}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let quote_rows = search_quotes["data"].as_array().unwrap();
    assert!(quote_rows.iter().any(|q| q["id"] == quote_id));
    assert!(
        !quote_rows
            .iter()
            .any(|q| q["content"].as_str().unwrap_or("").contains("Kutipan draf")),
        "draft quotes must not be publicly listed"
    );

    // Editor story with YouTube embedding + validation
    let (status, story_body) = call(
        &router,
        "POST",
        "/api/v1/inspire/stories",
        Some(&editor_token),
        Some(json!({
            "title": format!("Kisah Sukses Phase3 {suffix}"),
            "content": "Berbagi pengalaman membangun portofolio dan berkolaborasi dalam proyek nyata.",
            "author_name": "Tim Phase3",
            "video_embed_url": "https://youtu.be/dQw4w9WgXcQ"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "create story: {story_body}");
    let story_id = story_body["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(story_body["data"]["youtube_video_id"], "dQw4w9WgXcQ");
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/inspire/stories",
        Some(&editor_token),
        Some(json!({
            "title": "Video Invalid",
            "content": "Isi cerita yang cukup panjang.",
            "video_embed_url": "https://example.com/bukan-youtube"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    let (status, draft_story) = call(
        &router,
        "POST",
        "/api/v1/inspire/stories",
        Some(&editor_token),
        Some(json!({
            "title": format!("Kisah Draf {suffix}"),
            "content": "Belum siap dipublikasikan.",
            "status": "draft"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let draft_story_id = draft_story["data"]["id"].as_str().unwrap().to_string();
    let (status, _) = call(
        &router,
        "GET",
        &format!("/api/v1/inspire/stories/{draft_story_id}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    // Challenges: seeded active list + editor create/update + draft hidden
    let (status, challenges_body) = call(&router, "GET", "/api/v1/inspire/challenges", None, None).await;
    assert_eq!(status, StatusCode::OK, "challenges: {challenges_body}");
    assert!(challenges_body["meta"]["total"].as_i64().unwrap() >= 3);

    let start_date = (Utc::now() - Duration::hours(1)).to_rfc3339();
    let end_date = (Utc::now() + Duration::days(3)).to_rfc3339();
    let challenge_title = format!("Tantangan Phase3 {suffix}");
    let (status, challenge_body) = call(
        &router,
        "POST",
        "/api/v1/inspire/challenges",
        Some(&editor_token),
        Some(json!({
            "title": challenge_title,
            "description": "Tuliskan refleksi tentang satu hal baru yang dipelajari hari ini.",
            "start_date": start_date,
            "end_date": end_date,
            "points_reward": 35
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "create challenge: {challenge_body}");
    let challenge_id = challenge_body["data"]["id"].as_str().unwrap().to_string();
    assert_eq!(challenge_body["data"]["points_reward"], 35);

    let draft_challenge_title = format!("Tantangan Draf {suffix}");
    let (status, draft_challenge) = call(
        &router,
        "POST",
        "/api/v1/inspire/challenges",
        Some(&editor_token),
        Some(json!({
            "title": draft_challenge_title,
            "description": "Masih konsep.",
            "start_date": start_date,
            "end_date": end_date,
            "status": "draft"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "draft challenge: {draft_challenge}");
    let draft_challenge_id = draft_challenge["data"]["id"].as_str().unwrap().to_string();
    let (status, public_search) = call(
        &router,
        "GET",
        &format!("/api/v1/inspire/challenges?search={suffix}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(
        public_search["data"]
            .as_array()
            .unwrap()
            .iter()
            .any(|c| c["id"] == challenge_id)
    );
    assert!(!public_search["data"]
        .as_array()
        .unwrap()
        .iter()
        .any(|c| c["id"] == draft_challenge_id));
    let (status, editor_draft_search) = call(
        &router,
        "GET",
        &format!("/api/v1/inspire/challenges?status=draft&search={suffix}"),
        Some(&editor_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(editor_draft_search["data"]
        .as_array()
        .unwrap()
        .iter()
        .any(|c| c["id"] == draft_challenge_id));

    // Student sees participation state
    let (status, my_challenges) = call(
        &router,
        "GET",
        &format!("/api/v1/inspire/challenges?search={suffix}"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let challenge_row = find_by_id(&my_challenges["data"], &challenge_id).unwrap();
    assert_eq!(challenge_row["has_submitted"], false);

    // Reflection journal + challenge completion + points/achievements
    let (status, first_reflection) = call(
        &router,
        "POST",
        "/api/v1/inspire/reflections",
        Some(&student.token),
        Some(json!({
            "content": "Hari ini saya belajar membuat prompt terstruktur untuk merangkum materi.",
            "mood_tag": "senang"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "first reflection: {first_reflection}");
    assert_eq!(first_reflection["data"]["points_awarded"], 10);
    let first_id = first_reflection["data"]["id"].as_str().unwrap().to_string();

    let (status, challenge_reflection) = call(
        &router,
        "POST",
        "/api/v1/inspire/reflections",
        Some(&student.token),
        Some(json!({
            "challenge_id": challenge_id,
            "content": "Saya menyelesaikan tantangan dengan menuliskan tiga pelajaran baru.",
            "mood_tag": "bangga"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "challenge reflection: {challenge_reflection}");
    assert_eq!(challenge_reflection["data"]["points_awarded"], 35);
    assert_eq!(challenge_reflection["data"]["challenge_title"], challenge_title);

    // Duplicate challenge submission & validation errors
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/inspire/reflections",
        Some(&student.token),
        Some(json!({ "challenge_id": challenge_id, "content": "Kirim ulang refleksi tantangan." })),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/inspire/reflections",
        Some(&student.token),
        Some(json!({ "content": "abc" })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);

    // Reflections are private
    let (status, reflections_body) = call(
        &router,
        "GET",
        "/api/v1/inspire/reflections",
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "reflections: {reflections_body}");
    assert_eq!(reflections_body["meta"]["total"].as_i64().unwrap(), 2);
    let (status, other_reflections) = call(
        &router,
        "GET",
        "/api/v1/inspire/reflections",
        Some(&other_student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(other_reflections["meta"]["total"].as_i64().unwrap(), 0);

    // Participation state updates
    let (status, my_challenges_after) = call(
        &router,
        "GET",
        &format!("/api/v1/inspire/challenges?search={suffix}"),
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let challenge_row = find_by_id(&my_challenges_after["data"], &challenge_id).unwrap();
    assert_eq!(challenge_row["has_submitted"], true);
    assert!(challenge_row["my_reflection_id"].is_string());

    // Gamification summary: 10 + 20 (first_reflection) + 35 + 30 (challenge_complete) = 95
    let (status, achievements) = call(
        &router,
        "GET",
        "/api/v1/users/me/achievements",
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "achievements: {achievements}");
    let data = &achievements["data"];
    assert_eq!(data["total_points"].as_i64().unwrap(), 95);
    assert_eq!(data["reflection_count"].as_i64().unwrap(), 2);
    assert_eq!(data["challenge_completion_count"].as_i64().unwrap(), 1);
    assert_eq!(data["current_streak_days"].as_i64().unwrap(), 1);
    assert_eq!(data["longest_streak_days"].as_i64().unwrap(), 1);
    assert_eq!(data["level"], 1);
    let earned_codes: Vec<&str> = data["achievements"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|a| a["earned"] == true)
        .filter_map(|a| a["code"].as_str())
        .collect();
    assert!(earned_codes.contains(&"first_reflection"));
    assert!(earned_codes.contains(&"challenge_complete"));
    assert!(data["recent_points"].as_array().unwrap().len() >= 4);
    let _ = first_id;

    // Challenge update by editor
    let (status, updated_challenge) = call(
        &router,
        "PUT",
        &format!("/api/v1/inspire/challenges/{challenge_id}"),
        Some(&editor_token),
        Some(json!({ "status": "completed" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "update challenge: {updated_challenge}");
    assert_eq!(updated_challenge["data"]["status"], "completed");

    // Reporting & moderation queue
    let (status, report_body) = call(
        &router,
        "POST",
        "/api/v1/inspire/reports",
        Some(&student.token),
        Some(json!({
            "target_type": "motivation",
            "target_id": story_id,
            "reason": format!("Konten tidak relevan dan perlu ditinjau {suffix}")
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "report: {report_body}");
    let report_id = report_body["data"]["id"].as_str().unwrap().to_string();
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/inspire/reports",
        Some(&student.token),
        Some(json!({
            "target_type": "motivation",
            "target_id": story_id,
            "reason": "Laporan ganda untuk konten yang sama"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
    let (status, _) = call(
        &router,
        "POST",
        "/api/v1/inspire/reports",
        Some(&student.token),
        Some(json!({
            "target_type": "motivation",
            "target_id": Uuid::new_v4().to_string(),
            "reason": "Target tidak ada"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (status, _) = call(
        &router,
        "GET",
        "/api/v1/inspire/reports",
        Some(&student.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, reports_body) = call(
        &router,
        "GET",
        "/api/v1/inspire/reports?status=open",
        Some(&editor_token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "reports: {reports_body}");
    let report_row = find_by_id(&reports_body["data"], &report_id).expect("report in queue");
    assert_eq!(report_row["status"], "open");
    assert!(report_row["target_preview"].is_string());

    let (status, resolve_body) = call(
        &router,
        "PUT",
        &format!("/api/v1/inspire/reports/{report_id}/resolve"),
        Some(&editor_token),
        Some(json!({
            "status": "resolved",
            "resolution_note": "Konten diturunkan setelah peninjauan moderator.",
            "take_down": true
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "resolve: {resolve_body}");
    assert_eq!(resolve_body["data"]["status"], "resolved");
    assert_eq!(resolve_body["data"]["resolver_name"], "Sekar Inspirasi");

    // Taken down story is no longer publicly available
    let (status, _) = call(
        &router,
        "GET",
        &format!("/api/v1/inspire/stories/{story_id}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, stories_after) = call(
        &router,
        "GET",
        &format!("/api/v1/inspire/stories?search={suffix}"),
        None,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(!stories_after["data"]
        .as_array()
        .unwrap()
        .iter()
        .any(|s| s["id"] == story_id));
}
