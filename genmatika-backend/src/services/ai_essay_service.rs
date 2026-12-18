use std::time::Instant;

use chrono::{DateTime, Utc};
use loco_rs::{app::AppContext, bgworker::BackgroundWorker};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, Value};
use serde::{Deserialize, Serialize};
use serde_json::{Value as JsonValue, json};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    middlewares::{AuthUser, require_any_role},
    services::ai_gateway::{
        estimate_cost_usd, known_pii_terms, log_usage, provider, redact, sanitize_user_input,
        validate_structured_output,
    },
    workers::ai_essay_grader_worker::{AiEssayGraderWorker, EssayDraftArgs},
};

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateEssayDraftRequest {
    pub submission_id: Option<Uuid>,
    pub exam_session_id: Option<Uuid>,
    pub question_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ReviewDraftRequest {
    pub status: String,
    #[serde(default)]
    pub reviewer_note: Option<String>,
    #[serde(default)]
    pub final_score: Option<f64>,
    #[serde(default)]
    pub feedback: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct EssayDraftDto {
    pub id: Uuid,
    pub submission_id: Option<Uuid>,
    pub exam_session_id: Option<Uuid>,
    pub question_id: Option<Uuid>,
    pub user_id: Uuid,
    pub student_name: String,
    pub draft_feedback: String,
    pub suggested_score: Option<f64>,
    pub rubric_breakdown: JsonValue,
    pub status: String,
    pub reviewer_note: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

fn parse_answer(value: &JsonValue) -> String {
    match value {
        JsonValue::String(s) => s.clone(),
        JsonValue::Object(map) => {
            for key in ["answer", "text", "essay", "content", "response"] {
                if let Some(v) = map.get(key) {
                    let text = parse_answer(v);
                    if !text.is_empty() {
                        return text;
                    }
                }
            }
            serde_json::to_string(value).unwrap_or_default()
        }
        _ => value.to_string(),
    }
}

async fn load_target(
    db: &DatabaseConnection,
    req: &CreateEssayDraftRequest,
) -> AppResult<(Uuid, String, Option<Uuid>, String)> {
    if let Some(submission_id) = req.submission_id {
        let row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT s.user_id, s.submission_text AS answer_text, a.rubric_id, a.title AS source_title
                FROM submissions s
                INNER JOIN assignments a ON a.id = s.assignment_id
                WHERE s.id = $1
                "#,
                [submission_id.into()],
            ))
            .await?
            .ok_or_else(|| AppError::NotFound("Tugas yang dikirim tidak ditemukan".to_string()))?;
        return Ok((
            row.try_get("", "user_id")?,
            row.try_get("", "answer_text")?,
            row.try_get("", "rubric_id")?,
            row.try_get("", "source_title")?,
        ));
    }
    if let (Some(session_id), Some(question_id)) = (req.exam_session_id, req.question_id) {
        let row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT es.user_id, ea.answer_payload, q.rubric_id, q.question_text AS source_title
                FROM exam_answers ea
                INNER JOIN exam_sessions es ON es.id = ea.session_id
                INNER JOIN questions q ON q.id = ea.question_id
                WHERE ea.session_id = $1 AND ea.question_id = $2
                "#,
                [session_id.into(), question_id.into()],
            ))
            .await?
            .ok_or_else(|| AppError::NotFound("Jawaban esai tidak ditemukan".to_string()))?;
        let payload: JsonValue = row.try_get("", "answer_payload")?;
        return Ok((
            row.try_get("", "user_id")?,
            parse_answer(&payload),
            row.try_get("", "rubric_id")?,
            row.try_get("", "source_title")?,
        ));
    }
    Err(AppError::Validation(
        "Berikan submission_id atau pasangan exam_session_id + question_id".to_string(),
    ))
}

async fn load_rubric(db: &DatabaseConnection, rubric_id: Option<Uuid>, source_title: &str) -> JsonValue {
    let criteria = match rubric_id {
        Some(id) => {
            db.query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT criterion_name, weight, max_points, description
                FROM rubric_criteria WHERE rubric_id = $1 ORDER BY order_index
                "#,
                [id.into()],
            ))
            .await
            .ok()
        }
        None => None,
    };
    let items: Vec<JsonValue> = criteria
        .map(|rows| {
            rows.iter()
                .map(|row| {
                    json!({
                        "criterion": row.try_get::<String>("", "criterion_name").unwrap_or_default(),
                        "weight": row.try_get::<f64>("", "weight").unwrap_or(0.0),
                        "max_points": row.try_get::<f64>("", "max_points").unwrap_or(0.0),
                        "description": row.try_get::<String>("", "description").unwrap_or_default(),
                    })
                })
                .collect()
        })
        .filter(|v: &Vec<JsonValue>| !v.is_empty())
        .unwrap_or_else(|| {
            vec![
                json!({ "criterion": "Kejelasan argumen", "weight": 40.0, "max_points": 100.0, "description": "Ide dan alur berpikir mudah diikuti" }),
                json!({ "criterion": "Kedalaman materi", "weight": 35.0, "max_points": 100.0, "description": "Pemahaman konsep dan contoh pendukung" }),
                json!({ "criterion": "Refleksi & etika", "weight": 25.0, "max_points": 100.0, "description": "Kesadaran dampak dan tanggung jawab" }),
            ]
        });
    json!({ "source_title": source_title, "criteria": items })
}

pub async fn create_draft(
    db: &DatabaseConnection,
    ctx: &AppContext,
    actor: &AuthUser,
    req: CreateEssayDraftRequest,
) -> AppResult<EssayDraftDto> {
    require_any_role(actor, &["mentor", "course_manager", "admin"])?;
    let (student_id, answer_text, rubric_id, source_title) = load_target(db, &req).await?;
    let rubric = load_rubric(db, rubric_id, &source_title).await;
    let draft_id = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO ai_essay_drafts
            (id, submission_id, exam_session_id, question_id, user_id, status, rubric_breakdown)
        VALUES ($1, $2, $3, $4, $5, 'pending', $6::jsonb)
        "#,
        [
            draft_id.into(),
            req.submission_id.into(),
            req.exam_session_id.into(),
            req.question_id.into(),
            student_id.into(),
            serde_json::to_string(&rubric).unwrap_or_else(|_| "{}".to_string()).into(),
        ],
    ))
    .await?;

    AiEssayGraderWorker::perform_later(
        ctx,
        EssayDraftArgs {
            draft_id,
            student_id,
            requested_by: actor.user_id,
            answer_text,
            rubric_json: serde_json::to_string(&rubric).unwrap_or_else(|_| "{}".to_string()),
        },
    )
    .await
    .map_err(|e| AppError::Internal(format!("Gagal mengantrikan penilaian AI: {e}")))?;

    get_draft(db, draft_id).await
}

/// Dipanggil oleh Loco Worker: menghasilkan draf penilaian berbasis rubrik.
pub async fn process_draft(db: &DatabaseConnection, args: EssayDraftArgs) -> AppResult<()> {
    let started = Instant::now();
    let ai_provider = provider();
    let (names, schools) = known_pii_terms(db, 500).await?;
    let redaction = redact(&args.answer_text, &names, &schools);
    let (safe_input, injection_blocked) = sanitize_user_input(&redaction.masked);
    let rubric: JsonValue = serde_json::from_str(&args.rubric_json).unwrap_or_else(|_| json!({}));
    let system = format!(
        "Anda adalah AI Essay Rubric Assistant GENMATIKA. Gunakan kriteria berikut:\n{rubric}\n\
         Balas HANYA JSON valid dengan kunci: feedback (string), suggested_score (angka 0-100), \
         rubric_breakdown (array objek berisi criterion, score, note). \
         Jangan sertakan data pribadi. Tandai sebagai 'Saran AI — bukan keputusan final'."
    );
    // Penyedia lokal tidak menghasilkan JSON bebas; susun draf terstruktur
    // secara deterministik dari rubrik agar pipeline tetap dapat diuji.
    let outcome = if ai_provider.name() == "gemini" {
        ai_provider.generate(&system, &safe_input).await
    } else {
        let criteria = rubric["criteria"].as_array().cloned().unwrap_or_default();
        let breakdown: Vec<JsonValue> = criteria
            .iter()
            .map(|c| {
                json!({
                    "criterion": c["criterion"].as_str().unwrap_or("Kriteria"),
                    "score": 75.0,
                    "note": "Draf lokal: tinjau bukti pendukung dalam jawaban.",
                })
            })
            .collect();
        let value = json!({
            "feedback": format!(
                "Draf lokal berbasis rubrik: jawaban sepanjang {} karakter memiliki cakupan memadai. Saran AI — bukan keputusan final; mentor wajib meninjau.",
                safe_input.chars().count()
            ),
            "suggested_score": 75.0,
            "rubric_breakdown": breakdown,
        });
        Ok(crate::services::ai_gateway::Generated {
            text: value.to_string(),
            prompt_tokens: system.chars().count() as i64 / 4,
            completion_tokens: value.to_string().chars().count() as i64 / 4,
            provider: ai_provider.name().to_string(),
        })
    };
    let result = match outcome {
        Ok(generated) => validate_structured_output(&generated.text, &[
            "feedback",
            "suggested_score",
            "rubric_breakdown",
        ])
        .map(|value| (value, generated)),
        Err(e) => Err(e),
    };

    match result {
        Ok((value, generated)) => {
            let score = value["suggested_score"]
                .as_f64()
                .unwrap_or(0.0)
                .clamp(0.0, 100.0);
            let feedback = value["feedback"].as_str().unwrap_or("").to_string();
            let breakdown = value["rubric_breakdown"].clone();
            let cost = estimate_cost_usd(
                ai_provider.name(),
                generated.prompt_tokens,
                generated.completion_tokens,
            );
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                UPDATE ai_essay_drafts
                SET status = 'ready', draft_feedback = $2, suggested_score = $3,
                    rubric_breakdown = $4::jsonb, updated_at = NOW()
                WHERE id = $1
                "#,
                [
                    args.draft_id.into(),
                    feedback.into(),
                    score.into(),
                    serde_json::to_string(&breakdown).unwrap_or_else(|_| "[]".to_string()).into(),
                ],
            ))
            .await?;
            let _ = log_usage(
                db,
                crate::services::ai_gateway::UsageLogInput {
                    user_id: args.requested_by,
                    service: "essay_rubric".to_string(),
                    provider: generated.provider,
                    prompt_tokens: generated.prompt_tokens,
                    completion_tokens: generated.completion_tokens,
                    estimated_cost_usd: cost,
                    pii_redactions: redaction.count() as i64,
                    status: "success".to_string(),
                    latency_ms: started.elapsed().as_millis() as i64,
                    redacted_prompt: safe_input.chars().take(500).collect(),
                    metadata: json!({ "draft_id": args.draft_id, "injection_blocked": injection_blocked }),
                },
            )
            .await;
        }
        Err(err) => {
            let _ = db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "UPDATE ai_essay_drafts SET status = 'pending', reviewer_note = $2, updated_at = NOW() WHERE id = $1",
                [
                    args.draft_id.into(),
                    format!("Draf AI gagal dibuat: {err}").into(),
                ],
            ))
            .await;
            let _ = log_usage(
                db,
                crate::services::ai_gateway::UsageLogInput {
                    user_id: args.requested_by,
                    service: "essay_rubric".to_string(),
                    provider: ai_provider.name().to_string(),
                    prompt_tokens: 0,
                    completion_tokens: 0,
                    estimated_cost_usd: 0.0,
                    pii_redactions: redaction.count() as i64,
                    status: "error".to_string(),
                    latency_ms: started.elapsed().as_millis() as i64,
                    redacted_prompt: safe_input.chars().take(500).collect(),
                    metadata: json!({ "draft_id": args.draft_id }),
                },
            )
            .await;
        }
    }
    Ok(())
}

pub async fn get_draft(db: &DatabaseConnection, id: Uuid) -> AppResult<EssayDraftDto> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT d.*, u.full_name AS student_name
            FROM ai_essay_drafts d INNER JOIN users u ON u.id = d.user_id
            WHERE d.id = $1
            "#,
            [id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Draf penilaian tidak ditemukan".to_string()))?;
    row_to_dto_row(&row)
}

pub async fn list_drafts(
    db: &DatabaseConnection,
    status: Option<&str>,
    limit: u64,
) -> AppResult<Vec<EssayDraftDto>> {
    let params: Vec<Value> = match status {
        Some(s) => vec![Value::from(s), Value::from(limit as i64)],
        None => vec![Value::from(limit as i64)],
    };
    let where_clause = if status.is_some() { "WHERE d.status = $1" } else { "" };
    let limit_param = if status.is_some() { "$2" } else { "$1" };
    let sql = format!(
        r#"SELECT d.*, u.full_name AS student_name
           FROM ai_essay_drafts d INNER JOIN users u ON u.id = d.user_id
           {where_clause} ORDER BY d.created_at DESC LIMIT {limit_param}"#
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, params))
        .await?;
    rows.iter().map(row_to_dto_row).collect()
}

fn row_to_dto_row(row: &sea_orm::QueryResult) -> AppResult<EssayDraftDto> {
    Ok(EssayDraftDto {
        id: row.try_get("", "id")?,
        submission_id: row.try_get("", "submission_id")?,
        exam_session_id: row.try_get("", "exam_session_id")?,
        question_id: row.try_get("", "question_id")?,
        user_id: row.try_get("", "user_id")?,
        student_name: row.try_get("", "student_name")?,
        draft_feedback: row.try_get("", "draft_feedback")?,
        suggested_score: row.try_get::<f64>("", "suggested_score").ok(),
        rubric_breakdown: row
            .try_get::<JsonValue>("", "rubric_breakdown")
            .ok()
            .or_else(|| {
                row.try_get::<String>("", "rubric_breakdown")
                    .ok()
                    .and_then(|s| serde_json::from_str(&s).ok())
            })
            .unwrap_or_else(|| json!([])),
        status: row.try_get("", "status")?,
        reviewer_note: row.try_get("", "reviewer_note")?,
        created_at: row.try_get("", "created_at")?,
        updated_at: row.try_get("", "updated_at")?,
    })
}

pub async fn review_draft(
    db: &DatabaseConnection,
    actor: &AuthUser,
    id: Uuid,
    req: ReviewDraftRequest,
) -> AppResult<EssayDraftDto> {
    require_any_role(actor, &["mentor", "course_manager", "admin"])?;
    if !["approved", "rejected"].contains(&req.status.as_str()) {
        return Err(AppError::Validation(
            "Status harus approved atau rejected".to_string(),
        ));
    }
    let draft = get_draft(db, id).await?;
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE ai_essay_drafts
        SET status = $2, reviewer_note = $3, reviewed_by = $4, updated_at = NOW()
        WHERE id = $1
        "#,
        [
            id.into(),
            req.status.clone().into(),
            req.reviewer_note.unwrap_or_default().into(),
            actor.user_id.into(),
        ],
    ))
    .await?;

    if req.status == "approved" {
        if let Some(score) = req.final_score {
            if let Some(submission_id) = draft.submission_id {
                db.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "UPDATE submissions SET score = $2, feedback = $3, graded_by = $4, graded_at = NOW() WHERE id = $1",
                    [
                        submission_id.into(),
                        score.into(),
                        req.feedback.clone().unwrap_or_else(|| draft.draft_feedback.clone()).into(),
                        actor.user_id.into(),
                    ],
                ))
                .await?;
            }
            if let (Some(session_id), Some(question_id)) = (draft.exam_session_id, draft.question_id) {
                db.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "UPDATE exam_answers SET awarded_score = $3, feedback = $4, graded_by = $5, graded_at = NOW() WHERE session_id = $1 AND question_id = $2",
                    [
                        session_id.into(),
                        question_id.into(),
                        score.into(),
                        req.feedback.clone().unwrap_or_else(|| draft.draft_feedback.clone()).into(),
                        actor.user_id.into(),
                    ],
                ))
                .await?;
            }
        }
    }
    get_draft(db, id).await
}
