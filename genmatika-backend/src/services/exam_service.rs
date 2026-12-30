use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Duration, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, TransactionTrait, Value};
use serde::{Deserialize, Serialize};
use serde_json::{Value as JsonValue, json};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    dto::{PaginationMeta, TableQuery},
    error::{AppError, AppResult},
    middlewares::{AuthUser, require_any_role},
    services::certificate_service::{self, CertificateDto},
};

pub const GRACE_SECONDS: i64 = 5;
pub const QUESTION_TYPES: &[&str] = &[
    "multiple_choice",
    "complex_multiple_choice",
    "true_false",
    "short_answer",
    "matching",
    "essay",
];
pub const DIFFICULTIES: &[&str] = &["easy", "medium", "hard"];
pub const EXAM_TYPES: &[&str] = &["tryout", "midterm", "final", "certification"];
pub const EXAM_STATUSES: &[&str] = &["draft", "published", "archived"];
pub const CHEAT_EVENTS: &[&str] = &[
    "tab_switch",
    "window_blur",
    "fullscreen_exit",
    "copy_paste_attempt",
    "disconnect",
    "reconnect",
];

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

fn json_text(value: &JsonValue) -> String {
    serde_json::to_string(value).unwrap_or_else(|_| "{}".to_string())
}

fn is_global_exam_manager(user: &AuthUser) -> bool {
    user.has_role("super_admin") || user.has_any_role(&["admin", "exam_manager"])
}

fn require_question_manager(user: &AuthUser) -> AppResult<()> {
    require_any_role(user, &["super_admin", "admin", "exam_manager"])
}

fn require_question_reader(user: &AuthUser) -> AppResult<()> {
    require_any_role(
        user,
        &["super_admin", "admin", "exam_manager", "mentor", "course_manager"],
    )
}

fn default_option_label(index: usize) -> String {
    if index < 26 {
        ((b'A' + index as u8) as char).to_string()
    } else {
        format!("O{}", index + 1)
    }
}

// =========================================================
// QUESTION BANK DTOs (Unified Question Bank — 6 tipe soal)
// =========================================================

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct QuestionOptionDto {
    pub id: Uuid,
    pub option_label: String,
    pub option_text: String,
    pub is_correct: bool,
    pub match_pair_key: Option<String>,
    pub order_index: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct QuestionDto {
    pub id: Uuid,
    pub category_code: String,
    pub competency_tag: String,
    pub difficulty: String,
    pub question_type: String,
    pub question_text: String,
    pub answer_key_json: JsonValue,
    pub explanation: String,
    pub rubric_id: Option<Uuid>,
    pub created_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub options: Vec<QuestionOptionDto>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct QuestionOptionInput {
    pub option_label: Option<String>,
    pub option_text: String,
    pub is_correct: Option<bool>,
    pub match_pair_key: Option<String>,
    pub order_index: Option<i32>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateQuestionRequest {
    pub category_code: Option<String>,
    pub competency_tag: Option<String>,
    pub difficulty: Option<String>,
    pub question_type: String,
    pub question_text: String,
    pub answer_key_json: Option<JsonValue>,
    pub explanation: Option<String>,
    pub rubric_id: Option<Uuid>,
    pub options: Option<Vec<QuestionOptionInput>>,
}

struct PreparedQuestion {
    category_code: String,
    competency_tag: String,
    difficulty: String,
    question_type: String,
    question_text: String,
    answer_key_json: JsonValue,
    explanation: String,
    rubric_id: Option<Uuid>,
    options: Vec<QuestionOptionDto>,
}

fn strip_html_plain(input: &str) -> String {
    let mut stripped = String::with_capacity(input.len());
    let mut in_tag = false;
    for ch in input.chars() {
        match ch {
            '<' => {
                in_tag = true;
                stripped.push(' ');
            }
            '>' => in_tag = false,
            c if !in_tag => stripped.push(c),
            _ => {}
        }
    }
    stripped
        .replace("&nbsp;", " ")
        .replace("&NBSP;", " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

async fn prepare_question(db: &DatabaseConnection, req: &CreateQuestionRequest) -> AppResult<PreparedQuestion> {
    let question_type = req.question_type.trim().to_lowercase();
    if !QUESTION_TYPES.contains(&question_type.as_str()) {
        return Err(AppError::Validation(format!(
            "question_type harus salah satu dari: {}",
            QUESTION_TYPES.join(", ")
        )));
    }
    let difficulty = req
        .difficulty
        .as_deref()
        .unwrap_or("medium")
        .trim()
        .to_lowercase();
    if !DIFFICULTIES.contains(&difficulty.as_str()) {
        return Err(AppError::Validation("difficulty harus easy, medium, atau hard".to_string()));
    }
    let question_text = req.question_text.trim().to_string();
    if strip_html_plain(&question_text).chars().count() < 5 {
        return Err(AppError::Validation(
            "Teks soal minimal 5 karakter".to_string(),
        ));
    }
    let category_code = req
        .category_code
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("general")
        .to_string();
    let competency_tag = req
        .competency_tag
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("general")
        .to_string();
    let explanation = req.explanation.clone().unwrap_or_default();
    let rubric_id = req.rubric_id;
    if let Some(rid) = rubric_id {
        let exists = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM rubrics WHERE id = $1",
                [rid.into()],
            ))
            .await?;
        if exists.is_none() {
            return Err(AppError::NotFound("Rubrik penilaian tidak ditemukan".to_string()));
        }
    }

    let inputs = req.options.clone().unwrap_or_default();
    let mut answer_key = req.answer_key_json.clone().unwrap_or_else(|| json!({}));
    let mut prepared_options: Vec<QuestionOptionDto> = Vec::new();
    let mut seen_labels: HashSet<String> = HashSet::new();

    match question_type.as_str() {
        "multiple_choice" | "true_false" => {
            let mut effective_inputs = inputs.clone();
            if effective_inputs.is_empty() && question_type == "true_false" {
                let correct_true = answer_key
                    .get("correct")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                effective_inputs = vec![
                    QuestionOptionInput {
                        option_label: Some("Benar".to_string()),
                        option_text: "Benar".to_string(),
                        is_correct: Some(correct_true),
                        match_pair_key: None,
                        order_index: Some(1),
                    },
                    QuestionOptionInput {
                        option_label: Some("Salah".to_string()),
                        option_text: "Salah".to_string(),
                        is_correct: Some(!correct_true),
                        match_pair_key: None,
                        order_index: Some(2),
                    },
                ];
            }
            if effective_inputs.len() < 2 {
                return Err(AppError::Validation(
                    "Soal pilihan ganda / benar-salah minimal memiliki 2 opsi".to_string(),
                ));
            }
            if question_type == "true_false" && effective_inputs.len() != 2 {
                return Err(AppError::Validation(
                    "Soal benar/salah harus memiliki tepat 2 opsi".to_string(),
                ));
            }
            let mut correct_count = 0usize;
            for (idx, inp) in effective_inputs.iter().enumerate() {
                let text = inp.option_text.trim().to_string();
                if text.is_empty() {
                    return Err(AppError::Validation("Teks opsi tidak boleh kosong".to_string()));
                }
                let label = inp
                    .option_label
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
                    .unwrap_or_else(|| default_option_label(idx));
                if !seen_labels.insert(label.to_lowercase()) {
                    return Err(AppError::Validation(format!("Label opsi duplikat: {label}")));
                }
                let is_correct = inp.is_correct.unwrap_or(false);
                if is_correct {
                    correct_count += 1;
                }
                prepared_options.push(QuestionOptionDto {
                    id: Uuid::now_v7(),
                    option_label: label,
                    option_text: text,
                    is_correct,
                    match_pair_key: None,
                    order_index: inp.order_index.unwrap_or((idx + 1) as i32),
                });
            }
            if correct_count != 1 {
                return Err(AppError::Validation(
                    "Soal pilihan ganda/benar-salah harus memiliki tepat 1 opsi benar".to_string(),
                ));
            }
            let correct_ids: Vec<String> = prepared_options
                .iter()
                .filter(|o| o.is_correct)
                .map(|o| o.id.to_string())
                .collect();
            let correct_labels: Vec<String> = prepared_options
                .iter()
                .filter(|o| o.is_correct)
                .map(|o| o.option_label.clone())
                .collect();
            if !answer_key.is_object() {
                answer_key = json!({});
            }
            if let Some(obj) = answer_key.as_object_mut() {
                obj.insert("correct_option_ids".to_string(), json!(correct_ids));
                obj.insert("correct_option_labels".to_string(), json!(correct_labels));
            }
        }
        "complex_multiple_choice" => {
            if inputs.len() < 2 {
                return Err(AppError::Validation(
                    "Soal pilihan ganda kompleks minimal memiliki 2 opsi".to_string(),
                ));
            }
            let mut correct_count = 0usize;
            for (idx, inp) in inputs.iter().enumerate() {
                let text = inp.option_text.trim().to_string();
                if text.is_empty() {
                    return Err(AppError::Validation("Teks opsi tidak boleh kosong".to_string()));
                }
                let label = inp
                    .option_label
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
                    .unwrap_or_else(|| default_option_label(idx));
                if !seen_labels.insert(label.to_lowercase()) {
                    return Err(AppError::Validation(format!("Label opsi duplikat: {label}")));
                }
                let is_correct = inp.is_correct.unwrap_or(false);
                if is_correct {
                    correct_count += 1;
                }
                prepared_options.push(QuestionOptionDto {
                    id: Uuid::now_v7(),
                    option_label: label,
                    option_text: text,
                    is_correct,
                    match_pair_key: None,
                    order_index: inp.order_index.unwrap_or((idx + 1) as i32),
                });
            }
            if correct_count == 0 {
                return Err(AppError::Validation(
                    "Soal pilihan ganda kompleks minimal memiliki 1 opsi benar".to_string(),
                ));
            }
            let correct_ids: Vec<String> = prepared_options
                .iter()
                .filter(|o| o.is_correct)
                .map(|o| o.id.to_string())
                .collect();
            let correct_labels: Vec<String> = prepared_options
                .iter()
                .filter(|o| o.is_correct)
                .map(|o| o.option_label.clone())
                .collect();
            if !answer_key.is_object() {
                answer_key = json!({});
            }
            if let Some(obj) = answer_key.as_object_mut() {
                obj.insert("correct_option_ids".to_string(), json!(correct_ids));
                obj.insert("correct_option_labels".to_string(), json!(correct_labels));
            }
        }
        "short_answer" => {
            if !inputs.is_empty() {
                return Err(AppError::Validation(
                    "Soal isian singkat tidak memerlukan opsi jawaban".to_string(),
                ));
            }
            let mut accepted: Vec<String> = Vec::new();
            let mut case_sensitive = false;
            match &answer_key {
                JsonValue::String(s) => {
                    if !s.trim().is_empty() {
                        accepted.push(s.trim().to_string());
                    }
                }
                JsonValue::Array(arr) => {
                    for item in arr {
                        if let Some(s) = item.as_str() {
                            if !s.trim().is_empty() {
                                accepted.push(s.trim().to_string());
                            }
                        }
                    }
                }
                JsonValue::Object(obj) => {
                    case_sensitive = obj
                        .get("case_sensitive")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false);
                    let list = obj
                        .get("accepted_answers")
                        .or_else(|| obj.get("answers"))
                        .and_then(|v| v.as_array());
                    if let Some(arr) = list {
                        for item in arr {
                            if let Some(s) = item.as_str() {
                                if !s.trim().is_empty() {
                                    accepted.push(s.trim().to_string());
                                }
                            }
                        }
                    }
                }
                _ => {}
            }
            if accepted.is_empty() {
                return Err(AppError::Validation(
                    "answer_key_json isian singkat wajib berisi accepted_answers (minimal 1)".to_string(),
                ));
            }
            answer_key = json!({
                "accepted_answers": accepted,
                "case_sensitive": case_sensitive
            });
        }
        "matching" => {
            if inputs.len() < 2 || inputs.len() % 2 != 0 {
                return Err(AppError::Validation(
                    "Soal menjodohkan memerlukan opsi berpasangan (jumlah genap, minimal 2)".to_string(),
                ));
            }
            let mut pair_map: HashMap<String, (Option<Uuid>, Option<Uuid>)> = HashMap::new();
            for (idx, inp) in inputs.iter().enumerate() {
                let text = inp.option_text.trim().to_string();
                if text.is_empty() {
                    return Err(AppError::Validation("Teks opsi tidak boleh kosong".to_string()));
                }
                let label = inp
                    .option_label
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
                    .ok_or_else(|| {
                        AppError::Validation(
                            "Setiap opsi menjodohkan wajib memiliki option_label berawalan L (kiri) atau R (kanan)".to_string(),
                        )
                    })?;
                if !seen_labels.insert(label.to_lowercase()) {
                    return Err(AppError::Validation(format!("Label opsi duplikat: {label}")));
                }
                let pair_key = inp
                    .match_pair_key
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .ok_or_else(|| {
                        AppError::Validation(
                            "Setiap opsi menjodohkan wajib memiliki match_pair_key".to_string(),
                        )
                    })?
                    .to_string();
                let is_left = label.to_lowercase().starts_with('l');
                let is_right = label.to_lowercase().starts_with('r');
                if !is_left && !is_right {
                    return Err(AppError::Validation(format!(
                        "Label opsi menjodohkan '{label}' harus diawali L (kiri) atau R (kanan)"
                    )));
                }
                let option_id = Uuid::now_v7();
                let entry = pair_map.entry(pair_key.clone()).or_insert((None, None));
                if is_left {
                    if entry.0.is_some() {
                        return Err(AppError::Validation(
                            "Setiap match_pair_key hanya boleh memiliki 1 opsi kiri".to_string(),
                        ));
                    }
                    entry.0 = Some(option_id);
                } else {
                    if entry.1.is_some() {
                        return Err(AppError::Validation(
                            "Setiap match_pair_key hanya boleh memiliki 1 opsi kanan".to_string(),
                        ));
                    }
                    entry.1 = Some(option_id);
                }
                prepared_options.push(QuestionOptionDto {
                    id: option_id,
                    option_label: label,
                    option_text: text,
                    is_correct: false,
                    match_pair_key: Some(pair_key),
                    order_index: inp.order_index.unwrap_or((idx + 1) as i32),
                });
            }
            let mut pairs_json: Vec<JsonValue> = Vec::new();
            for (key, (left, right)) in &pair_map {
                match (left, right) {
                    (Some(l), Some(r)) => {
                        let left_opt = prepared_options.iter().find(|o| o.id == *l);
                        let right_opt = prepared_options.iter().find(|o| o.id == *r);
                        pairs_json.push(json!({
                            "match_pair_key": key,
                            "left_option_id": l.to_string(),
                            "right_option_id": r.to_string(),
                            "left_label": left_opt.map(|o| o.option_label.clone()),
                            "right_label": right_opt.map(|o| o.option_label.clone()),
                        }));
                    }
                    _ => {
                        return Err(AppError::Validation(format!(
                            "Pasangan menjodohkan '{key}' harus memiliki 1 opsi kiri (L) dan 1 opsi kanan (R)"
                        )));
                    }
                }
            }
            if !answer_key.is_object() {
                answer_key = json!({});
            }
            if let Some(obj) = answer_key.as_object_mut() {
                obj.insert("pairs".to_string(), json!(pairs_json));
            }
        }
        "essay" => {
            if !inputs.is_empty() {
                return Err(AppError::Validation(
                    "Soal esai tidak memerlukan opsi jawaban".to_string(),
                ));
            }
            if !answer_key.is_object() && !answer_key.is_null() {
                answer_key = json!({ "guidelines": answer_key });
            }
            if answer_key.is_null() {
                answer_key = json!({});
            }
        }
        _ => unreachable!(),
    }

    Ok(PreparedQuestion {
        category_code,
        competency_tag,
        difficulty,
        question_type,
        question_text,
        answer_key_json: answer_key,
        explanation,
        rubric_id,
        options: prepared_options,
    })
}

pub async fn get_question(
    db: &DatabaseConnection,
    user: &AuthUser,
    question_id: Uuid,
) -> AppResult<QuestionDto> {
    require_question_reader(user)?;
    fetch_question_dto(db, question_id).await
}

async fn fetch_question_dto(db: &DatabaseConnection, question_id: Uuid) -> AppResult<QuestionDto> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT id, category_code, competency_tag, difficulty, question_type, question_text,
                   answer_key_json, explanation, rubric_id, created_by, created_at, updated_at
            FROM questions WHERE id = $1
            "#,
            [question_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Soal tidak ditemukan".to_string()))?;

    let opt_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT id, option_label, option_text, is_correct, match_pair_key, order_index
            FROM question_options WHERE question_id = $1
            ORDER BY order_index ASC, option_label ASC
            "#,
            [question_id.into()],
        ))
        .await?;

    let mut options = Vec::with_capacity(opt_rows.len());
    for orow in opt_rows {
        options.push(QuestionOptionDto {
            id: orow.try_get("", "id")?,
            option_label: orow.try_get("", "option_label")?,
            option_text: orow.try_get("", "option_text")?,
            is_correct: orow.try_get("", "is_correct")?,
            match_pair_key: orow.try_get("", "match_pair_key")?,
            order_index: orow.try_get("", "order_index")?,
        });
    }

    Ok(QuestionDto {
        id: row.try_get("", "id")?,
        category_code: row.try_get("", "category_code")?,
        competency_tag: row.try_get("", "competency_tag")?,
        difficulty: row.try_get("", "difficulty")?,
        question_type: row.try_get("", "question_type")?,
        question_text: row.try_get("", "question_text")?,
        answer_key_json: row.try_get("", "answer_key_json")?,
        explanation: row.try_get("", "explanation")?,
        rubric_id: row.try_get("", "rubric_id")?,
        created_by: row.try_get("", "created_by")?,
        created_at: row.try_get("", "created_at")?,
        updated_at: row.try_get("", "updated_at")?,
        options,
    })
}

async fn insert_options(
    conn: &impl ConnectionTrait,
    question_id: Uuid,
    options: &[QuestionOptionDto],
) -> AppResult<()> {
    for opt in options {
        conn.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO question_options
                (id, question_id, option_label, option_text, is_correct, match_pair_key, order_index)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            "#,
            [
                opt.id.into(),
                question_id.into(),
                opt.option_label.clone().into(),
                opt.option_text.clone().into(),
                opt.is_correct.into(),
                opt.match_pair_key.clone().into(),
                opt.order_index.into(),
            ],
        ))
        .await?;
    }
    Ok(())
}

pub async fn create_question(
    db: &DatabaseConnection,
    user: &AuthUser,
    req: CreateQuestionRequest,
) -> AppResult<QuestionDto> {
    require_question_manager(user)?;
    let prepared = prepare_question(db, &req).await?;
    let id = Uuid::now_v7();
    let txn = db.begin().await?;
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO questions
            (id, category_code, competency_tag, difficulty, question_type, question_text,
             answer_key_json, explanation, rubric_id, created_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)
        "#,
        [
            id.into(),
            prepared.category_code.clone().into(),
            prepared.competency_tag.clone().into(),
            prepared.difficulty.clone().into(),
            prepared.question_type.clone().into(),
            prepared.question_text.clone().into(),
            json_text(&prepared.answer_key_json).into(),
            prepared.explanation.clone().into(),
            prepared.rubric_id.into(),
            user.user_id.into(),
        ],
    ))
    .await?;
    insert_options(&txn, id, &prepared.options).await?;
    txn.commit().await?;
    fetch_question_dto(db, id).await
}

pub async fn update_question(
    db: &DatabaseConnection,
    user: &AuthUser,
    question_id: Uuid,
    req: CreateQuestionRequest,
) -> AppResult<QuestionDto> {
    require_question_manager(user)?;
    let exists = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM questions WHERE id = $1",
            [question_id.into()],
        ))
        .await?;
    if exists.is_none() {
        return Err(AppError::NotFound("Soal tidak ditemukan".to_string()));
    }
    let prepared = prepare_question(db, &req).await?;
    let txn = db.begin().await?;
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE questions
        SET category_code = $1, competency_tag = $2, difficulty = $3, question_type = $4,
            question_text = $5, answer_key_json = $6::jsonb, explanation = $7,
            rubric_id = $8, updated_at = NOW()
        WHERE id = $9
        "#,
        [
            prepared.category_code.clone().into(),
            prepared.competency_tag.clone().into(),
            prepared.difficulty.clone().into(),
            prepared.question_type.clone().into(),
            prepared.question_text.clone().into(),
            json_text(&prepared.answer_key_json).into(),
            prepared.explanation.clone().into(),
            prepared.rubric_id.into(),
            question_id.into(),
        ],
    ))
    .await?;
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "DELETE FROM question_options WHERE question_id = $1",
        [question_id.into()],
    ))
    .await?;
    insert_options(&txn, question_id, &prepared.options).await?;
    txn.commit().await?;
    fetch_question_dto(db, question_id).await
}

pub async fn delete_question(
    db: &DatabaseConnection,
    user: &AuthUser,
    question_id: Uuid,
) -> AppResult<()> {
    require_question_manager(user)?;
    let exists = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM questions WHERE id = $1",
            [question_id.into()],
        ))
        .await?;
    if exists.is_none() {
        return Err(AppError::NotFound("Soal tidak ditemukan".to_string()));
    }
    let used = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM exam_questions WHERE question_id = $1",
            [question_id.into()],
        ))
        .await?;
    let used_count: i64 = used.map(|r| r.try_get("", "cnt").unwrap_or(0)).unwrap_or(0);
    if used_count > 0 {
        return Err(AppError::Conflict(
            "Soal sedang digunakan pada paket ujian dan tidak dapat dihapus".to_string(),
        ));
    }
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "DELETE FROM questions WHERE id = $1",
        [question_id.into()],
    ))
    .await?;
    Ok(())
}

pub async fn list_questions(
    db: &DatabaseConnection,
    user: &AuthUser,
    query: &TableQuery,
    question_type: Option<&str>,
    difficulty: Option<&str>,
    category_code: Option<&str>,
    competency_tag: Option<&str>,
) -> AppResult<(Vec<QuestionDto>, PaginationMeta)> {
    require_question_reader(user)?;

    let mut where_clauses: Vec<String> = Vec::new();
    let mut params: Vec<Value> = Vec::new();

    if let Some(search) = query.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        params.push(format!("%{search}%").into());
        let idx = params.len();
        where_clauses.push(format!(
            "(question_text ILIKE ${idx} OR explanation ILIKE ${idx} OR competency_tag ILIKE ${idx} OR category_code ILIKE ${idx})"
        ));
    }
    if let Some(qt) = question_type.map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        params.push(qt.to_string().into());
        where_clauses.push(format!("question_type = ${}", params.len()));
    }
    if let Some(diff) = difficulty.map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        params.push(diff.to_string().into());
        where_clauses.push(format!("difficulty = ${}", params.len()));
    }
    if let Some(cat) = category_code.map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        params.push(cat.to_string().into());
        where_clauses.push(format!("category_code = ${}", params.len()));
    }
    if let Some(comp) = competency_tag.map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        params.push(comp.to_string().into());
        where_clauses.push(format!("competency_tag = ${}", params.len()));
    }
    let where_sql = if where_clauses.is_empty() {
        "1=1".to_string()
    } else {
        where_clauses.join(" AND ")
    };

    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("SELECT COUNT(*)::bigint AS total FROM questions WHERE {where_sql}"),
            params.clone(),
        ))
        .await?;
    let total: i64 = count_row.map(|r| r.try_get("", "total").unwrap_or(0)).unwrap_or(0);

    params.push((query.normalized_per_page() as i64).into());
    let limit_idx = params.len();
    params.push((query.offset() as i64).into());
    let offset_idx = params.len();

    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!(
                "SELECT id FROM questions WHERE {where_sql} ORDER BY created_at DESC LIMIT ${limit_idx} OFFSET ${offset_idx}"
            ),
            params,
        ))
        .await?;

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let qid: Uuid = row.try_get("", "id")?;
        items.push(fetch_question_dto(db, qid).await?);
    }
    let meta = PaginationMeta::new(query.normalized_page(), query.normalized_per_page(), total as u64);
    Ok((items, meta))
}

// =========================================================
// EXAM PACKAGES DTOs & CRUD
// =========================================================

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamListItemDto {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub exam_type: String,
    pub duration_minutes: i32,
    pub passing_score: f64,
    pub max_attempts: i32,
    pub is_randomized: bool,
    pub strict_anticheat: bool,
    pub max_cheat_warnings: i32,
    pub start_time: Option<DateTime<Utc>>,
    pub end_time: Option<DateTime<Utc>>,
    pub status: String,
    pub course_id: Option<Uuid>,
    pub course_title: Option<String>,
    pub school_id: Option<Uuid>,
    pub school_name: Option<String>,
    pub questions_count: i64,
    pub total_points: f64,
    pub attempts_used: i64,
    pub best_score: Option<f64>,
    pub last_session_status: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamQuestionEditorDto {
    pub question_id: Uuid,
    pub points: f64,
    pub order_index: i32,
    pub question: QuestionDto,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamDetailDto {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub exam_type: String,
    pub duration_minutes: i32,
    pub passing_score: f64,
    pub max_attempts: i32,
    pub is_randomized: bool,
    pub strict_anticheat: bool,
    pub max_cheat_warnings: i32,
    pub start_time: Option<DateTime<Utc>>,
    pub end_time: Option<DateTime<Utc>>,
    pub status: String,
    pub course_id: Option<Uuid>,
    pub course_title: Option<String>,
    pub school_id: Option<Uuid>,
    pub school_name: Option<String>,
    pub questions_count: i64,
    pub total_points: f64,
    pub can_manage: bool,
    pub questions: Vec<ExamQuestionEditorDto>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct ExamQuestionInput {
    pub question_id: Uuid,
    pub points: Option<f64>,
    pub order_index: Option<i32>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateExamRequest {
    pub title: String,
    pub description: Option<String>,
    pub course_id: Option<Uuid>,
    pub school_id: Option<Uuid>,
    pub exam_type: Option<String>,
    pub duration_minutes: Option<i32>,
    pub passing_score: Option<f64>,
    pub max_attempts: Option<i32>,
    pub is_randomized: Option<bool>,
    pub strict_anticheat: Option<bool>,
    pub max_cheat_warnings: Option<i32>,
    pub start_time: Option<DateTime<Utc>>,
    pub end_time: Option<DateTime<Utc>>,
    pub status: Option<String>,
    pub questions: Vec<ExamQuestionInput>,
}

struct NormalizedExam {
    title: String,
    description: String,
    course_id: Option<Uuid>,
    school_id: Option<Uuid>,
    exam_type: String,
    duration_minutes: i32,
    passing_score: f64,
    max_attempts: i32,
    is_randomized: bool,
    strict_anticheat: bool,
    max_cheat_warnings: i32,
    start_time: Option<DateTime<Utc>>,
    end_time: Option<DateTime<Utc>>,
    status: String,
    questions: Vec<(Uuid, f64, i32)>,
}

struct ExamRow {
    id: Uuid,
    title: String,
    description: String,
    exam_type: String,
    duration_minutes: i32,
    passing_score: f64,
    max_attempts: i32,
    is_randomized: bool,
    strict_anticheat: bool,
    max_cheat_warnings: i32,
    start_time: Option<DateTime<Utc>>,
    end_time: Option<DateTime<Utc>>,
    status: String,
    course_id: Option<Uuid>,
    school_id: Option<Uuid>,
    created_at: DateTime<Utc>,
}

async fn load_exam_row(db: &DatabaseConnection, exam_id: Uuid) -> AppResult<ExamRow> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT id, title, description, exam_type, duration_minutes,
                   passing_score::float8 AS passing_score, max_attempts, is_randomized,
                   strict_anticheat, max_cheat_warnings, start_time, end_time, status,
                   course_id, school_id, created_at
            FROM exams WHERE id = $1
            "#,
            [exam_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Paket ujian tidak ditemukan".to_string()))?;

    Ok(ExamRow {
        id: row.try_get("", "id")?,
        title: row.try_get("", "title")?,
        description: row.try_get("", "description")?,
        exam_type: row.try_get("", "exam_type")?,
        duration_minutes: row.try_get("", "duration_minutes")?,
        passing_score: row.try_get("", "passing_score")?,
        max_attempts: row.try_get("", "max_attempts")?,
        is_randomized: row.try_get("", "is_randomized")?,
        strict_anticheat: row.try_get("", "strict_anticheat")?,
        max_cheat_warnings: row.try_get("", "max_cheat_warnings")?,
        start_time: row.try_get("", "start_time")?,
        end_time: row.try_get("", "end_time")?,
        status: row.try_get("", "status")?,
        course_id: row.try_get("", "course_id")?,
        school_id: row.try_get("", "school_id")?,
        created_at: row.try_get("", "created_at")?,
    })
}

async fn normalize_exam_request(db: &DatabaseConnection, req: &CreateExamRequest) -> AppResult<NormalizedExam> {
    let title = req.title.trim().to_string();
    if title.chars().count() < 3 {
        return Err(AppError::Validation("Judul ujian minimal 3 karakter".to_string()));
    }
    let exam_type = req
        .exam_type
        .as_deref()
        .unwrap_or("tryout")
        .trim()
        .to_lowercase();
    if !EXAM_TYPES.contains(&exam_type.as_str()) {
        return Err(AppError::Validation(format!(
            "exam_type harus salah satu dari: {}",
            EXAM_TYPES.join(", ")
        )));
    }
    let duration_minutes = req.duration_minutes.unwrap_or(60);
    if duration_minutes < 1 || duration_minutes > 600 {
        return Err(AppError::Validation(
            "duration_minutes harus antara 1 dan 600 menit".to_string(),
        ));
    }
    let passing_score = req.passing_score.unwrap_or(75.0);
    if !(0.0..=100.0).contains(&passing_score) {
        return Err(AppError::Validation(
            "passing_score harus antara 0 dan 100".to_string(),
        ));
    }
    let max_attempts = req.max_attempts.unwrap_or(1);
    if max_attempts < 1 {
        return Err(AppError::Validation("max_attempts minimal 1".to_string()));
    }
    let max_cheat_warnings = req.max_cheat_warnings.unwrap_or(3);
    if max_cheat_warnings < 0 {
        return Err(AppError::Validation(
            "max_cheat_warnings tidak boleh negatif".to_string(),
        ));
    }
    let status = req
        .status
        .as_deref()
        .unwrap_or("published")
        .trim()
        .to_lowercase();
    if !EXAM_STATUSES.contains(&status.as_str()) {
        return Err(AppError::Validation(
            "status ujian harus draft, published, atau archived".to_string(),
        ));
    }
    if let (Some(st), Some(et)) = (req.start_time, req.end_time) {
        if et <= st {
            return Err(AppError::Validation(
                "end_time harus setelah start_time".to_string(),
            ));
        }
    }
    if let Some(cid) = req.course_id {
        let exists = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM courses WHERE id = $1",
                [cid.into()],
            ))
            .await?;
        if exists.is_none() {
            return Err(AppError::NotFound("Course tidak ditemukan".to_string()));
        }
    }
    if let Some(sid) = req.school_id {
        let exists = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM schools WHERE id = $1",
                [sid.into()],
            ))
            .await?;
        if exists.is_none() {
            return Err(AppError::NotFound("Sekolah tidak ditemukan".to_string()));
        }
    }
    if req.questions.is_empty() {
        return Err(AppError::Validation(
            "Paket ujian minimal memiliki 1 soal".to_string(),
        ));
    }
    let mut seen = HashSet::new();
    let mut questions = Vec::with_capacity(req.questions.len());
    for (idx, q) in req.questions.iter().enumerate() {
        if !seen.insert(q.question_id) {
            return Err(AppError::Validation(
                "Terdapat question_id duplikat dalam paket ujian".to_string(),
            ));
        }
        let exists = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM questions WHERE id = $1",
                [q.question_id.into()],
            ))
            .await?;
        if exists.is_none() {
            return Err(AppError::Validation(format!(
                "Soal {} tidak ditemukan di Bank Soal",
                q.question_id
            )));
        }
        let points = q.points.unwrap_or(1.0);
        if !(0.25..=100.0).contains(&points) {
            return Err(AppError::Validation(
                "Poin soal harus antara 0.25 dan 100".to_string(),
            ));
        }
        questions.push((q.question_id, points, q.order_index.unwrap_or((idx + 1) as i32)));
    }

    Ok(NormalizedExam {
        title,
        description: req.description.clone().unwrap_or_default(),
        course_id: req.course_id,
        school_id: req.school_id,
        exam_type,
        duration_minutes,
        passing_score,
        max_attempts,
        is_randomized: req.is_randomized.unwrap_or(true),
        strict_anticheat: req.strict_anticheat.unwrap_or(true),
        max_cheat_warnings,
        start_time: req.start_time,
        end_time: req.end_time,
        status,
        questions,
    })
}

async fn insert_exam_questions(
    conn: &impl ConnectionTrait,
    exam_id: Uuid,
    questions: &[(Uuid, f64, i32)],
) -> AppResult<()> {
    for (qid, points, order_index) in questions {
        conn.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO exam_questions (exam_id, question_id, points, order_index) VALUES ($1, $2, $3, $4)",
            [
                exam_id.into(),
                (*qid).into(),
                (*points).into(),
                (*order_index).into(),
            ],
        ))
        .await?;
    }
    Ok(())
}

async fn fetch_exam_detail_internal(
    db: &DatabaseConnection,
    exam: &ExamRow,
    can_manage: bool,
) -> AppResult<ExamDetailDto> {
    let mut course_title: Option<String> = None;
    if let Some(cid) = exam.course_id {
        if let Some(r) = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT title FROM courses WHERE id = $1",
                [cid.into()],
            ))
            .await?
        {
            course_title = Some(r.try_get("", "title")?);
        }
    }
    let mut school_name: Option<String> = None;
    if let Some(sid) = exam.school_id {
        if let Some(r) = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT name FROM schools WHERE id = $1",
                [sid.into()],
            ))
            .await?
        {
            school_name = Some(r.try_get("", "name")?);
        }
    }

    let eq_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT question_id, points::float8 AS points, order_index
            FROM exam_questions WHERE exam_id = $1
            ORDER BY order_index ASC
            "#,
            [exam.id.into()],
        ))
        .await?;

    let questions_count = eq_rows.len() as i64;
    let mut total_points = 0.0f64;
    let mut questions = Vec::new();
    for row in eq_rows {
        let qid: Uuid = row.try_get("", "question_id")?;
        let points: f64 = row.try_get("", "points")?;
        let order_index: i32 = row.try_get("", "order_index")?;
        total_points += points;
        if can_manage {
            let question = fetch_question_dto(db, qid).await?;
            questions.push(ExamQuestionEditorDto {
                question_id: qid,
                points,
                order_index,
                question,
            });
        }
    }

    Ok(ExamDetailDto {
        id: exam.id,
        title: exam.title.clone(),
        description: exam.description.clone(),
        exam_type: exam.exam_type.clone(),
        duration_minutes: exam.duration_minutes,
        passing_score: exam.passing_score,
        max_attempts: exam.max_attempts,
        is_randomized: exam.is_randomized,
        strict_anticheat: exam.strict_anticheat,
        max_cheat_warnings: exam.max_cheat_warnings,
        start_time: exam.start_time,
        end_time: exam.end_time,
        status: exam.status.clone(),
        course_id: exam.course_id,
        course_title,
        school_id: exam.school_id,
        school_name,
        questions_count,
        total_points: round2(total_points),
        can_manage,
        questions,
        created_at: exam.created_at,
    })
}

pub async fn create_exam(
    db: &DatabaseConnection,
    user: &AuthUser,
    req: CreateExamRequest,
) -> AppResult<ExamDetailDto> {
    require_any_role(user, &["super_admin", "admin", "exam_manager"])?;
    let norm = normalize_exam_request(db, &req).await?;
    let exam_id = Uuid::now_v7();

    let txn = db.begin().await?;
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO exams
            (id, course_id, school_id, title, description, exam_type, duration_minutes,
             passing_score, max_attempts, is_randomized, strict_anticheat, max_cheat_warnings,
             start_time, end_time, status, created_by, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW())
        "#,
        [
            exam_id.into(),
            norm.course_id.into(),
            norm.school_id.into(),
            norm.title.clone().into(),
            norm.description.clone().into(),
            norm.exam_type.clone().into(),
            norm.duration_minutes.into(),
            norm.passing_score.into(),
            norm.max_attempts.into(),
            norm.is_randomized.into(),
            norm.strict_anticheat.into(),
            norm.max_cheat_warnings.into(),
            norm.start_time.into(),
            norm.end_time.into(),
            norm.status.clone().into(),
            user.user_id.into(),
        ],
    ))
    .await?;
    insert_exam_questions(&txn, exam_id, &norm.questions).await?;
    txn.commit().await?;

    let row = load_exam_row(db, exam_id).await?;
    fetch_exam_detail_internal(db, &row, true).await
}

pub async fn update_exam(
    db: &DatabaseConnection,
    user: &AuthUser,
    exam_id: Uuid,
    req: CreateExamRequest,
) -> AppResult<ExamDetailDto> {
    require_any_role(user, &["super_admin", "admin", "exam_manager"])?;
    let _existing = load_exam_row(db, exam_id).await?;
    let active = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM exam_sessions WHERE exam_id = $1 AND status = 'in_progress'",
            [exam_id.into()],
        ))
        .await?;
    let active_count: i64 = active.map(|r| r.try_get("", "cnt").unwrap_or(0)).unwrap_or(0);
    if active_count > 0 {
        return Err(AppError::Conflict(
            "Ujian sedang berlangsung; paket ujian tidak dapat diubah sampai semua sesi aktif selesai"
                .to_string(),
        ));
    }
    let norm = normalize_exam_request(db, &req).await?;
    let txn = db.begin().await?;
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE exams
        SET course_id = $1, school_id = $2, title = $3, description = $4, exam_type = $5,
            duration_minutes = $6, passing_score = $7, max_attempts = $8, is_randomized = $9,
            strict_anticheat = $10, max_cheat_warnings = $11, start_time = $12, end_time = $13,
            status = $14, updated_at = NOW()
        WHERE id = $15
        "#,
        [
            norm.course_id.into(),
            norm.school_id.into(),
            norm.title.clone().into(),
            norm.description.clone().into(),
            norm.exam_type.clone().into(),
            norm.duration_minutes.into(),
            norm.passing_score.into(),
            norm.max_attempts.into(),
            norm.is_randomized.into(),
            norm.strict_anticheat.into(),
            norm.max_cheat_warnings.into(),
            norm.start_time.into(),
            norm.end_time.into(),
            norm.status.clone().into(),
            exam_id.into(),
        ],
    ))
    .await?;
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "DELETE FROM exam_questions WHERE exam_id = $1",
        [exam_id.into()],
    ))
    .await?;
    insert_exam_questions(&txn, exam_id, &norm.questions).await?;
    txn.commit().await?;

    let row = load_exam_row(db, exam_id).await?;
    fetch_exam_detail_internal(db, &row, true).await
}

pub async fn list_exams(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    query: &TableQuery,
    exam_type: Option<&str>,
) -> AppResult<(Vec<ExamListItemDto>, PaginationMeta)> {
    let is_manager = is_global_exam_manager(viewer);
    let mut where_clauses: Vec<String> = Vec::new();
    let mut params: Vec<Value> = Vec::new();

    if !is_manager {
        where_clauses.push("e.status = 'published'".to_string());
        params.push(viewer.user_id.into());
        let uid_idx = params.len();
        where_clauses.push(format!(
            "(e.school_id IS NULL OR EXISTS (SELECT 1 FROM school_members sm WHERE sm.school_id = e.school_id AND sm.user_id = ${uid_idx} AND sm.status = 'active'))"
        ));
    } else if let Some(status) = query.status.as_deref().map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        params.push(status.to_string().into());
        where_clauses.push(format!("e.status = ${}", params.len()));
    }

    if let Some(search) = query.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        params.push(format!("%{search}%").into());
        let idx = params.len();
        where_clauses.push(format!("(e.title ILIKE ${idx} OR e.description ILIKE ${idx})"));
    }
    if let Some(et) = exam_type.map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        params.push(et.to_string().into());
        where_clauses.push(format!("e.exam_type = ${}", params.len()));
    }
    let where_sql = if where_clauses.is_empty() {
        "1=1".to_string()
    } else {
        where_clauses.join(" AND ")
    };

    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("SELECT COUNT(*)::bigint AS total FROM exams e WHERE {where_sql}"),
            params.clone(),
        ))
        .await?;
    let total: i64 = count_row.map(|r| r.try_get("", "total").unwrap_or(0)).unwrap_or(0);

    params.push(viewer.user_id.into());
    let viewer_idx = params.len();
    params.push((query.normalized_per_page() as i64).into());
    let limit_idx = params.len();
    params.push((query.offset() as i64).into());
    let offset_idx = params.len();

    let sql = format!(
        r#"
        SELECT
            e.id, e.title, e.description, e.exam_type, e.duration_minutes,
            e.passing_score::float8 AS passing_score, e.max_attempts, e.is_randomized,
            e.strict_anticheat, e.max_cheat_warnings, e.start_time, e.end_time, e.status,
            e.course_id, c.title AS course_title, e.school_id, s.name AS school_name,
            e.created_at,
            (SELECT COUNT(*)::bigint FROM exam_questions eq WHERE eq.exam_id = e.id) AS questions_count,
            COALESCE((SELECT SUM(eq.points)::float8 FROM exam_questions eq WHERE eq.exam_id = e.id), 0) AS total_points,
            (SELECT COUNT(*)::bigint FROM exam_sessions es WHERE es.exam_id = e.id AND es.user_id = ${viewer_idx}) AS attempts_used,
            (SELECT MAX(es.total_score)::float8 FROM exam_sessions es WHERE es.exam_id = e.id AND es.user_id = ${viewer_idx} AND es.status <> 'disqualified') AS best_score,
            (SELECT es.status FROM exam_sessions es WHERE es.exam_id = e.id AND es.user_id = ${viewer_idx} ORDER BY es.started_at DESC LIMIT 1) AS last_session_status
        FROM exams e
        LEFT JOIN courses c ON c.id = e.course_id
        LEFT JOIN schools s ON s.id = e.school_id
        WHERE {where_sql}
        ORDER BY e.created_at DESC
        LIMIT ${limit_idx} OFFSET ${offset_idx}
        "#
    );

    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, params))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(ExamListItemDto {
            id: row.try_get("", "id")?,
            title: row.try_get("", "title")?,
            description: row.try_get("", "description")?,
            exam_type: row.try_get("", "exam_type")?,
            duration_minutes: row.try_get("", "duration_minutes")?,
            passing_score: row.try_get("", "passing_score")?,
            max_attempts: row.try_get("", "max_attempts")?,
            is_randomized: row.try_get("", "is_randomized")?,
            strict_anticheat: row.try_get("", "strict_anticheat")?,
            max_cheat_warnings: row.try_get("", "max_cheat_warnings")?,
            start_time: row.try_get("", "start_time")?,
            end_time: row.try_get("", "end_time")?,
            status: row.try_get("", "status")?,
            course_id: row.try_get("", "course_id")?,
            course_title: row.try_get("", "course_title")?,
            school_id: row.try_get("", "school_id")?,
            school_name: row.try_get("", "school_name")?,
            questions_count: row.try_get("", "questions_count")?,
            total_points: row.try_get("", "total_points")?,
            attempts_used: row.try_get("", "attempts_used")?,
            best_score: row.try_get("", "best_score")?,
            last_session_status: row.try_get("", "last_session_status")?,
            created_at: row.try_get("", "created_at")?,
        });
    }

    let meta = PaginationMeta::new(query.normalized_page(), query.normalized_per_page(), total as u64);
    Ok((items, meta))
}

pub async fn get_exam_detail(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    exam_id: Uuid,
) -> AppResult<ExamDetailDto> {
    let row = load_exam_row(db, exam_id).await?;
    let can_manage = is_global_exam_manager(viewer);
    if !can_manage {
        if row.status != "published" {
            return Err(AppError::NotFound("Paket ujian tidak ditemukan".to_string()));
        }
        if let Some(sid) = row.school_id {
            if !user_is_school_member(db, viewer.user_id, sid).await? {
                return Err(AppError::ForbiddenSchoolScope(
                    "Ujian ini hanya dapat diakses oleh anggota sekolah terkait".to_string(),
                ));
            }
        }
    }
    fetch_exam_detail_internal(db, &row, can_manage).await
}

async fn user_is_school_member(db: &DatabaseConnection, user_id: Uuid, school_id: Uuid) -> AppResult<bool> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM school_members WHERE school_id = $1 AND user_id = $2 AND status = 'active'",
            [school_id.into(), user_id.into()],
        ))
        .await?;
    Ok(row.map(|r| r.try_get::<i64>("", "cnt").unwrap_or(0)).unwrap_or(0) > 0)
}

async fn ensure_grader_access(db: &DatabaseConnection, user: &AuthUser, exam_school_id: Option<Uuid>) -> AppResult<()> {
    if is_global_exam_manager(user) {
        return Ok(());
    }
    if !user.has_role("mentor") {
        return Err(AppError::Forbidden(
            "Hanya mentor atau pengelola ujian yang dapat menilai esai".to_string(),
        ));
    }
    if let Some(sid) = exam_school_id {
        if !user_is_school_member(db, user.user_id, sid).await? {
            return Err(AppError::ForbiddenSchoolScope(
                "Anda bukan mentor pada sekolah pemilik ujian ini".to_string(),
            ));
        }
    }
    Ok(())
}

async fn ensure_analytics_access(db: &DatabaseConnection, user: &AuthUser, exam_school_id: Option<Uuid>) -> AppResult<()> {
    if is_global_exam_manager(user) {
        return Ok(());
    }
    if user.has_any_role(&["school_admin", "mentor"]) {
        match exam_school_id {
            Some(sid) => {
                if user_is_school_member(db, user.user_id, sid).await? {
                    return Ok(());
                }
                return Err(AppError::ForbiddenSchoolScope(
                    "Anda tidak dapat mengakses analitik ujian milik sekolah lain".to_string(),
                ));
            }
            None => {
                return Err(AppError::ForbiddenSchoolScope(
                    "Analitik ujian global hanya dapat diakses pengelola ujian".to_string(),
                ));
            }
        }
    }
    Err(AppError::Forbidden(
        "Anda tidak memiliki akses ke analitik ujian".to_string(),
    ))
}

async fn ensure_session_view_access(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    session_user_id: Uuid,
    exam_school_id: Option<Uuid>,
) -> AppResult<()> {
    if viewer.user_id == session_user_id {
        return Ok(());
    }
    if is_global_exam_manager(viewer) {
        return Ok(());
    }
    if viewer.has_any_role(&["school_admin", "mentor"]) {
        if let Some(sid) = exam_school_id {
            if user_is_school_member(db, viewer.user_id, sid).await? {
                return Ok(());
            }
            return Err(AppError::ForbiddenSchoolScope(
                "Anda tidak dapat mengakses sesi ujian sekolah lain".to_string(),
            ));
        }
        return Ok(());
    }
    Err(AppError::Forbidden(
        "Anda tidak berhak mengakses sesi ujian ini".to_string(),
    ))
}

// =========================================================
// EXAM SESSION DTOs & START / ANSWER / SUBMIT / ANTI-CHEAT
// =========================================================

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamOptionPublicDto {
    pub id: Uuid,
    pub option_label: String,
    pub option_text: String,
    pub order_index: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamQuestionPublicDto {
    pub id: Uuid,
    pub question_text: String,
    pub question_type: String,
    pub points: f64,
    pub order_index: i32,
    pub options: Vec<ExamOptionPublicDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamSavedAnswerDto {
    pub question_id: Uuid,
    pub answer_payload: JsonValue,
    pub saved_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamSessionStartDto {
    pub session_id: Uuid,
    pub exam_id: Uuid,
    pub exam_title: String,
    pub exam_type: String,
    pub description: String,
    pub duration_minutes: i32,
    pub started_at: DateTime<Utc>,
    pub server_deadline_at: DateTime<Utc>,
    pub remaining_seconds: i64,
    pub server_time: DateTime<Utc>,
    pub status: String,
    pub strict_anticheat: bool,
    pub cheat_warnings_count: i32,
    pub max_cheat_warnings: i32,
    pub max_attempts: i32,
    pub attempt_number: i64,
    pub resumed: bool,
    pub questions: Vec<ExamQuestionPublicDto>,
    pub answers: Vec<ExamSavedAnswerDto>,
    pub ws_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SaveExamAnswerRequest {
    pub question_id: Uuid,
    pub answer_payload: JsonValue,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SaveAnswerResultDto {
    pub question_id: Uuid,
    pub saved_at: DateTime<Utc>,
    pub remaining_seconds: i64,
    pub synced: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamSessionListItemDto {
    pub id: Uuid,
    pub exam_id: Uuid,
    pub exam_title: String,
    pub exam_type: String,
    pub user_id: Uuid,
    pub user_name: String,
    pub started_at: DateTime<Utc>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub total_score: Option<f64>,
    pub passing_score: f64,
    pub passed: Option<bool>,
    pub status: String,
    pub cheat_warnings_count: i32,
}

struct SessionRow {
    id: Uuid,
    exam_id: Uuid,
    user_id: Uuid,
    started_at: DateTime<Utc>,
    server_deadline_at: DateTime<Utc>,
    submitted_at: Option<DateTime<Utc>>,
    total_score: Option<f64>,
    status: String,
    cheat_warnings_count: i32,
    question_order_json: JsonValue,
    exam_title: String,
    exam_description: String,
    exam_type: String,
    duration_minutes: i32,
    passing_score: f64,
    max_attempts: i32,
    is_randomized: bool,
    strict_anticheat: bool,
    max_cheat_warnings: i32,
    exam_course_id: Option<Uuid>,
    exam_school_id: Option<Uuid>,
}

async fn load_session_row(db: &DatabaseConnection, session_id: Uuid) -> AppResult<SessionRow> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT
                s.id, s.exam_id, s.user_id, s.started_at, s.server_deadline_at, s.submitted_at,
                s.total_score::float8 AS total_score, s.status, s.cheat_warnings_count,
                s.question_order_json,
                e.title AS exam_title, e.description AS exam_description, e.exam_type,
                e.duration_minutes, e.passing_score::float8 AS passing_score, e.max_attempts,
                e.is_randomized, e.strict_anticheat, e.max_cheat_warnings,
                e.course_id AS exam_course_id, e.school_id AS exam_school_id
            FROM exam_sessions s
            INNER JOIN exams e ON e.id = s.exam_id
            WHERE s.id = $1
            "#,
            [session_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Sesi ujian tidak ditemukan".to_string()))?;

    Ok(SessionRow {
        id: row.try_get("", "id")?,
        exam_id: row.try_get("", "exam_id")?,
        user_id: row.try_get("", "user_id")?,
        started_at: row.try_get("", "started_at")?,
        server_deadline_at: row.try_get("", "server_deadline_at")?,
        submitted_at: row.try_get("", "submitted_at")?,
        total_score: row.try_get("", "total_score")?,
        status: row.try_get("", "status")?,
        cheat_warnings_count: row.try_get("", "cheat_warnings_count")?,
        question_order_json: row.try_get("", "question_order_json")?,
        exam_title: row.try_get("", "exam_title")?,
        exam_description: row.try_get("", "exam_description")?,
        exam_type: row.try_get("", "exam_type")?,
        duration_minutes: row.try_get("", "duration_minutes")?,
        passing_score: row.try_get("", "passing_score")?,
        max_attempts: row.try_get("", "max_attempts")?,
        is_randomized: row.try_get("", "is_randomized")?,
        strict_anticheat: row.try_get("", "strict_anticheat")?,
        max_cheat_warnings: row.try_get("", "max_cheat_warnings")?,
        exam_course_id: row.try_get("", "exam_course_id")?,
        exam_school_id: row.try_get("", "exam_school_id")?,
    })
}

fn remaining_seconds_of(session: &SessionRow) -> i64 {
    (session.server_deadline_at - Utc::now()).num_seconds().max(0)
}

fn is_past_grace(session: &SessionRow) -> bool {
    Utc::now() > session.server_deadline_at + Duration::seconds(GRACE_SECONDS)
}

fn seed_from_bytes(parts: &[u128]) -> u64 {
    let mut seed: u64 = 0x9E37_79B9_7F4A_7C15;
    for p in parts {
        seed ^= (*p as u64).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        seed = seed.rotate_left(17) ^ ((*p >> 64) as u64).wrapping_mul(0x94D0_49BB_1331_11EB);
    }
    seed | 1
}

fn deterministic_shuffle<T>(items: &mut Vec<T>, mut seed: u64) {
    let len = items.len();
    if len <= 1 {
        return;
    }
    for i in (1..len).rev() {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        let j = (seed as usize) % (i + 1);
        items.swap(i, j);
    }
}

fn parse_question_order(value: &JsonValue) -> Vec<Uuid> {
    value
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().and_then(|s| Uuid::parse_str(s).ok()))
                .collect()
        })
        .unwrap_or_default()
}

async fn load_exam_question_points(db: &DatabaseConnection, exam_id: Uuid) -> AppResult<Vec<(Uuid, f64, i32)>> {
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT eq.question_id, eq.points::float8 AS points, eq.order_index
            FROM exam_questions eq
            INNER JOIN questions q ON q.id = eq.question_id
            WHERE eq.exam_id = $1
            ORDER BY eq.order_index ASC, q.created_at ASC
            "#,
            [exam_id.into()],
        ))
        .await?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push((
            r.try_get("", "question_id")?,
            r.try_get("", "points")?,
            r.try_get("", "order_index")?,
        ));
    }
    Ok(out)
}

async fn load_exam_questions_full(db: &DatabaseConnection, exam_id: Uuid) -> AppResult<Vec<(Uuid, f64, QuestionDto)>> {
    let base = load_exam_question_points(db, exam_id).await?;
    let mut out = Vec::with_capacity(base.len());
    for (qid, points, _) in base {
        let q = fetch_question_dto(db, qid).await?;
        out.push((qid, points, q));
    }
    Ok(out)
}

async fn build_public_questions_for_session(
    db: &DatabaseConnection,
    session: &SessionRow,
) -> AppResult<Vec<ExamQuestionPublicDto>> {
    let points_map: HashMap<Uuid, f64> = load_exam_question_points(db, session.exam_id)
        .await?
        .into_iter()
        .map(|(qid, pts, _)| (qid, pts))
        .collect();
    let mut order = parse_question_order(&session.question_order_json);
    if order.is_empty() {
        order = load_exam_question_points(db, session.exam_id)
            .await?
            .into_iter()
            .map(|(qid, _, _)| qid)
            .collect();
    }

    let mut questions = Vec::with_capacity(order.len());
    for (pos, qid) in order.into_iter().enumerate() {
        let Ok(q) = fetch_question_dto(db, qid).await else {
            continue;
        };
        let points = points_map.get(&qid).copied().unwrap_or(1.0);
        let mut options: Vec<QuestionOptionDto> = q.options.clone();
        options.sort_by(|a, b| {
            a.order_index
                .cmp(&b.order_index)
                .then_with(|| a.option_label.cmp(&b.option_label))
        });
        if session.is_randomized && options.len() > 1 {
            let seed = seed_from_bytes(&[
                session.id.as_u128(),
                session.id.as_u128().rotate_left(29),
                qid.as_u128(),
                qid.as_u128().rotate_left(47),
            ]);
            deterministic_shuffle(&mut options, seed);
        }
        let public_options = options
            .into_iter()
            .enumerate()
            .map(|(idx, o)| ExamOptionPublicDto {
                id: o.id,
                option_label: o.option_label,
                option_text: o.option_text,
                order_index: (idx + 1) as i32,
            })
            .collect();

        questions.push(ExamQuestionPublicDto {
            id: q.id,
            question_text: q.question_text,
            question_type: q.question_type,
            points,
            order_index: (pos + 1) as i32,
            options: public_options,
        });
    }
    Ok(questions)
}

async fn load_saved_answers(db: &DatabaseConnection, session_id: Uuid) -> AppResult<Vec<ExamSavedAnswerDto>> {
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT question_id, answer_payload, saved_at
            FROM exam_answers WHERE session_id = $1
            ORDER BY saved_at ASC
            "#,
            [session_id.into()],
        ))
        .await?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(ExamSavedAnswerDto {
            question_id: r.try_get("", "question_id")?,
            answer_payload: r.try_get("", "answer_payload")?,
            saved_at: r.try_get("", "saved_at")?,
        });
    }
    Ok(out)
}

async fn count_attempts(db: &DatabaseConnection, exam_id: Uuid, user_id: Uuid) -> AppResult<i64> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM exam_sessions WHERE exam_id = $1 AND user_id = $2",
            [exam_id.into(), user_id.into()],
        ))
        .await?;
    Ok(row.map(|r| r.try_get::<i64>("", "cnt").unwrap_or(0)).unwrap_or(0))
}

async fn build_start_dto(
    db: &DatabaseConnection,
    session_id: Uuid,
    resumed: bool,
) -> AppResult<ExamSessionStartDto> {
    let session = load_session_row(db, session_id).await?;
    let (questions, answers) = if session.status == "in_progress" {
        (
            build_public_questions_for_session(db, &session).await?,
            load_saved_answers(db, session.id).await?,
        )
    } else {
        (Vec::new(), load_saved_answers(db, session.id).await?)
    };
    let attempt_number = count_attempts(db, session.exam_id, session.user_id).await?;
    Ok(ExamSessionStartDto {
        session_id: session.id,
        exam_id: session.exam_id,
        exam_title: session.exam_title.clone(),
        exam_type: session.exam_type.clone(),
        description: session.exam_description.clone(),
        duration_minutes: session.duration_minutes,
        started_at: session.started_at,
        server_deadline_at: session.server_deadline_at,
        remaining_seconds: remaining_seconds_of(&session),
        server_time: Utc::now(),
        status: session.status.clone(),
        strict_anticheat: session.strict_anticheat,
        cheat_warnings_count: session.cheat_warnings_count,
        max_cheat_warnings: session.max_cheat_warnings,
        max_attempts: session.max_attempts,
        attempt_number,
        resumed,
        questions,
        answers,
        ws_url: format!("/ws/exam/{}", session.id),
    })
}

pub async fn start_exam(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    exam_id: Uuid,
) -> AppResult<ExamSessionStartDto> {
    let exam = load_exam_row(db, exam_id).await?;
    if exam.status != "published" {
        return Err(AppError::BadRequest(
            "Paket ujian belum dipublikasikan".to_string(),
        ));
    }
    let now = Utc::now();
    if let Some(st) = exam.start_time {
        if now < st {
            return Err(AppError::BadRequest(format!(
                "Ujian belum dibuka. Jadwal mulai: {}",
                st.to_rfc3339()
            )));
        }
    }
    if let Some(et) = exam.end_time {
        if now > et {
            return Err(AppError::BadRequest(
                "Ujian sudah ditutup karena melewati batas waktu".to_string(),
            ));
        }
    }
    if let Some(sid) = exam.school_id {
        if !user_is_school_member(db, viewer.user_id, sid).await? {
            return Err(AppError::ForbiddenSchoolScope(
                "Ujian ini hanya dapat diikuti oleh siswa dari sekolah terkait".to_string(),
            ));
        }
    }

    // Resume existing active session (Single Active Session Lock)
    if let Some(existing) = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM exam_sessions WHERE exam_id = $1 AND user_id = $2 AND status = 'in_progress' LIMIT 1",
            [exam_id.into(), viewer.user_id.into()],
        ))
        .await?
    {
        let existing_id: Uuid = existing.try_get("", "id")?;
        let existing_session = load_session_row(db, existing_id).await?;
        if is_past_grace(&existing_session) {
            finalize_session(db, existing_id, Some("auto_submitted")).await?;
        } else {
            return build_start_dto(db, existing_id, true).await;
        }
    }

    let attempts = count_attempts(db, exam_id, viewer.user_id).await?;
    if attempts >= exam.max_attempts as i64 {
        return Err(AppError::Forbidden(
            "Batas maksimum percobaan ujian telah tercapai".to_string(),
        ));
    }

    let mut order: Vec<Uuid> = load_exam_question_points(db, exam_id)
        .await?
        .into_iter()
        .map(|(qid, _, _)| qid)
        .collect();
    if order.is_empty() {
        return Err(AppError::BadRequest(
            "Paket ujian belum memiliki soal".to_string(),
        ));
    }
    if exam.is_randomized && order.len() > 1 {
        let randomizer = Uuid::new_v4();
        let seed = seed_from_bytes(&[randomizer.as_u128(), now.timestamp_nanos_opt().unwrap_or(0) as u128]);
        deterministic_shuffle(&mut order, seed);
    }

    let session_id = Uuid::now_v7();
    let started_at = now;
    let mut deadline = started_at + Duration::minutes(exam.duration_minutes as i64);
    if let Some(et) = exam.end_time {
        if et < deadline {
            deadline = et;
        }
    }
    let order_json = json!(order.iter().map(|u| u.to_string()).collect::<Vec<_>>());

    let insert_res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO exam_sessions
                (id, exam_id, user_id, started_at, server_deadline_at, status, cheat_warnings_count, question_order_json, updated_at)
            VALUES ($1, $2, $3, $4, $5, 'in_progress', 0, $6::jsonb, NOW())
            "#,
            [
                session_id.into(),
                exam_id.into(),
                viewer.user_id.into(),
                started_at.into(),
                deadline.into(),
                json_text(&order_json).into(),
            ],
        ))
        .await;

    if let Err(err) = insert_res {
        // Race condition: another request created the active session first → resume it.
        if let Some(existing) = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM exam_sessions WHERE exam_id = $1 AND user_id = $2 AND status = 'in_progress' LIMIT 1",
                [exam_id.into(), viewer.user_id.into()],
            ))
            .await?
        {
            let existing_id: Uuid = existing.try_get("", "id")?;
            return build_start_dto(db, existing_id, true).await;
        }
        return Err(err.into());
    }

    let _ = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO activity_logs (id, user_id, action, module, entity_type, entity_id) VALUES ($1, $2, $3, 'GM-EXAM', 'exam_session', $4)",
            [
                Uuid::now_v7().into(),
                viewer.user_id.into(),
                format!("Memulai ujian CBT: {}", exam.title).into(),
                session_id.into(),
            ],
        ))
        .await;

    build_start_dto(db, session_id, false).await
}

pub async fn get_session_state(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    session_id: Uuid,
) -> AppResult<ExamSessionStartDto> {
    let session = load_session_row(db, session_id).await?;
    ensure_session_view_access(db, viewer, session.user_id, session.exam_school_id).await?;
    if session.status == "in_progress" && is_past_grace(&session) {
        finalize_session(db, session.id, Some("auto_submitted")).await?;
    }
    build_start_dto(db, session_id, true).await
}

pub async fn save_answer(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    session_id: Uuid,
    req: SaveExamAnswerRequest,
) -> AppResult<SaveAnswerResultDto> {
    let session = load_session_row(db, session_id).await?;
    if session.user_id != viewer.user_id {
        return Err(AppError::Forbidden(
            "Anda hanya dapat menjawab sesi ujian milik Anda sendiri".to_string(),
        ));
    }
    if session.status != "in_progress" {
        return Err(AppError::Conflict(
            "Sesi ujian sudah tidak aktif / telah dikumpulkan".to_string(),
        ));
    }
    if is_past_grace(&session) {
        finalize_session(db, session.id, Some("auto_submitted")).await?;
        return Err(AppError::Conflict(
            "Waktu ujian telah habis; jawaban ditolak dan sesi dikumpulkan otomatis".to_string(),
        ));
    }
    // Validate question belongs to exam
    let qexists = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT q.id FROM exam_questions eq INNER JOIN questions q ON q.id = eq.question_id WHERE eq.exam_id = $1 AND eq.question_id = $2",
            [session.exam_id.into(), req.question_id.into()],
        ))
        .await?;
    if qexists.is_none() {
        return Err(AppError::BadRequest(
            "Soal tidak termasuk dalam paket ujian sesi ini".to_string(),
        ));
    }
    let payload_text = json_text(&req.answer_payload);
    if payload_text.len() > 16 * 1024 {
        return Err(AppError::Validation(
            "Payload jawaban terlalu besar (maksimal 16KB)".to_string(),
        ));
    }

    let saved_at = Utc::now();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO exam_answers (id, session_id, question_id, answer_payload, saved_at)
        VALUES ($1, $2, $3, $4::jsonb, $5)
        ON CONFLICT (session_id, question_id) DO UPDATE
        SET answer_payload = EXCLUDED.answer_payload,
            saved_at = EXCLUDED.saved_at,
            awarded_score = NULL,
            is_correct = NULL,
            graded_by = NULL,
            graded_at = NULL,
            feedback = ''
        "#,
        [
            Uuid::now_v7().into(),
            session.id.into(),
            req.question_id.into(),
            payload_text.into(),
            saved_at.into(),
        ],
    ))
    .await?;

    Ok(SaveAnswerResultDto {
        question_id: req.question_id,
        saved_at,
        remaining_seconds: remaining_seconds_of(&session),
        synced: true,
    })
}

fn as_uuid_value(v: &JsonValue) -> Option<Uuid> {
    v.as_str().and_then(|s| Uuid::parse_str(s.trim()).ok())
}

fn as_uuid_vec(v: Option<&JsonValue>) -> Vec<Uuid> {
    v.and_then(|val| val.as_array())
        .map(|arr| arr.iter().filter_map(as_uuid_value).collect())
        .unwrap_or_default()
}

fn options_sorted(q: &QuestionDto) -> Vec<&QuestionOptionDto> {
    let mut opts: Vec<&QuestionOptionDto> = q.options.iter().collect();
    opts.sort_by(|a, b| {
        a.order_index
            .cmp(&b.order_index)
            .then_with(|| a.option_label.cmp(&b.option_label))
    });
    opts
}

fn normalize_short_answer(text: &str, case_sensitive: bool) -> String {
    let collapsed = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if case_sensitive {
        collapsed
    } else {
        collapsed.to_lowercase()
    }
}

/// Grades objective question types. Returns (is_correct, awarded_score).
pub fn grade_objective_question(q: &QuestionDto, payload: Option<&JsonValue>, points: f64) -> (bool, f64) {
    let Some(payload) = payload else {
        return (false, 0.0);
    };
    if payload.is_null() {
        return (false, 0.0);
    }
    match q.question_type.as_str() {
        "multiple_choice" | "true_false" => {
            let correct_opt = q.options.iter().find(|o| o.is_correct);
            let selected: Option<&QuestionOptionDto> = if let Some(id) =
                payload.get("selected_option_id").and_then(as_uuid_value)
            {
                q.options.iter().find(|o| o.id == id)
            } else if let Some(label) = payload.get("selected_option_label").and_then(|v| v.as_str()) {
                q.options
                    .iter()
                    .find(|o| o.option_label.eq_ignore_ascii_case(label.trim()))
            } else if let Some(idx) = payload.get("selected_index").and_then(|v| v.as_i64()) {
                options_sorted(q).get(idx.max(0) as usize).copied()
            } else if let Some(label) = payload.as_str() {
                q.options
                    .iter()
                    .find(|o| o.option_label.eq_ignore_ascii_case(label.trim()))
            } else {
                None
            };
            let is_correct = match (selected, correct_opt) {
                (Some(s), Some(c)) => s.id == c.id,
                _ => false,
            };
            (is_correct, if is_correct { round2(points) } else { 0.0 })
        }
        "complex_multiple_choice" => {
            let mut selected_ids: HashSet<Uuid> =
                as_uuid_vec(payload.get("selected_option_ids")).into_iter().collect();
            if selected_ids.is_empty() {
                if let Some(labels) = payload.get("selected_option_labels").and_then(|v| v.as_array()) {
                    for label_val in labels {
                        if let Some(label) = label_val.as_str() {
                            if let Some(opt) = q
                                .options
                                .iter()
                                .find(|o| o.option_label.eq_ignore_ascii_case(label.trim()))
                            {
                                selected_ids.insert(opt.id);
                            }
                        }
                    }
                }
            }
            let correct_ids: HashSet<Uuid> = q
                .options
                .iter()
                .filter(|o| o.is_correct)
                .map(|o| o.id)
                .collect();
            let is_correct = !correct_ids.is_empty() && selected_ids == correct_ids;
            (is_correct, if is_correct { round2(points) } else { 0.0 })
        }
        "short_answer" => {
            let answer_text = payload
                .get("text")
                .or_else(|| payload.get("answer"))
                .and_then(|v| v.as_str())
                .or_else(|| payload.as_str())
                .unwrap_or("");
            let case_sensitive = q
                .answer_key_json
                .get("case_sensitive")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let normalized = normalize_short_answer(answer_text, case_sensitive);
            if normalized.is_empty() {
                return (false, 0.0);
            }
            let accepted: Vec<String> = q
                .answer_key_json
                .get("accepted_answers")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str())
                        .map(|s| normalize_short_answer(s, case_sensitive))
                        .collect()
                })
                .unwrap_or_default();
            let is_correct = accepted.iter().any(|a| a == &normalized);
            (is_correct, if is_correct { round2(points) } else { 0.0 })
        }
        "matching" => {
            let mut mapping: HashMap<Uuid, Uuid> = HashMap::new();
            if let Some(matches) = payload.get("matches") {
                if let Some(obj) = matches.as_object() {
                    for (k, v) in obj {
                        if let (Ok(left), Some(right)) = (Uuid::parse_str(k.trim()), as_uuid_value(v)) {
                            mapping.insert(left, right);
                        }
                    }
                } else if let Some(arr) = matches.as_array() {
                    for item in arr {
                        let left = item
                            .get("left_option_id")
                            .or_else(|| item.get("left"))
                            .and_then(as_uuid_value);
                        let right = item
                            .get("right_option_id")
                            .or_else(|| item.get("right"))
                            .and_then(as_uuid_value);
                        if let (Some(l), Some(r)) = (left, right) {
                            mapping.insert(l, r);
                        }
                    }
                }
            }
            let mut pairs: HashMap<String, (Option<&QuestionOptionDto>, Option<&QuestionOptionDto>)> =
                HashMap::new();
            for opt in &q.options {
                let key = opt
                    .match_pair_key
                    .clone()
                    .unwrap_or_else(|| "default".to_string());
                let entry = pairs.entry(key).or_insert((None, None));
                let lowered = opt.option_label.to_lowercase();
                if lowered.starts_with('l') {
                    entry.0 = Some(opt);
                } else if lowered.starts_with('r') {
                    entry.1 = Some(opt);
                }
            }
            let mut total_pairs = 0usize;
            let mut matched_pairs = 0usize;
            for (_, (left, right)) in pairs {
                if let (Some(l), Some(r)) = (left, right) {
                    total_pairs += 1;
                    if mapping.get(&l.id) == Some(&r.id) {
                        matched_pairs += 1;
                    }
                }
            }
            if total_pairs == 0 {
                return (false, 0.0);
            }
            let ratio = matched_pairs as f64 / total_pairs as f64;
            let awarded = round2(points * ratio);
            let is_correct = matched_pairs == total_pairs;
            (is_correct, awarded)
        }
        "essay" => (false, 0.0),
        _ => (false, 0.0),
    }
}

fn correct_answer_summary(q: &QuestionDto) -> Option<JsonValue> {
    match q.question_type.as_str() {
        "multiple_choice" | "true_false" | "complex_multiple_choice" => {
            let corrects: Vec<JsonValue> = options_sorted(q)
                .into_iter()
                .filter(|o| o.is_correct)
                .map(|o| {
                    json!({
                        "id": o.id,
                        "label": o.option_label,
                        "text": o.option_text,
                    })
                })
                .collect();
            Some(json!({ "correct_options": corrects }))
        }
        "short_answer" => Some(json!({
            "accepted_answers": q.answer_key_json.get("accepted_answers").cloned().unwrap_or(json!([])),
            "case_sensitive": q.answer_key_json.get("case_sensitive").and_then(|v| v.as_bool()).unwrap_or(false)
        })),
        "matching" => {
            let mut pairs_map: HashMap<String, (Option<&QuestionOptionDto>, Option<&QuestionOptionDto>)> =
                HashMap::new();
            for opt in &q.options {
                let key = opt
                    .match_pair_key
                    .clone()
                    .unwrap_or_else(|| "default".to_string());
                let entry = pairs_map.entry(key).or_insert((None, None));
                let lowered = opt.option_label.to_lowercase();
                if lowered.starts_with('l') {
                    entry.0 = Some(opt);
                } else if lowered.starts_with('r') {
                    entry.1 = Some(opt);
                }
            }
            let pairs: Vec<JsonValue> = pairs_map
                .into_iter()
                .filter_map(|(key, (l, r))| match (l, r) {
                    (Some(left), Some(right)) => Some(json!({
                        "match_pair_key": key,
                        "left_option_id": left.id,
                        "left_label": left.option_label,
                        "left_text": left.option_text,
                        "right_option_id": right.id,
                        "right_label": right.option_label,
                        "right_text": right.option_text,
                    })),
                    _ => None,
                })
                .collect();
            Some(json!({ "pairs": pairs }))
        }
        _ => None,
    }
}

/// Finalize a session: grade objective answers, compute total score, update status, and auto-issue certificate on pass.
async fn finalize_session(
    db: &DatabaseConnection,
    session_id: Uuid,
    forced_status: Option<&str>,
) -> AppResult<()> {
    let session = load_session_row(db, session_id).await?;
    if session.status != "in_progress" {
        return Ok(());
    }
    let questions = load_exam_questions_full(db, session.exam_id).await?;
    let answers_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT question_id, answer_payload FROM exam_answers WHERE session_id = $1",
            [session_id.into()],
        ))
        .await?;
    let mut payload_map: HashMap<Uuid, JsonValue> = HashMap::new();
    for r in answers_rows {
        let qid: Uuid = r.try_get("", "question_id")?;
        let payload: JsonValue = r.try_get("", "answer_payload")?;
        payload_map.insert(qid, payload);
    }

    let has_essay = questions.iter().any(|(_, _, q)| q.question_type == "essay");
    let mut total_points = 0.0f64;
    let mut earned_points = 0.0f64;

    let txn = db.begin().await?;
    for (qid, points, q) in &questions {
        total_points += *points;
        let payload = payload_map.get(qid).cloned();
        if q.question_type == "essay" {
            // Ensure an answer row exists (awaiting mentor grading)
            let payload_val = payload.unwrap_or_else(|| json!({}));
            txn.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO exam_answers (id, session_id, question_id, answer_payload, saved_at)
                VALUES ($1, $2, $3, $4::jsonb, NOW())
                ON CONFLICT (session_id, question_id) DO NOTHING
                "#,
                [
                    Uuid::now_v7().into(),
                    session.id.into(),
                    (*qid).into(),
                    json_text(&payload_val).into(),
                ],
            ))
            .await?;
        } else {
            let (is_correct, awarded) = grade_objective_question(q, payload.as_ref(), *points);
            earned_points += awarded;
            txn.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO exam_answers
                    (id, session_id, question_id, answer_payload, awarded_score, is_correct, saved_at, graded_at)
                VALUES ($1, $2, $3, $4::jsonb, $5, $6, NOW(), NOW())
                ON CONFLICT (session_id, question_id) DO UPDATE
                SET awarded_score = EXCLUDED.awarded_score,
                    is_correct = EXCLUDED.is_correct,
                    graded_at = NOW()
                "#,
                [
                    Uuid::now_v7().into(),
                    session.id.into(),
                    (*qid).into(),
                    json_text(&payload.unwrap_or_else(|| json!({}))).into(),
                    awarded.into(),
                    is_correct.into(),
                ],
            ))
            .await?;
        }
    }

    let total_score = if total_points > 0.0 {
        round2((earned_points / total_points) * 100.0)
    } else {
        0.0
    };

    let status = match forced_status {
        Some(s) => s.to_string(),
        None => {
            if has_essay {
                "submitted".to_string()
            } else {
                "graded".to_string()
            }
        }
    };

    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE exam_sessions
        SET submitted_at = COALESCE(submitted_at, NOW()),
            total_score = $1,
            status = $2,
            updated_at = NOW()
        WHERE id = $3
        "#,
        [total_score.into(), status.clone().into(), session.id.into()],
    ))
    .await?;
    txn.commit().await?;

    // Auto-issue certificate for passing final results (non-disqualified, no pending essay)
    let final_status_eligible = status == "graded" || status == "auto_submitted";
    if final_status_eligible && !has_essay && total_score >= session.passing_score {
        let _ = certificate_service::issue_for_exam(
            db,
            session.user_id,
            session.exam_id,
            total_score,
        )
        .await;
    }
    Ok(())
}

pub async fn submit_exam(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    session_id: Uuid,
) -> AppResult<ExamResultDto> {
    let session = load_session_row(db, session_id).await?;
    if session.user_id != viewer.user_id {
        return Err(AppError::Forbidden(
            "Anda hanya dapat mengumpulkan sesi ujian milik Anda sendiri".to_string(),
        ));
    }
    if session.status == "in_progress" {
        if is_past_grace(&session) {
            finalize_session(db, session.id, Some("auto_submitted")).await?;
        } else {
            finalize_session(db, session.id, None).await?;
        }
    }
    get_session_result(db, viewer, session_id).await
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamResultQuestionDto {
    pub question_id: Uuid,
    pub question_text: String,
    pub question_type: String,
    pub competency_tag: String,
    pub points: f64,
    pub answer_payload: JsonValue,
    pub awarded_score: Option<f64>,
    pub is_correct: Option<bool>,
    pub feedback: Option<String>,
    pub graded_at: Option<DateTime<Utc>>,
    pub explanation: String,
    pub correct_answer: Option<JsonValue>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CompetencyMasteryDto {
    pub competency_tag: String,
    pub questions_count: i64,
    pub correct_count: i64,
    pub points_earned: f64,
    pub points_total: f64,
    pub score_percentage: f64,
    pub mastery_level: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct RemedialCourseDto {
    pub course_id: Uuid,
    pub title: String,
    pub slug: String,
    pub level: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamCheatLogDto {
    pub id: Uuid,
    pub event_type: String,
    pub metadata: JsonValue,
    pub occurred_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamResultDto {
    pub session_id: Uuid,
    pub exam_id: Uuid,
    pub exam_title: String,
    pub exam_type: String,
    pub user_id: Uuid,
    pub user_name: String,
    pub status: String,
    pub started_at: DateTime<Utc>,
    pub server_deadline_at: DateTime<Utc>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub total_score: Option<f64>,
    pub passing_score: f64,
    pub passed: bool,
    pub correct_count: i64,
    pub objective_count: i64,
    pub essay_count: i64,
    pub essay_pending_count: i64,
    pub cheat_warnings_count: i32,
    pub max_cheat_warnings: i32,
    pub competencies: Vec<CompetencyMasteryDto>,
    pub questions: Vec<ExamResultQuestionDto>,
    pub remedial_recommendations: Vec<RemedialCourseDto>,
    pub cheat_logs: Vec<ExamCheatLogDto>,
    pub certificate: Option<CertificateDto>,
}

fn mastery_level(score: f64) -> String {
    if score >= 80.0 {
        "Menguasai".to_string()
    } else if score >= 60.0 {
        "Berkembang".to_string()
    } else {
        "Perlu Penguatan".to_string()
    }
}

pub async fn get_session_result(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    session_id: Uuid,
) -> AppResult<ExamResultDto> {
    let mut session = load_session_row(db, session_id).await?;
    ensure_session_view_access(db, viewer, session.user_id, session.exam_school_id).await?;
    if session.status == "in_progress" {
        if is_past_grace(&session) {
            finalize_session(db, session.id, Some("auto_submitted")).await?;
            session = load_session_row(db, session_id).await?;
        } else {
            return Err(AppError::BadRequest(
                "Ujian masih berlangsung dan belum dikumpulkan".to_string(),
            ));
        }
    }

    let user_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT full_name FROM users WHERE id = $1",
            [session.user_id.into()],
        ))
        .await?;
    let user_name: String = user_row
        .map(|r| r.try_get("", "full_name").unwrap_or_else(|_| "Peserta".to_string()))
        .unwrap_or_else(|| "Peserta".to_string());

    let questions_full = load_exam_questions_full(db, session.exam_id).await?;
    let answer_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT question_id, answer_payload, awarded_score::float8 AS awarded_score,
                   is_correct, feedback, graded_at
            FROM exam_answers WHERE session_id = $1
            "#,
            [session.id.into()],
        ))
        .await?;

    struct AnswerRow {
        payload: JsonValue,
        awarded: Option<f64>,
        is_correct: Option<bool>,
        feedback: Option<String>,
        graded_at: Option<DateTime<Utc>>,
    }
    let mut answers: HashMap<Uuid, AnswerRow> = HashMap::new();
    for r in answer_rows {
        let qid: Uuid = r.try_get("", "question_id")?;
        let feedback_raw: String = r.try_get("", "feedback").unwrap_or_default();
        answers.insert(
            qid,
            AnswerRow {
                payload: r.try_get("", "answer_payload")?,
                awarded: r.try_get("", "awarded_score")?,
                is_correct: r.try_get("", "is_correct")?,
                feedback: if feedback_raw.trim().is_empty() {
                    None
                } else {
                    Some(feedback_raw)
                },
                graded_at: r.try_get("", "graded_at")?,
            },
        );
    }

    let mut result_questions = Vec::with_capacity(questions_full.len());
    let mut competency_acc: HashMap<String, (i64, i64, f64, f64)> = HashMap::new();
    let mut correct_count = 0i64;
    let mut objective_count = 0i64;
    let mut essay_count = 0i64;
    let mut essay_pending_count = 0i64;

    for (qid, points, q) in &questions_full {
        let ans = answers.get(qid);
        let awarded = ans.and_then(|a| a.awarded);
        let is_correct = ans.and_then(|a| a.is_correct);
        let is_essay = q.question_type == "essay";
        if is_essay {
            essay_count += 1;
            if awarded.is_none() {
                essay_pending_count += 1;
            }
        } else {
            objective_count += 1;
        }
        if is_correct == Some(true) {
            correct_count += 1;
        }
        let acc = competency_acc
            .entry(q.competency_tag.clone())
            .or_insert((0, 0, 0.0, 0.0));
        acc.0 += 1;
        if is_correct == Some(true) {
            acc.1 += 1;
        }
        acc.2 += awarded.unwrap_or(0.0);
        acc.3 += *points;

        result_questions.push(ExamResultQuestionDto {
            question_id: *qid,
            question_text: q.question_text.clone(),
            question_type: q.question_type.clone(),
            competency_tag: q.competency_tag.clone(),
            points: *points,
            answer_payload: ans.map(|a| a.payload.clone()).unwrap_or(JsonValue::Null),
            awarded_score: awarded,
            is_correct,
            feedback: ans.and_then(|a| a.feedback.clone()),
            graded_at: ans.and_then(|a| a.graded_at),
            explanation: q.explanation.clone(),
            correct_answer: correct_answer_summary(q),
        });
    }

    let mut competencies: Vec<CompetencyMasteryDto> = competency_acc
        .into_iter()
        .map(|(tag, (qcount, correct, earned, total))| {
            let pct = if total > 0.0 {
                round2((earned / total) * 100.0)
            } else {
                0.0
            };
            CompetencyMasteryDto {
                competency_tag: tag,
                questions_count: qcount,
                correct_count: correct,
                points_earned: round2(earned),
                points_total: round2(total),
                score_percentage: pct,
                mastery_level: mastery_level(pct),
            }
        })
        .collect();
    competencies.sort_by(|a, b| a.competency_tag.cmp(&b.competency_tag));

    let total_score = session.total_score;
    let passed = matches!(session.status.as_str(), "graded" | "auto_submitted")
        && essay_pending_count == 0
        && total_score.unwrap_or(0.0) >= session.passing_score;

    // Remedial recommendations
    let needs_remedial =
        !passed || competencies.iter().any(|c| c.score_percentage < 75.0);
    let mut remedial = Vec::new();
    if needs_remedial {
        let weak_tag = competencies
            .iter()
            .min_by(|a, b| a.score_percentage.partial_cmp(&b.score_percentage).unwrap_or(std::cmp::Ordering::Equal))
            .map(|c| c.competency_tag.clone())
            .unwrap_or_else(|| "Literasi Digital".to_string());
        let course_rows = db
            .query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT id, title, slug, level
                FROM courses
                WHERE status = 'published'
                ORDER BY (id = COALESCE($1, '00000000-0000-0000-0000-000000000000'::uuid)) DESC, created_at ASC
                LIMIT 3
                "#,
                [session.exam_course_id.into()],
            ))
            .await?;
        for row in course_rows {
            let cid: Uuid = row.try_get("", "id")?;
            let reason = if Some(cid) == session.exam_course_id {
                "Materi utama yang diujikan pada paket ini".to_string()
            } else {
                format!("Penguatan kompetensi: {weak_tag}")
            };
            remedial.push(RemedialCourseDto {
                course_id: cid,
                title: row.try_get("", "title")?,
                slug: row.try_get("", "slug")?,
                level: row.try_get("", "level")?,
                reason,
            });
        }
    }

    // Cheat logs
    let cheat_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT id, event_type, metadata, occurred_at
            FROM exam_cheat_logs WHERE session_id = $1
            ORDER BY occurred_at DESC
            "#,
            [session.id.into()],
        ))
        .await?;
    let mut cheat_logs = Vec::with_capacity(cheat_rows.len());
    for r in cheat_rows {
        cheat_logs.push(ExamCheatLogDto {
            id: r.try_get("", "id")?,
            event_type: r.try_get("", "event_type")?,
            metadata: r.try_get("", "metadata")?,
            occurred_at: r.try_get("", "occurred_at")?,
        });
    }

    let certificate = certificate_service::get_certificate_by_exam(db, session.user_id, session.exam_id).await?;

    Ok(ExamResultDto {
        session_id: session.id,
        exam_id: session.exam_id,
        exam_title: session.exam_title.clone(),
        exam_type: session.exam_type.clone(),
        user_id: session.user_id,
        user_name,
        status: session.status.clone(),
        started_at: session.started_at,
        server_deadline_at: session.server_deadline_at,
        submitted_at: session.submitted_at,
        total_score,
        passing_score: session.passing_score,
        passed,
        correct_count,
        objective_count,
        essay_count,
        essay_pending_count,
        cheat_warnings_count: session.cheat_warnings_count,
        max_cheat_warnings: session.max_cheat_warnings,
        competencies,
        questions: result_questions,
        remedial_recommendations: remedial,
        cheat_logs,
        certificate,
    })
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct GradeEssayInput {
    pub question_id: Uuid,
    pub score: f64,
    pub feedback: Option<String>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct GradeExamSessionRequest {
    pub essay_scores: Vec<GradeEssayInput>,
}

pub async fn grade_exam_session(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    session_id: Uuid,
    req: GradeExamSessionRequest,
) -> AppResult<ExamResultDto> {
    let mut session = load_session_row(db, session_id).await?;
    ensure_grader_access(db, viewer, session.exam_school_id).await?;
    if session.status == "in_progress" {
        return Err(AppError::BadRequest(
            "Sesi ujian masih berlangsung dan belum dapat dinilai".to_string(),
        ));
    }
    if req.essay_scores.is_empty() {
        return Err(AppError::Validation(
            "Daftar nilai esai tidak boleh kosong".to_string(),
        ));
    }

    let questions = load_exam_questions_full(db, session.exam_id).await?;
    let essay_map: HashMap<Uuid, f64> = questions
        .iter()
        .filter(|(_, _, q)| q.question_type == "essay")
        .map(|(qid, points, _)| (*qid, *points))
        .collect();

    let txn = db.begin().await?;
    for item in &req.essay_scores {
        let Some(max_points) = essay_map.get(&item.question_id) else {
            return Err(AppError::BadRequest(format!(
                "Soal {} bukan soal esai pada ujian ini",
                item.question_id
            )));
        };
        if item.score < 0.0 || item.score > *max_points {
            return Err(AppError::Validation(format!(
                "Skor esai harus antara 0 dan {max_points}"
            )));
        }
        let is_correct = item.score >= (max_points * 0.6);
        txn.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO exam_answers
                (id, session_id, question_id, answer_payload, awarded_score, is_correct, saved_at, graded_by, graded_at, feedback)
            VALUES ($1, $2, $3, '{}'::jsonb, $4, $5, NOW(), $6, NOW(), $7)
            ON CONFLICT (session_id, question_id) DO UPDATE
            SET awarded_score = EXCLUDED.awarded_score,
                is_correct = EXCLUDED.is_correct,
                graded_by = EXCLUDED.graded_by,
                graded_at = NOW(),
                feedback = EXCLUDED.feedback
            "#,
            [
                Uuid::now_v7().into(),
                session.id.into(),
                item.question_id.into(),
                round2(item.score).into(),
                is_correct.into(),
                viewer.user_id.into(),
                item.feedback.clone().unwrap_or_default().into(),
            ],
        ))
        .await?;
    }

    // Recompute total score across all questions
    let ans_rows = txn
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT question_id, awarded_score::float8 AS awarded_score FROM exam_answers WHERE session_id = $1",
            [session.id.into()],
        ))
        .await?;
    let mut awarded_map: HashMap<Uuid, Option<f64>> = HashMap::new();
    for r in ans_rows {
        let qid: Uuid = r.try_get("", "question_id")?;
        let score: Option<f64> = r.try_get("", "awarded_score")?;
        awarded_map.insert(qid, score);
    }

    let mut total_points = 0.0f64;
    let mut earned = 0.0f64;
    let mut pending_essays = 0i64;
    for (qid, points, q) in &questions {
        total_points += *points;
        let score_opt = awarded_map.get(qid).copied().flatten();
        if q.question_type == "essay" && score_opt.is_none() {
            pending_essays += 1;
        } else {
            earned += score_opt.unwrap_or(0.0);
        }
    }
    let total_score = if total_points > 0.0 {
        round2((earned / total_points) * 100.0)
    } else {
        0.0
    };
    let next_status = if pending_essays == 0 { "graded" } else { "submitted" };

    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "UPDATE exam_sessions SET total_score = $1, status = $2, updated_at = NOW() WHERE id = $3",
        [total_score.into(), next_status.into(), session.id.into()],
    ))
    .await?;
    txn.commit().await?;

    if pending_essays == 0 && session.status != "disqualified" && total_score >= session.passing_score {
        let _ = certificate_service::issue_for_exam(db, session.user_id, session.exam_id, total_score).await;
        session.status = next_status.to_string();
    }

    get_session_result(db, viewer, session_id).await
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CheatEventRequest {
    pub event_type: String,
    pub metadata: Option<JsonValue>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CheatEventResultDto {
    pub log_id: Uuid,
    pub event_type: String,
    pub warnings_count: i32,
    pub max_cheat_warnings: i32,
    pub action: String,
    pub session_status: String,
    pub message: String,
}

pub async fn record_cheat_event(
    db: &DatabaseConnection,
    actor_user_id: Option<Uuid>,
    session_id: Uuid,
    req: CheatEventRequest,
) -> AppResult<CheatEventResultDto> {
    let session = load_session_row(db, session_id).await?;
    if let Some(uid) = actor_user_id {
        if session.user_id != uid {
            return Err(AppError::Forbidden(
                "Anda hanya dapat mengirim event anti-cheat untuk sesi milik Anda".to_string(),
            ));
        }
    }
    let event_type = req.event_type.trim().to_lowercase();
    if !CHEAT_EVENTS.contains(&event_type.as_str()) {
        return Err(AppError::Validation(format!(
            "event_type harus salah satu dari: {}",
            CHEAT_EVENTS.join(", ")
        )));
    }
    let metadata = req.metadata.unwrap_or_else(|| json!({}));
    let log_id = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO exam_cheat_logs (id, session_id, event_type, metadata) VALUES ($1, $2, $3, $4::jsonb)",
        [
            log_id.into(),
            session.id.into(),
            event_type.clone().into(),
            json_text(&metadata).into(),
        ],
    ))
    .await?;

    let is_violation = matches!(
        event_type.as_str(),
        "tab_switch" | "window_blur" | "fullscreen_exit" | "copy_paste_attempt"
    );
    let effective_max = if session.strict_anticheat || session.max_cheat_warnings > 0 {
        session.max_cheat_warnings
    } else {
        3
    };

    let mut warnings_count = session.cheat_warnings_count;
    if is_violation && session.status == "in_progress" {
        warnings_count += 1;
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE exam_sessions SET cheat_warnings_count = $1, updated_at = NOW() WHERE id = $2",
            [warnings_count.into(), session.id.into()],
        ))
        .await?;
    }

    let should_disqualify =
        session.status == "in_progress" && is_violation && warnings_count > effective_max;

    if should_disqualify {
        finalize_session(db, session.id, Some("disqualified")).await?;
        return Ok(CheatEventResultDto {
            log_id,
            event_type,
            warnings_count,
            max_cheat_warnings: effective_max,
            action: "disqualified".to_string(),
            session_status: "disqualified".to_string(),
            message: "Batas peringatan anti-cheat terlampaui. Sesi ujian didiskualifikasi secara otomatis."
                .to_string(),
        });
    }

    let action = if session.status == "in_progress" && is_violation {
        "warned".to_string()
    } else {
        "logged".to_string()
    };

    let event_label = match event_type.as_str() {
        "tab_switch" => "berpindah tab/meminimalkan layar",
        "window_blur" => "meninggalkan fokus jendela ujian",
        "fullscreen_exit" => "keluar dari mode layar penuh",
        "copy_paste_attempt" => "percobaan salin/tempel/klik kanan/pintasan terlarang",
        other => other,
    };

    let remaining_warn = (effective_max - warnings_count).max(0);
    let message = if action == "warned" {
        format!(
            "Pelanggaran integritas terdeteksi ({event_label}). Peringatan {warnings_count}/{effective_max} (sisa toleransi {remaining_warn})."
        )
    } else if is_violation {
        format!("Aktivitas {event_label} tercatat pada audit log.")
    } else {
        format!("Event {event_type} tercatat pada audit log.")
    };

    Ok(CheatEventResultDto {
        log_id,
        event_type,
        warnings_count,
        max_cheat_warnings: effective_max,
        action,
        session_status: session.status.clone(),
        message,
    })
}

pub async fn list_exam_sessions(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    query: &TableQuery,
    all: bool,
) -> AppResult<(Vec<ExamSessionListItemDto>, PaginationMeta)> {
    let is_global_viewer = is_global_exam_manager(viewer);
    let is_scoped_grader = viewer.has_any_role(&["mentor", "school_admin"]);
    let can_view_all = all && (is_global_viewer || is_scoped_grader);
    let mut where_clauses: Vec<String> = Vec::new();
    let mut params: Vec<Value> = Vec::new();

    if !can_view_all {
        params.push(viewer.user_id.into());
        where_clauses.push(format!("s.user_id = ${}", params.len()));
    } else if !is_global_viewer && is_scoped_grader {
        // Mentor / school_admin hanya melihat sesi ujian sekolahnya (atau ujian global)
        params.push(viewer.user_id.into());
        let uid_idx = params.len();
        where_clauses.push(format!(
            "(e.school_id IS NULL OR EXISTS (SELECT 1 FROM school_members sm WHERE sm.school_id = e.school_id AND sm.user_id = ${uid_idx} AND sm.status = 'active'))"
        ));
    }
    if let Some(search) = query.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        params.push(format!("%{search}%").into());
        let idx = params.len();
        where_clauses.push(format!("(e.title ILIKE ${idx} OR u.full_name ILIKE ${idx})"));
    }
    if let Some(status) = query.status.as_deref().map(str::trim).filter(|s| !s.is_empty() && *s != "all") {
        params.push(status.to_string().into());
        where_clauses.push(format!("s.status = ${}", params.len()));
    }
    let where_sql = if where_clauses.is_empty() {
        "1=1".to_string()
    } else {
        where_clauses.join(" AND ")
    };

    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!(
                "SELECT COUNT(*)::bigint AS total FROM exam_sessions s INNER JOIN exams e ON e.id = s.exam_id INNER JOIN users u ON u.id = s.user_id WHERE {where_sql}"
            ),
            params.clone(),
        ))
        .await?;
    let total: i64 = count_row.map(|r| r.try_get("", "total").unwrap_or(0)).unwrap_or(0);

    params.push((query.normalized_per_page() as i64).into());
    let limit_idx = params.len();
    params.push((query.offset() as i64).into());
    let offset_idx = params.len();

    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!(
                r#"
                SELECT s.id, s.exam_id, e.title AS exam_title, e.exam_type, s.user_id,
                       u.full_name AS user_name, s.started_at, s.submitted_at,
                       s.total_score::float8 AS total_score,
                       e.passing_score::float8 AS passing_score,
                       s.status, s.cheat_warnings_count
                FROM exam_sessions s
                INNER JOIN exams e ON e.id = s.exam_id
                INNER JOIN users u ON u.id = s.user_id
                WHERE {where_sql}
                ORDER BY s.started_at DESC
                LIMIT ${limit_idx} OFFSET ${offset_idx}
                "#
            ),
            params,
        ))
        .await?;

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let status: String = row.try_get("", "status")?;
        let total_score: Option<f64> = row.try_get("", "total_score")?;
        let passing_score: f64 = row.try_get("", "passing_score")?;
        let passed = match status.as_str() {
            "graded" | "auto_submitted" => Some(total_score.unwrap_or(0.0) >= passing_score),
            "submitted" => None,
            _ => Some(false),
        };
        items.push(ExamSessionListItemDto {
            id: row.try_get("", "id")?,
            exam_id: row.try_get("", "exam_id")?,
            exam_title: row.try_get("", "exam_title")?,
            exam_type: row.try_get("", "exam_type")?,
            user_id: row.try_get("", "user_id")?,
            user_name: row.try_get("", "user_name")?,
            started_at: row.try_get("", "started_at")?,
            submitted_at: row.try_get("", "submitted_at")?,
            total_score,
            passing_score,
            passed,
            status,
            cheat_warnings_count: row.try_get("", "cheat_warnings_count")?,
        });
    }
    let meta = PaginationMeta::new(query.normalized_page(), query.normalized_per_page(), total as u64);
    Ok((items, meta))
}

// =========================================================
// ANALYTICS & KOMPETENSI
// =========================================================

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ScoreBucketDto {
    pub label: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct QuestionStatDto {
    pub question_id: Uuid,
    pub question_text: String,
    pub question_type: String,
    pub competency_tag: String,
    pub attempts: i64,
    pub correct_count: i64,
    pub correct_rate: f64,
    pub average_score_percentage: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CheatEventTypeCountDto {
    pub event_type: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ExamAnalyticsDto {
    pub exam_id: Uuid,
    pub title: String,
    pub total_sessions: i64,
    pub in_progress_sessions: i64,
    pub completed_sessions: i64,
    pub graded_sessions: i64,
    pub pending_grading_sessions: i64,
    pub auto_submitted_sessions: i64,
    pub disqualified_sessions: i64,
    pub average_score: Option<f64>,
    pub highest_score: Option<f64>,
    pub lowest_score: Option<f64>,
    pub pass_rate: f64,
    pub passed_count: i64,
    pub failed_count: i64,
    pub score_distribution: Vec<ScoreBucketDto>,
    pub competency_mastery: Vec<CompetencyMasteryDto>,
    pub question_stats: Vec<QuestionStatDto>,
    pub cheat_summary: Vec<CheatEventTypeCountDto>,
    pub total_cheat_events: i64,
    pub sessions_with_warnings: i64,
}

pub async fn get_exam_analytics(
    db: &DatabaseConnection,
    viewer: &AuthUser,
    exam_id: Uuid,
) -> AppResult<ExamAnalyticsDto> {
    let exam = load_exam_row(db, exam_id).await?;
    ensure_analytics_access(db, viewer, exam.school_id).await?;

    let session_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT id, status, total_score::float8 AS total_score, cheat_warnings_count,
                   submitted_at, started_at
            FROM exam_sessions WHERE exam_id = $1
            "#,
            [exam_id.into()],
        ))
        .await?;

    struct AnaSession {
        id: Uuid,
        status: String,
        score: Option<f64>,
        warnings: i32,
    }
    let mut sessions = Vec::with_capacity(session_rows.len());
    for r in session_rows {
        sessions.push(AnaSession {
            id: r.try_get("", "id")?,
            status: r.try_get("", "status")?,
            score: r.try_get("", "total_score")?,
            warnings: r.try_get("", "cheat_warnings_count")?,
        });
    }

    let total_sessions = sessions.len() as i64;
    let in_progress_sessions = sessions.iter().filter(|s| s.status == "in_progress").count() as i64;
    let completed_sessions = sessions.iter().filter(|s| s.status != "in_progress").count() as i64;
    let graded_sessions = sessions.iter().filter(|s| s.status == "graded").count() as i64;
    let pending_grading_sessions = sessions.iter().filter(|s| s.status == "submitted").count() as i64;
    let auto_submitted_sessions = sessions.iter().filter(|s| s.status == "auto_submitted").count() as i64;
    let disqualified_sessions = sessions.iter().filter(|s| s.status == "disqualified").count() as i64;

    let evaluated: Vec<&AnaSession> = sessions
        .iter()
        .filter(|s| matches!(s.status.as_str(), "graded" | "auto_submitted") && s.score.is_some())
        .collect();
    let scores: Vec<f64> = evaluated.iter().filter_map(|s| s.score).collect();
    let average_score = if scores.is_empty() {
        None
    } else {
        Some(round2(scores.iter().sum::<f64>() / scores.len() as f64))
    };
    let highest_score = scores.iter().cloned().fold(None, |acc: Option<f64>, v| {
        Some(acc.map(|a| a.max(v)).unwrap_or(v))
    });
    let lowest_score = scores.iter().cloned().fold(None, |acc: Option<f64>, v| {
        Some(acc.map(|a| a.min(v)).unwrap_or(v))
    });
    let passed_count = scores.iter().filter(|s| **s >= exam.passing_score).count() as i64;
    let failed_count = scores.len() as i64 - passed_count;
    let pass_rate = if scores.is_empty() {
        0.0
    } else {
        round2((passed_count as f64 / scores.len() as f64) * 100.0)
    };

    let buckets: [( &str, f64, f64 ); 6] = [
        ("0-49", 0.0, 50.0),
        ("50-59", 50.0, 60.0),
        ("60-69", 60.0, 70.0),
        ("70-79", 70.0, 80.0),
        ("80-89", 80.0, 90.0),
        ("90-100", 90.0, 100.01),
    ];
    let mut score_distribution = Vec::with_capacity(buckets.len());
    for (label, min, max) in buckets {
        let count = scores.iter().filter(|s| **s >= min && **s < max).count() as i64;
        score_distribution.push(ScoreBucketDto {
            label: label.to_string(),
            count,
        });
    }

    // Load questions & answers for competency / question stats
    let questions = load_exam_questions_full(db, exam_id).await?;
    let evaluated_ids: Vec<String> = evaluated.iter().map(|s| s.id.to_string()).collect();
    let mut answers_by_pair: HashMap<(String, Uuid), (Option<f64>, Option<bool>)> = HashMap::new();
    if !evaluated_ids.is_empty() {
        let ans_rows = db
            .query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT aa.session_id, aa.question_id,
                       aa.awarded_score::float8 AS awarded_score, aa.is_correct
                FROM exam_answers aa
                INNER JOIN exam_sessions es ON es.id = aa.session_id
                WHERE es.exam_id = $1 AND es.status IN ('graded', 'auto_submitted')
                "#,
                [exam_id.into()],
            ))
            .await?;
        for r in ans_rows {
            let sid: Uuid = r.try_get("", "session_id")?;
            let qid: Uuid = r.try_get("", "question_id")?;
            answers_by_pair.insert(
                (sid.to_string(), qid),
                (
                    r.try_get("", "awarded_score")?,
                    r.try_get("", "is_correct")?,
                ),
            );
        }
    }

    struct CompAcc {
        questions_count: i64,
        correct_count: i64,
        points_earned: f64,
        points_total: f64,
    }
    let mut comp_acc: HashMap<String, CompAcc> = HashMap::new();
    let mut question_stats = Vec::with_capacity(questions.len());

    for (qid, points, q) in &questions {
        let mut attempts = 0i64;
        let mut correct = 0i64;
        let mut awarded_sum = 0.0f64;
        for s in &evaluated {
            attempts += 1;
            let (awarded, is_correct) = answers_by_pair
                .get(&(s.id.to_string(), *qid))
                .cloned()
                .unwrap_or((Some(0.0), Some(false)));
            let awarded_val = awarded.unwrap_or(0.0);
            awarded_sum += awarded_val;
            if is_correct == Some(true) {
                correct += 1;
            }
            let entry = comp_acc
                .entry(q.competency_tag.clone())
                .or_insert(CompAcc {
                    questions_count: 0,
                    correct_count: 0,
                    points_earned: 0.0,
                    points_total: 0.0,
                });
            entry.questions_count += 1;
            if is_correct == Some(true) {
                entry.correct_count += 1;
            }
            entry.points_earned += awarded_val;
            entry.points_total += *points;
        }
        let correct_rate = if attempts > 0 {
            round2((correct as f64 / attempts as f64) * 100.0)
        } else {
            0.0
        };
        let avg_pct = if attempts > 0 && *points > 0.0 {
            round2((awarded_sum / (attempts as f64 * *points)) * 100.0)
        } else {
            0.0
        };
        question_stats.push(QuestionStatDto {
            question_id: *qid,
            question_text: q.question_text.clone(),
            question_type: q.question_type.clone(),
            competency_tag: q.competency_tag.clone(),
            attempts,
            correct_count: correct,
            correct_rate,
            average_score_percentage: avg_pct,
        });
    }

    let mut competency_mastery: Vec<CompetencyMasteryDto> = comp_acc
        .into_iter()
        .map(|(tag, acc)| {
            let pct = if acc.points_total > 0.0 {
                round2((acc.points_earned / acc.points_total) * 100.0)
            } else {
                0.0
            };
            CompetencyMasteryDto {
                competency_tag: tag,
                questions_count: acc.questions_count,
                correct_count: acc.correct_count,
                points_earned: round2(acc.points_earned),
                points_total: round2(acc.points_total),
                score_percentage: pct,
                mastery_level: mastery_level(pct),
            }
        })
        .collect();
    competency_mastery.sort_by(|a, b| a.competency_tag.cmp(&b.competency_tag));

    let cheat_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT cl.event_type, COUNT(*)::bigint AS count
            FROM exam_cheat_logs cl
            INNER JOIN exam_sessions s ON s.id = cl.session_id
            WHERE s.exam_id = $1
            GROUP BY cl.event_type
            ORDER BY count DESC
            "#,
            [exam_id.into()],
        ))
        .await?;
    let mut cheat_summary = Vec::with_capacity(cheat_rows.len());
    let mut total_cheat_events = 0i64;
    for r in cheat_rows {
        let count: i64 = r.try_get("", "count")?;
        total_cheat_events += count;
        cheat_summary.push(CheatEventTypeCountDto {
            event_type: r.try_get("", "event_type")?,
            count,
        });
    }
    let sessions_with_warnings = sessions.iter().filter(|s| s.warnings > 0).count() as i64;

    Ok(ExamAnalyticsDto {
        exam_id: exam.id,
        title: exam.title,
        total_sessions,
        in_progress_sessions,
        completed_sessions,
        graded_sessions,
        pending_grading_sessions,
        auto_submitted_sessions,
        disqualified_sessions,
        average_score,
        highest_score,
        lowest_score,
        pass_rate,
        passed_count,
        failed_count,
        score_distribution,
        competency_mastery,
        question_stats,
        cheat_summary,
        total_cheat_events,
        sessions_with_warnings,
    })
}

// =========================================================
// WEBSOCKET SUPPORT
// =========================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WsSessionSnapshot {
    pub session_id: Uuid,
    pub user_id: Uuid,
    pub status: String,
    pub remaining_seconds: i64,
    pub server_deadline_at: DateTime<Utc>,
    pub cheat_warnings_count: i32,
    pub max_cheat_warnings: i32,
    pub strict_anticheat: bool,
}

pub async fn ws_session_snapshot(
    db: &DatabaseConnection,
    session_id: Uuid,
) -> AppResult<WsSessionSnapshot> {
    let session = load_session_row(db, session_id).await?;
    Ok(WsSessionSnapshot {
        session_id: session.id,
        user_id: session.user_id,
        status: session.status.clone(),
        remaining_seconds: remaining_seconds_of(&session),
        server_deadline_at: session.server_deadline_at,
        cheat_warnings_count: session.cheat_warnings_count,
        max_cheat_warnings: session.max_cheat_warnings,
        strict_anticheat: session.strict_anticheat,
    })
}

/// Auto-submits a session once the deadline + grace window has elapsed.
/// Returns `true` when the session was finalized by this call.
pub async fn auto_submit_if_expired(
    db: &DatabaseConnection,
    session_id: Uuid,
) -> AppResult<bool> {
    let session = load_session_row(db, session_id).await?;
    if session.status == "in_progress" && is_past_grace(&session) {
        finalize_session(db, session.id, Some("auto_submitted")).await?;
        return Ok(true);
    }
    Ok(false)
}
