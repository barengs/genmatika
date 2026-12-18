use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, Value};
use serde::{Deserialize, Serialize};
use serde_json::{Value as JsonValue, json};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    dto::{PaginationMeta, TableQuery},
    error::{AppError, AppResult},
    middlewares::{AuthUser, require_any_role, require_permission},
    services::inspire_service,
};

pub const ASSESSMENT_STATUSES: &[&str] = &["draft", "active", "archived"];
pub const REFERENCE_TYPES: &[&str] = &[
    "major",
    "occupation",
    "career_field",
    "education_pathway",
];
pub const CAREER_DISCLAIMER: &str = "Hasil asesmen karier GENMATIKA bersifat indikatif untuk eksplorasi minat dan potensi, bukan keputusan mutlak atas masa depan pendidikan atau karier. Diskusikan bersama guru BK, orang tua, dan Career Advisor.";

fn json_text(v: &JsonValue) -> String {
    serde_json::to_string(v).unwrap_or_else(|_| "{}".to_string())
}

fn parse_json_vec<T: for<'de> Deserialize<'de>>(value: JsonValue) -> Vec<T> {
    serde_json::from_value(value).unwrap_or_default()
}

fn parse_string_vec(value: JsonValue) -> Vec<String> {
    parse_json_vec::<String>(value)
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AssessmentDimensionDto {
    pub id: Uuid,
    pub code: String,
    pub name: String,
    pub description: String,
    pub order_index: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AssessmentItemPublicDto {
    pub id: Uuid,
    pub dimension_id: Uuid,
    pub dimension_code: String,
    pub dimension_name: String,
    pub question_text: String,
    pub response_type: String,
    pub order_index: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AssessmentTypeDto {
    pub id: Uuid,
    pub code: String,
    pub name: String,
    pub description: String,
    pub instrument_version: String,
    pub status: String,
    pub dimensions: Vec<AssessmentDimensionDto>,
    pub items_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AssessmentStartDto {
    pub session_id: Uuid,
    pub assessment_type: AssessmentTypeDto,
    pub items: Vec<AssessmentItemPublicDto>,
    pub started_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct AssessmentResponseInput {
    pub item_id: Uuid,
    pub value: JsonValue,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct SubmitAssessmentRequest {
    pub responses: Vec<AssessmentResponseInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct DimensionScoreDto {
    pub dimension_code: String,
    pub dimension_name: String,
    pub description: String,
    pub score: f64,
    pub max_score: f64,
    pub percentage: f64,
    pub level: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CareerRecommendationDto {
    pub id: Uuid,
    pub reference_id: Uuid,
    pub ref_type: String,
    pub title: String,
    pub description: String,
    pub required_skills: Vec<String>,
    pub dimension_codes: Vec<String>,
    pub relevance_score: f64,
    pub explanation: String,
    pub recommended_course_id: Option<Uuid>,
    pub recommended_course_title: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CareerResultDto {
    pub id: Uuid,
    pub session_id: Uuid,
    pub user_id: Uuid,
    pub student_name: String,
    pub assessment_type_code: String,
    pub assessment_type_name: String,
    pub instrument_version: String,
    pub summary_text: String,
    pub dimension_scores: Vec<DimensionScoreDto>,
    pub career_roadmap: JsonValue,
    pub recommendations: Vec<CareerRecommendationDto>,
    pub reviewed_by: Option<Uuid>,
    pub reviewer_name: Option<String>,
    pub advisor_notes: Option<String>,
    pub review_status: String,
    pub generated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct ReviewCareerResultRequest {
    pub advisor_notes: String,
    #[serde(default)]
    pub review_status: Option<String>,
}

#[derive(Debug, Clone, Deserialize, ToSchema)]
pub struct CreateCareerReferenceRequest {
    pub ref_type: String,
    pub title: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub required_skills: Vec<String>,
    #[serde(default)]
    pub dimension_codes: Vec<String>,
    #[serde(default)]
    pub source_citation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CareerReferenceDto {
    pub id: Uuid,
    pub ref_type: String,
    pub title: String,
    pub description: String,
    pub required_skills: Vec<String>,
    pub dimension_codes: Vec<String>,
    pub source_citation: String,
    pub updated_at: DateTime<Utc>,
}

pub async fn list_assessment_types(
    db: &DatabaseConnection,
    _auth: &AuthUser,
) -> AppResult<Vec<AssessmentTypeDto>> {
    let rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT id, code, name, description, instrument_version, status
            FROM assessment_types
            WHERE status = 'active'
            ORDER BY code ASC
            "#,
        ))
        .await?;

    let mut result = Vec::with_capacity(rows.len());
    for row in rows {
        let id: Uuid = row.try_get("", "id")?;
        let dim_rows = db
            .query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id, code, name, description, order_index FROM assessment_dimensions WHERE assessment_type_id = $1 ORDER BY order_index ASC, code ASC",
                [id.into()],
            ))
            .await?;
        let mut dimensions = Vec::with_capacity(dim_rows.len());
        for dim in dim_rows {
            dimensions.push(AssessmentDimensionDto {
                id: dim.try_get("", "id")?,
                code: dim.try_get("", "code")?,
                name: dim.try_get("", "name")?,
                description: dim.try_get("", "description")?,
                order_index: dim.try_get("", "order_index")?,
            });
        }
        let count_row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT COUNT(*)::bigint AS cnt
                FROM assessment_items ai
                INNER JOIN assessment_dimensions d ON d.id = ai.dimension_id
                WHERE d.assessment_type_id = $1
                "#,
                [id.into()],
            ))
            .await?;
        let items_count: i64 = count_row
            .and_then(|r| r.try_get::<i64>("", "cnt").ok())
            .unwrap_or(0);
        result.push(AssessmentTypeDto {
            id,
            code: row.try_get("", "code")?,
            name: row.try_get("", "name")?,
            description: row.try_get("", "description")?,
            instrument_version: row.try_get("", "instrument_version")?,
            status: row.try_get("", "status")?,
            dimensions,
            items_count,
        });
    }
    Ok(result)
}

async fn load_assessment_type(
    db: &DatabaseConnection,
    type_id: Uuid,
) -> AppResult<AssessmentTypeDto> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, code, name, description, instrument_version, status FROM assessment_types WHERE id = $1",
            [type_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Instrumen asesmen tidak ditemukan".to_string()))?;
    let dim_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, code, name, description, order_index FROM assessment_dimensions WHERE assessment_type_id = $1 ORDER BY order_index ASC, code ASC",
            [type_id.into()],
        ))
        .await?;
    let mut dimensions = Vec::with_capacity(dim_rows.len());
    for dim in dim_rows {
        dimensions.push(AssessmentDimensionDto {
            id: dim.try_get("", "id")?,
            code: dim.try_get("", "code")?,
            name: dim.try_get("", "name")?,
            description: dim.try_get("", "description")?,
            order_index: dim.try_get("", "order_index")?,
        });
    }
    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM assessment_items ai INNER JOIN assessment_dimensions d ON d.id = ai.dimension_id WHERE d.assessment_type_id = $1",
            [type_id.into()],
        ))
        .await?;
    let items_count = count_row
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0);
    Ok(AssessmentTypeDto {
        id: row.try_get("", "id")?,
        code: row.try_get("", "code")?,
        name: row.try_get("", "name")?,
        description: row.try_get("", "description")?,
        instrument_version: row.try_get("", "instrument_version")?,
        status: row.try_get("", "status")?,
        dimensions,
        items_count,
    })
}

/// Starts a private assessment session for the currently authenticated student/alumni.
pub async fn start_assessment(
    db: &DatabaseConnection,
    auth: &AuthUser,
    type_code: &str,
) -> AppResult<AssessmentStartDto> {
    require_any_role(auth, &["student", "alumni", "super_admin"])?;

    let type_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, instrument_version, status FROM assessment_types WHERE code = $1",
            [type_code.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Instrumen asesmen tidak ditemukan".to_string()))?;
    let status: String = type_row.try_get("", "status")?;
    if status != "active" {
        return Err(AppError::BadRequest(
            "Instrumen asesmen sedang tidak aktif".to_string(),
        ));
    }
    let type_id: Uuid = type_row.try_get("", "id")?;
    let instrument_version: String = type_row.try_get("", "instrument_version")?;

    let item_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT ai.id, ai.dimension_id, d.code AS dimension_code, d.name AS dimension_name,
                   ai.question_text, ai.response_type, ai.order_index
            FROM assessment_items ai
            INNER JOIN assessment_dimensions d ON d.id = ai.dimension_id
            WHERE d.assessment_type_id = $1
            ORDER BY d.order_index ASC, ai.order_index ASC
            "#,
            [type_id.into()],
        ))
        .await?;
    if item_rows.is_empty() {
        return Err(AppError::Validation(
            "Instrumen asesmen belum memiliki butir pertanyaan".to_string(),
        ));
    }
    let items: Vec<AssessmentItemPublicDto> = item_rows
        .into_iter()
        .map(|r| -> AppResult<AssessmentItemPublicDto> {
            Ok(AssessmentItemPublicDto {
                id: r.try_get("", "id")?,
                dimension_id: r.try_get("", "dimension_id")?,
                dimension_code: r.try_get("", "dimension_code")?,
                dimension_name: r.try_get("", "dimension_name")?,
                question_text: r.try_get("", "question_text")?,
                response_type: r.try_get("", "response_type")?,
                order_index: r.try_get("", "order_index")?,
            })
        })
        .collect::<AppResult<Vec<_>>>()?;

    let session_id = Uuid::now_v7();
    let started_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO assessment_sessions (id, user_id, assessment_type_id, instrument_version, status)
            VALUES ($1, $2, $3, $4, 'in_progress')
            RETURNING started_at
            "#,
            [
                session_id.into(),
                auth.user_id.into(),
                type_id.into(),
                instrument_version.clone().into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal memulai sesi asesmen".to_string()))?;
    let started_at: DateTime<Utc> = started_row.try_get("", "started_at")?;
    let assessment_type = load_assessment_type(db, type_id).await?;

    Ok(AssessmentStartDto {
        session_id,
        assessment_type,
        items,
        started_at,
    })
}

fn extract_numeric(value: &JsonValue) -> Option<f64> {
    match value {
        JsonValue::Number(n) => n.as_f64(),
        JsonValue::String(s) => s.trim().parse::<f64>().ok(),
        JsonValue::Object(map) => map
            .get("value")
            .or_else(|| map.get("score"))
            .and_then(extract_numeric),
        _ => None,
    }
}

fn dimension_level(percentage: f64) -> &'static str {
    if percentage >= 80.0 {
        "Sangat Kuat"
    } else if percentage >= 65.0 {
        "Kuat"
    } else if percentage >= 50.0 {
        "Cukup"
    } else {
        "Berkembang"
    }
}

struct RefCandidate {
    id: Uuid,
    ref_type: String,
    title: String,
    description: String,
    required_skills: Vec<String>,
    dimension_codes: Vec<String>,
    relevance_score: f64,
    explanation: String,
}

async fn find_course_for_reference(
    db: &DatabaseConnection,
    skills: &[String],
    fallback_keyword: &str,
) -> AppResult<Option<(Uuid, String)>> {
    let mut keywords: Vec<String> = skills
        .iter()
        .filter(|s| !s.trim().is_empty())
        .take(4)
        .cloned()
        .collect();
    if !fallback_keyword.is_empty() {
        keywords.push(fallback_keyword.to_string());
    }
    for kw in keywords {
        let pattern = format!("%{}%", kw.trim());
        let row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT id, title FROM courses
                WHERE status = 'published' AND (title ILIKE $1 OR description ILIKE $1)
                ORDER BY title ASC
                LIMIT 1
                "#,
                [pattern.into()],
            ))
            .await?;
        if let Some(r) = row {
            return Ok(Some((r.try_get("", "id")?, r.try_get("", "title")?)));
        }
    }
    let row = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id, title FROM courses WHERE status = 'published' ORDER BY title ASC LIMIT 1"
                .to_string(),
        ))
        .await?;
    match row {
        Some(r) => Ok(Some((r.try_get("", "id")?, r.try_get("", "title")?))),
        None => Ok(None),
    }
}

fn fallback_keyword_for_dimension(code: &str) -> &'static str {
    match code {
        "R" | "kinesthetic" | "vocational" => "Python",
        "I" | "C" | "digital_literacy" => "Data",
        "A" | "digital_creativity" | "visual" => "Desain",
        "S" | "auditory" | "communication" => "Prompt",
        "E" | "entrepreneurship" => "Prompt",
        "ai_literacy" | "digital_ethics" | "higher_education" | "public_service" => "AI",
        _ => "AI",
    }
}

pub async fn submit_assessment(
    db: &DatabaseConnection,
    auth: &AuthUser,
    session_id: Uuid,
    req: SubmitAssessmentRequest,
) -> AppResult<CareerResultDto> {
    require_any_role(auth, &["student", "alumni", "super_admin"])?;

    let session_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, user_id, assessment_type_id, instrument_version, started_at, status FROM assessment_sessions WHERE id = $1",
            [session_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Sesi asesmen tidak ditemukan".to_string()))?;
    let owner_id: Uuid = session_row.try_get("", "user_id")?;
    if owner_id != auth.user_id {
        return Err(AppError::Forbidden(
            "Anda tidak dapat mengirim jawaban untuk sesi asesmen pengguna lain".to_string(),
        ));
    }
    let session_status: String = session_row.try_get("", "status")?;
    if session_status != "in_progress" {
        return Err(AppError::BadRequest(
            "Sesi asesmen ini sudah selesai atau tidak aktif".to_string(),
        ));
    }
    let type_id: Uuid = session_row.try_get("", "assessment_type_id")?;
    let instrument_version: String = session_row.try_get("", "instrument_version")?;

    let item_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT ai.id, ai.dimension_id, ai.question_text, ai.response_type, ai.scoring_config,
                   d.code AS dimension_code, d.name AS dimension_name, d.description AS dimension_description,
                   d.order_index
            FROM assessment_items ai
            INNER JOIN assessment_dimensions d ON d.id = ai.dimension_id
            WHERE d.assessment_type_id = $1
            ORDER BY d.order_index ASC, ai.order_index ASC
            "#,
            [type_id.into()],
        ))
        .await?;

    struct ItemDef {
        id: Uuid,
        dimension_code: String,
        dimension_name: String,
        dimension_description: String,
        scoring_config: JsonValue,
    }
    let mut item_defs: Vec<ItemDef> = Vec::with_capacity(item_rows.len());
    for r in item_rows {
        item_defs.push(ItemDef {
            id: r.try_get("", "id")?,
            dimension_code: r.try_get("", "dimension_code")?,
            dimension_name: r.try_get("", "dimension_name")?,
            dimension_description: r.try_get("", "dimension_description")?,
            scoring_config: r.try_get("", "scoring_config")?,
        });
    }
    if item_defs.is_empty() {
        return Err(AppError::Validation(
            "Instrumen asesmen belum memiliki butir pertanyaan".to_string(),
        ));
    }
    let expected_ids: HashSet<Uuid> = item_defs.iter().map(|i| i.id).collect();
    let mut response_map: HashMap<Uuid, JsonValue> = HashMap::new();
    for r in &req.responses {
        if !expected_ids.contains(&r.item_id) {
            return Err(AppError::Validation(
                "Terdapat butir jawaban yang tidak sesuai dengan instrumen asesmen".to_string(),
            ));
        }
        if response_map.insert(r.item_id, r.value.clone()).is_some() {
            return Err(AppError::Validation(
                "Terdapat jawaban ganda untuk butir yang sama".to_string(),
            ));
        }
    }
    if response_map.len() != expected_ids.len() {
        return Err(AppError::Validation(
            "Semua butir asesmen wajib dijawab sebelum dikirim".to_string(),
        ));
    }

    struct PreparedResponse {
        item_id: Uuid,
        response_value: JsonValue,
        computed_score: f64,
    }
    let mut prepared: Vec<PreparedResponse> = Vec::with_capacity(item_defs.len());
    let mut dimension_sums: HashMap<String, (f64, f64, String, String)> = HashMap::new();

    for item in &item_defs {
        let raw_val = response_map
            .get(&item.id)
            .ok_or_else(|| AppError::Validation("Jawaban butir tidak ditemukan".to_string()))?;
        let raw_num = extract_numeric(raw_val).ok_or_else(|| {
            AppError::Validation("Format jawaban harus berupa skala angka 1-5".to_string())
        })?;
        let scale_min = item
            .scoring_config
            .get("scale_min")
            .and_then(|v| v.as_f64())
            .unwrap_or(1.0);
        let scale_max = item
            .scoring_config
            .get("scale_max")
            .and_then(|v| v.as_f64())
            .unwrap_or(5.0);
        if raw_num < scale_min || raw_num > scale_max {
            return Err(AppError::Validation(format!(
                "Nilai jawaban harus berada pada rentang {} sampai {}",
                scale_min, scale_max
            )));
        }
        let reverse = item
            .scoring_config
            .get("reverse")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let effective = if reverse {
            scale_min + scale_max - raw_num
        } else {
            raw_num
        };
        let span = (scale_max - scale_min).max(1.0);
        let normalized = ((effective - scale_min) / span * 100.0).clamp(0.0, 100.0);
        prepared.push(PreparedResponse {
            item_id: item.id,
            response_value: raw_val.clone(),
            computed_score: (normalized * 100.0).round() / 100.0,
        });

        let entry = dimension_sums
            .entry(item.dimension_code.clone())
            .or_insert_with(|| {
                (
                    0.0,
                    0.0,
                    item.dimension_name.clone(),
                    item.dimension_description.clone(),
                )
            });
        entry.0 += normalized;
        entry.1 += 1.0;
    }

    let mut dimension_scores: Vec<DimensionScoreDto> = dimension_sums
        .into_iter()
        .map(|(code, (sum, count, name, description))| {
            let percentage = if count > 0.0 {
                ((sum / count) * 100.0).round() / 100.0
            } else {
                0.0
            };
            DimensionScoreDto {
                dimension_code: code,
                dimension_name: name,
                description,
                score: percentage,
                max_score: 100.0,
                percentage,
                level: dimension_level(percentage).to_string(),
            }
        })
        .collect();
    dimension_scores.sort_by(|a, b| {
        b.percentage
            .partial_cmp(&a.percentage)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.dimension_code.cmp(&b.dimension_code))
    });

    let top: Vec<&DimensionScoreDto> = dimension_scores.iter().take(3).collect();
    let top_names = top
        .iter()
        .map(|d| format!("{} ({:.0}%)", d.dimension_name, d.percentage))
        .collect::<Vec<_>>()
        .join(", ");
    let assessment_type = load_assessment_type(db, type_id).await?;
    let summary_text = format!(
        "Berdasarkan {} versi {}, kekuatan utama Anda terlihat pada dimensi: {}. {} Fokuskan eksplorasi pada jurusan, keterampilan, dan pengalaman yang selaras dengan kekuatan tersebut sambil tetap mengembangkan dimensi lainnya.",
        assessment_type.name,
        instrument_version,
        if top_names.is_empty() {
            "belum cukup data".to_string()
        } else {
            top_names
        },
        CAREER_DISCLAIMER
    );

    // Weighted matching against validated reference database
    let top_rank: HashMap<String, f64> = top
        .iter()
        .enumerate()
        .map(|(idx, d)| {
            let weight = match idx {
                0 => 3.0,
                1 => 2.0,
                _ => 1.2,
            };
            (d.dimension_code.clone(), weight)
        })
        .collect();
    let score_by_code: HashMap<String, f64> = dimension_scores
        .iter()
        .map(|d| (d.dimension_code.clone(), d.percentage))
        .collect();

    let ref_rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id, ref_type, title, description, required_skills, dimension_codes FROM career_references ORDER BY ref_type ASC, title ASC".to_string(),
        ))
        .await?;
    let mut candidates: Vec<RefCandidate> = Vec::new();
    for row in ref_rows {
        let ref_codes = parse_string_vec(row.try_get::<JsonValue>("", "dimension_codes")?);
        let mut overlap_weight = 0.0;
        let mut matched_pct = 0.0;
        let mut matched_count = 0.0;
        let mut matched_labels = Vec::new();
        for code in &ref_codes {
            if let Some(w) = top_rank.get(code) {
                overlap_weight += *w;
                if let Some(pct) = score_by_code.get(code) {
                    matched_pct += *pct;
                    matched_count += 1.0;
                }
                if let Some(d) = dimension_scores.iter().find(|d| &d.dimension_code == code) {
                    matched_labels.push(d.dimension_name.clone());
                }
            }
        }
        let relevance = if overlap_weight > 0.0 {
            let avg = if matched_count > 0.0 {
                matched_pct / matched_count
            } else {
                0.0
            };
            ((40.0 + overlap_weight * 10.0 + avg * 0.2).min(100.0) * 100.0).round() / 100.0
        } else {
            0.0
        };
        let explanation = if overlap_weight > 0.0 {
            format!(
                "Selaras dengan dimensi kekuatan Anda: {}.",
                matched_labels.join(", ")
            )
        } else {
            "Rekomendasi eksplorasi tambahan untuk memperluas wawasan karier.".to_string()
        };
        candidates.push(RefCandidate {
            id: row.try_get("", "id")?,
            ref_type: row.try_get("", "ref_type")?,
            title: row.try_get("", "title")?,
            description: row.try_get("", "description")?,
            required_skills: parse_string_vec(row.try_get::<JsonValue>("", "required_skills")?),
            dimension_codes: ref_codes,
            relevance_score: relevance,
            explanation,
        });
    }
    candidates.sort_by(|a, b| {
        b.relevance_score
            .partial_cmp(&a.relevance_score)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.title.cmp(&b.title))
    });
    let has_positive = candidates.iter().any(|c| c.relevance_score > 0.0);
    let mut selected: Vec<RefCandidate> = if has_positive {
        candidates
            .into_iter()
            .filter(|c| c.relevance_score > 0.0)
            .take(8)
            .collect()
    } else {
        candidates.into_iter().take(4).collect()
    };
    selected.sort_by(|a, b| {
        b.relevance_score
            .partial_cmp(&a.relevance_score)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.title.cmp(&b.title))
    });

    // Insert responses first
    for resp in &prepared {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO assessment_responses (id, session_id, item_id, response_value, computed_score)
            VALUES ($1, $2, $3, $4::jsonb, $5)
            ON CONFLICT (session_id, item_id) DO UPDATE
            SET response_value = EXCLUDED.response_value, computed_score = EXCLUDED.computed_score
            "#,
            [
                Uuid::now_v7().into(),
                session_id.into(),
                resp.item_id.into(),
                json_text(&resp.response_value).into(),
                resp.computed_score.into(),
            ],
        ))
        .await?;
    }

    // Recommendations and course matches
    let mut recommendation_rows: Vec<CareerRecommendationDto> = Vec::new();
    let mut course_ids_for_roadmap: Vec<Uuid> = Vec::new();
    let first_top_code = top
        .first()
        .map(|d| d.dimension_code.clone())
        .unwrap_or_else(|| "R".to_string());
    for (idx, cand) in selected.iter().enumerate() {
        let fallback = if idx == 0 {
            fallback_keyword_for_dimension(&first_top_code)
        } else {
            ""
        };
        let course = find_course_for_reference(db, &cand.required_skills, fallback).await?;
        let (course_id, course_title) = match course {
            Some((cid, title)) => (Some(cid), Some(title)),
            None => (None, None),
        };
        if let Some(cid) = course_id {
            if !course_ids_for_roadmap.contains(&cid) {
                course_ids_for_roadmap.push(cid);
            }
        }
        let explanation = if course_title.is_some() && cand.relevance_score > 0.0 {
            format!(
                "{} Kursus GENMATIKA yang relevan: {}.",
                cand.explanation,
                course_title.clone().unwrap_or_default()
            )
        } else if let Some(title) = course_title.clone() {
            format!("{} Kursus GENMATIKA yang relevan: {}.", cand.explanation, title)
        } else {
            cand.explanation.clone()
        };
        let rec_id = Uuid::now_v7();
        recommendation_rows.push(CareerRecommendationDto {
            id: rec_id,
            reference_id: cand.id,
            ref_type: cand.ref_type.clone(),
            title: cand.title.clone(),
            description: cand.description.clone(),
            required_skills: cand.required_skills.clone(),
            dimension_codes: cand.dimension_codes.clone(),
            relevance_score: cand.relevance_score,
            explanation,
            recommended_course_id: course_id,
            recommended_course_title: course_title,
        });
    }

    let top_codes: Vec<String> = top.iter().map(|d| d.dimension_code.clone()).collect();
    let education_pathways: Vec<String> = selected
        .iter()
        .filter(|c| c.ref_type == "education_pathway")
        .map(|c| c.title.clone())
        .collect();
    let roadmap = json!({
        "disclaimer": CAREER_DISCLAIMER,
        "top_dimensions": top_codes,
        "steps": [
            {
                "phase": "1. Eksplorasi Diri (1-3 bulan)",
                "title": "Perkuat fondasi sesuai kekuatan utama",
                "actions": [
                    "Selesaikan kursus rekomendasi GENMATIKA untuk menguji ketertarikan.",
                    "Diskusikan hasil asesmen dengan guru BK atau Career Advisor.",
                    "Catat 3 aktivitas belajar yang paling membuat Anda bersemangat."
                ],
                "course_ids": course_ids_for_roadmap.iter().take(2).cloned().collect::<Vec<_>>()
            },
            {
                "phase": "2. Penguatan Portofolio (3-6 bulan)",
                "title": "Ubah minat menjadi bukti karya",
                "actions": [
                    "Kerjakan minimal 1 proyek nyata berbasis masalah di sekitar Anda.",
                    "Unggah portofolio proyek (tautan demo, repositori, atau karya desain).",
                    "Minta umpan balik dari mentor atau komunitas belajar."
                ],
                "course_ids": course_ids_for_roadmap.iter().skip(1).take(2).cloned().collect::<Vec<_>>()
            },
            {
                "phase": "3. Kesiapan Karier & Pendidikan (6-12 bulan)",
                "title": "Validasi keterampilan dan pilihan jalur",
                "actions": [
                    "Ikuti sertifikasi atau CBT GENMATIKA untuk bukti kompetensi terverifikasi.",
                    "Eksplorasi jalur pendidikan dan magang melalui Career Advisor dan Job Board.",
                    "Tinjau ulang hasil asesmen secara berkala setelah pengalaman baru."
                ],
                "course_ids": course_ids_for_roadmap.iter().skip(2).cloned().collect::<Vec<_>>()
            }
        ],
        "education_pathways": education_pathways,
        "generated_for_date": Utc::now().to_rfc3339()
    });

    let result_id = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO career_results
            (id, session_id, user_id, summary_text, dimension_scores, career_roadmap, review_status, generated_at)
        VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, 'pending', NOW())
        "#,
        [
            result_id.into(),
            session_id.into(),
            auth.user_id.into(),
            summary_text.clone().into(),
            json_text(&serde_json::to_value(&dimension_scores).unwrap_or_else(|_| json!([]))).into(),
            json_text(&roadmap).into(),
        ],
    ))
    .await?;

    // Persist interpreted recommendations linked to the generated result
    for rec in &recommendation_rows {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO career_recommendations
                (id, career_result_id, reference_id, recommended_course_id, relevance_score, explanation)
            VALUES ($1, $2, $3, $4, $5, $6)
            "#,
            [
                rec.id.into(),
                result_id.into(),
                rec.reference_id.into(),
                rec.recommended_course_id.into(),
                rec.relevance_score.into(),
                rec.explanation.clone().into(),
            ],
        ))
        .await?;
    }

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "UPDATE assessment_sessions SET status = 'completed', completed_at = NOW() WHERE id = $1",
        [session_id.into()],
    ))
    .await?;

    let _ = inspire_service::award_achievement_by_code(db, auth.user_id, "career_explorer").await;

    let student_name = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT full_name FROM users WHERE id = $1",
            [auth.user_id.into()],
        ))
        .await?
        .and_then(|r| r.try_get::<String>("", "full_name").ok())
        .unwrap_or_else(|| auth.full_name.clone());

    Ok(CareerResultDto {
        id: result_id,
        session_id,
        user_id: auth.user_id,
        student_name,
        assessment_type_code: assessment_type.code,
        assessment_type_name: assessment_type.name,
        instrument_version,
        summary_text,
        dimension_scores,
        career_roadmap: roadmap,
        recommendations: recommendation_rows,
        reviewed_by: None,
        reviewer_name: None,
        advisor_notes: None,
        review_status: "pending".to_string(),
        generated_at: Utc::now(),
    })
}

fn row_to_result_base(row: &sea_orm::QueryResult) -> AppResult<(CareerResultDto, String)> {
    let id: Uuid = row.try_get("", "id")?;
    let session_id: Uuid = row.try_get("", "session_id")?;
    let user_id: Uuid = row.try_get("", "user_id")?;
    let student_name: String = row.try_get("", "student_name")?;
    let assessment_type_code: String = row.try_get("", "assessment_type_code")?;
    let assessment_type_name: String = row.try_get("", "assessment_type_name")?;
    let instrument_version: String = row.try_get("", "instrument_version")?;
    let summary_text: String = row.try_get("", "summary_text")?;
    let dimension_scores: Vec<DimensionScoreDto> =
        serde_json::from_value(row.try_get::<JsonValue>("", "dimension_scores")?)
            .unwrap_or_default();
    let career_roadmap: JsonValue = row.try_get("", "career_roadmap")?;
    let reviewed_by: Option<Uuid> = row.try_get("", "reviewed_by")?;
    let reviewer_name: Option<String> = row.try_get("", "reviewer_name")?;
    let advisor_notes: Option<String> = row.try_get("", "advisor_notes")?;
    let review_status: String = row.try_get("", "review_status")?;
    let generated_at: DateTime<Utc> = row.try_get("", "generated_at")?;
    let dto = CareerResultDto {
        id,
        session_id,
        user_id,
        student_name,
        assessment_type_code,
        assessment_type_name,
        instrument_version,
        summary_text,
        dimension_scores,
        career_roadmap,
        recommendations: Vec::new(),
        reviewed_by,
        reviewer_name,
        advisor_notes,
        review_status,
        generated_at,
    };
    Ok((dto, String::new()))
}

const RESULT_SELECT: &str = r#"
SELECT cr.id, cr.session_id, cr.user_id, u.full_name AS student_name,
       at.code AS assessment_type_code, at.name AS assessment_type_name,
       s.instrument_version, cr.summary_text, cr.dimension_scores, cr.career_roadmap,
       cr.reviewed_by, rev.full_name AS reviewer_name, cr.advisor_notes,
       cr.review_status, cr.generated_at
FROM career_results cr
INNER JOIN users u ON u.id = cr.user_id
INNER JOIN assessment_sessions s ON s.id = cr.session_id
INNER JOIN assessment_types at ON at.id = s.assessment_type_id
LEFT JOIN users rev ON rev.id = cr.reviewed_by
"#;

async fn load_recommendations(
    db: &DatabaseConnection,
    result_id: Uuid,
) -> AppResult<Vec<CareerRecommendationDto>> {
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT rec.id, rec.reference_id, ref.ref_type, ref.title, ref.description,
                   ref.required_skills, ref.dimension_codes, rec.relevance_score,
                   rec.explanation, rec.recommended_course_id, c.title AS course_title
            FROM career_recommendations rec
            INNER JOIN career_references ref ON ref.id = rec.reference_id
            LEFT JOIN courses c ON c.id = rec.recommended_course_id
            WHERE rec.career_result_id = $1
            ORDER BY rec.relevance_score DESC, ref.title ASC
            "#,
            [result_id.into()],
        ))
        .await?;
    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        let relevance: f64 = row.try_get::<f64>("", "relevance_score").unwrap_or(0.0);
        out.push(CareerRecommendationDto {
            id: row.try_get("", "id")?,
            reference_id: row.try_get("", "reference_id")?,
            ref_type: row.try_get("", "ref_type")?,
            title: row.try_get("", "title")?,
            description: row.try_get("", "description")?,
            required_skills: parse_string_vec(row.try_get::<JsonValue>("", "required_skills")?),
            dimension_codes: parse_string_vec(row.try_get::<JsonValue>("", "dimension_codes")?),
            relevance_score: (relevance * 100.0).round() / 100.0,
            explanation: row.try_get("", "explanation")?,
            recommended_course_id: row.try_get("", "recommended_course_id")?,
            recommended_course_title: row.try_get("", "course_title")?,
        });
    }
    Ok(out)
}

async fn load_result_by_id(
    db: &DatabaseConnection,
    result_id: Uuid,
) -> AppResult<Option<CareerResultDto>> {
    let query = format!("{RESULT_SELECT} WHERE cr.id = $1");
    let Some(row) = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            query,
            [result_id.into()],
        ))
        .await?
    else {
        return Ok(None);
    };
    let (mut dto, _) = row_to_result_base(&row)?;
    dto.recommendations = load_recommendations(db, result_id).await?;
    Ok(Some(dto))
}

pub async fn get_career_result(
    db: &DatabaseConnection,
    auth: &AuthUser,
    result_id: Uuid,
) -> AppResult<CareerResultDto> {
    let result = load_result_by_id(db, result_id)
        .await?
        .ok_or_else(|| AppError::NotFound("Hasil asesmen karier tidak ditemukan".to_string()))?;
    let is_owner = result.user_id == auth.user_id;
    let is_reviewer = auth.has_permission("career:review");
    if !is_owner && !is_reviewer {
        return Err(AppError::Forbidden(
            "Hasil asesmen karier bersifat privat dan hanya dapat diakses pemilik atau Career Advisor"
                .to_string(),
        ));
    }
    Ok(result)
}

pub async fn list_career_results(
    db: &DatabaseConnection,
    auth: &AuthUser,
    table: &TableQuery,
    review_status: Option<&str>,
    filter_user_id: Option<Uuid>,
) -> AppResult<(Vec<CareerResultDto>, PaginationMeta)> {
    let can_review = auth.has_permission("career:review");
    let page = table.normalized_page();
    let per_page = table.normalized_per_page();

    let mut conditions: Vec<String> = Vec::new();
    let mut values: Vec<Value> = Vec::new();
    let mut idx = 1;
    if !can_review {
        conditions.push(format!("cr.user_id = ${idx}"));
        values.push(auth.user_id.into());
        idx += 1;
    } else if let Some(uid) = filter_user_id {
        conditions.push(format!("cr.user_id = ${idx}"));
        values.push(uid.into());
        idx += 1;
    }
    if let Some(status) = review_status {
        if !status.trim().is_empty() {
            if !["pending", "reviewed"].contains(&status) {
                return Err(AppError::Validation(
                    "Status tinjauan harus pending atau reviewed".to_string(),
                ));
            }
            conditions.push(format!("cr.review_status = ${idx}"));
            values.push(status.to_string().into());
            idx += 1;
        }
    }
    if let Some(search) = table.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        conditions.push(format!(
            "(u.full_name ILIKE ${idx} OR at.name ILIKE ${idx} OR cr.summary_text ILIKE ${idx})"
        ));
        values.push(format!("%{search}%").into());
        idx += 1;
    }
    let where_clause = if conditions.is_empty() {
        String::new()
    } else {
        format!(" WHERE {}", conditions.join(" AND "))
    };

    let count_sql = format!(
        "SELECT COUNT(*)::bigint AS cnt FROM career_results cr INNER JOIN users u ON u.id = cr.user_id INNER JOIN assessment_sessions s ON s.id = cr.session_id INNER JOIN assessment_types at ON at.id = s.assessment_type_id{where_clause}"
    );
    let total = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            count_sql,
            values.clone(),
        ))
        .await?
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0) as u64;

    let limit_idx = idx;
    let offset_idx = idx + 1;
    values.push((per_page as i64).into());
    values.push((table.offset() as i64).into());
    let order = if can_review {
        "ORDER BY (cr.review_status = 'pending') DESC, cr.generated_at DESC"
    } else {
        "ORDER BY cr.generated_at DESC"
    };
    let sql = format!(
        "{RESULT_SELECT}{where_clause} {order} LIMIT ${limit_idx} OFFSET ${offset_idx}"
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, values))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let (mut dto, _) = row_to_result_base(&row)?;
        dto.recommendations = load_recommendations(db, dto.id).await?;
        items.push(dto);
    }
    Ok((items, PaginationMeta::new(page, per_page, total)))
}

pub async fn review_career_result(
    db: &DatabaseConnection,
    auth: &AuthUser,
    result_id: Uuid,
    req: ReviewCareerResultRequest,
) -> AppResult<CareerResultDto> {
    require_permission(auth, "career:review")?;
    let notes = req.advisor_notes.trim().to_string();
    if notes.len() < 5 {
        return Err(AppError::Validation(
            "Catatan tinjauan Career Advisor minimal 5 karakter".to_string(),
        ));
    }
    let desired_status = req.review_status.as_deref().unwrap_or("reviewed");
    if !["pending", "reviewed"].contains(&desired_status) {
        return Err(AppError::Validation(
            "Status tinjauan harus pending atau reviewed".to_string(),
        ));
    }
    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM career_results WHERE id = $1",
            [result_id.into()],
        ))
        .await?;
    if existing.is_none() {
        return Err(AppError::NotFound(
            "Hasil asesmen karier tidak ditemukan".to_string(),
        ));
    }
    if desired_status == "reviewed" {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE career_results SET advisor_notes = $1, reviewed_by = $2, review_status = 'reviewed' WHERE id = $3",
            [notes.into(), auth.user_id.into(), result_id.into()],
        ))
        .await?;
    } else {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE career_results SET advisor_notes = $1, reviewed_by = NULL, review_status = 'pending' WHERE id = $2",
            [notes.into(), result_id.into()],
        ))
        .await?;
    }
    load_result_by_id(db, result_id)
        .await?
        .ok_or_else(|| AppError::NotFound("Hasil asesmen karier tidak ditemukan".to_string()))
}

pub async fn list_references(
    db: &DatabaseConnection,
    ref_type: Option<&str>,
) -> AppResult<Vec<CareerReferenceDto>> {
    let rows = if let Some(rt) = ref_type.map(str::trim).filter(|s| !s.is_empty()) {
        if !REFERENCE_TYPES.contains(&rt) {
            return Err(AppError::Validation(
                "Tipe referensi karier tidak valid".to_string(),
            ));
        }
        db.query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, ref_type, title, description, required_skills, dimension_codes, source_citation, updated_at FROM career_references WHERE ref_type = $1 ORDER BY title ASC",
            [rt.into()],
        ))
        .await?
    } else {
        db.query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id, ref_type, title, description, required_skills, dimension_codes, source_citation, updated_at FROM career_references ORDER BY ref_type ASC, title ASC".to_string(),
        ))
        .await?
    };
    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        out.push(CareerReferenceDto {
            id: row.try_get("", "id")?,
            ref_type: row.try_get("", "ref_type")?,
            title: row.try_get("", "title")?,
            description: row.try_get("", "description")?,
            required_skills: parse_string_vec(row.try_get::<JsonValue>("", "required_skills")?),
            dimension_codes: parse_string_vec(row.try_get::<JsonValue>("", "dimension_codes")?),
            source_citation: row.try_get("", "source_citation")?,
            updated_at: row.try_get("", "updated_at")?,
        });
    }
    Ok(out)
}

pub async fn upsert_reference(
    db: &DatabaseConnection,
    auth: &AuthUser,
    req: CreateCareerReferenceRequest,
) -> AppResult<CareerReferenceDto> {
    require_permission(auth, "career:review")?;
    let ref_type = req.ref_type.trim().to_string();
    if !REFERENCE_TYPES.contains(&ref_type.as_str()) {
        return Err(AppError::Validation(
            "Tipe referensi harus salah satu dari major, occupation, career_field, education_pathway"
                .to_string(),
        ));
    }
    let title = req.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::Validation(
            "Judul referensi karier wajib diisi".to_string(),
        ));
    }
    let skills_json = json_text(&serde_json::to_value(&req.required_skills).unwrap_or_else(|_| json!([])));
    let codes_json = json_text(&serde_json::to_value(&req.dimension_codes).unwrap_or_else(|_| json!([])));
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO career_references (id, ref_type, title, description, required_skills, dimension_codes, source_citation, updated_at)
            VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, NOW())
            ON CONFLICT (ref_type, title) DO UPDATE
            SET description = EXCLUDED.description,
                required_skills = EXCLUDED.required_skills,
                dimension_codes = EXCLUDED.dimension_codes,
                source_citation = EXCLUDED.source_citation,
                updated_at = NOW()
            RETURNING id, ref_type, title, description, required_skills, dimension_codes, source_citation, updated_at
            "#,
            [
                Uuid::now_v7().into(),
                ref_type.into(),
                title.into(),
                req.description.trim().to_string().into(),
                skills_json.into(),
                codes_json.into(),
                req.source_citation.trim().to_string().into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal menyimpan referensi karier".to_string()))?;
    Ok(CareerReferenceDto {
        id: row.try_get("", "id")?,
        ref_type: row.try_get("", "ref_type")?,
        title: row.try_get("", "title")?,
        description: row.try_get("", "description")?,
        required_skills: parse_string_vec(row.try_get::<JsonValue>("", "required_skills")?),
        dimension_codes: parse_string_vec(row.try_get::<JsonValue>("", "dimension_codes")?),
        source_citation: row.try_get("", "source_citation")?,
        updated_at: row.try_get("", "updated_at")?,
    })
}

