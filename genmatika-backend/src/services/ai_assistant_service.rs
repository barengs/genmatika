use std::time::Instant;

use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    middlewares::{AuthUser, require_any_role},
    services::ai_gateway::{
        QuotaManager, estimate_cost_usd, known_pii_terms, log_usage, provider, redact,
        sanitize_user_input,
    },
};

const DISCLAIMER: &str = "Saran AI — Bukan Keputusan Final. Diskusikan dengan guru, Career Advisor, atau mentor.";

#[derive(Debug, Deserialize, ToSchema)]
pub struct CareerInterpretRequest {
    pub result_id: Uuid,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct CareerInterpretDto {
    pub result_id: Uuid,
    pub narrative: String,
    pub provider: String,
    pub disclaimer: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ContentAssistRequest {
    pub kind: String,
    pub source_text: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ContentAssistDto {
    pub kind: String,
    pub output: String,
    pub provider: String,
    pub disclaimer: String,
}

async fn consume_quota(actor: &AuthUser, service: &str, provider_name: &str) -> AppResult<()> {
    let decision = QuotaManager::global()
        .consume(
            actor.user_id,
            service,
            QuotaManager::global().daily_limit(),
            if provider_name == "gemini" { 4_000 } else { 0 },
        )
        .await;
    if !decision.allowed {
        return Err(AppError::TooManyRequests(
            decision.reason.unwrap_or_else(|| "Kuota AI habis".to_string()),
        ));
    }
    Ok(())
}

/// AI Career Helper: narasi penjelasan hasil asesmen karier (privat).
pub async fn interpret_career(
    db: &DatabaseConnection,
    actor: &AuthUser,
    req: CareerInterpretRequest,
) -> AppResult<CareerInterpretDto> {
    let privileged = actor.has_role("super_admin")
        || actor.has_any_role(&["career_advisor", "admin"]);
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT cr.id, cr.user_id, cr.summary_text, cr.dimension_scores,
                   cr.career_roadmap, at.name AS assessment_name
            FROM career_results cr
            INNER JOIN assessment_sessions s ON s.id = cr.session_id
            INNER JOIN assessment_types at ON at.id = s.assessment_type_id
            WHERE cr.id = $1
            "#,
            [req.result_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Hasil asesmen tidak ditemukan".to_string()))?;
    let owner: Uuid = row.try_get("", "user_id")?;
    if owner != actor.user_id && !privileged {
        return Err(AppError::Forbidden(
            "Hasil asesmen karier bersifat privat".to_string(),
        ));
    }

    let started = Instant::now();
    let ai_provider = provider();
    consume_quota(actor, "career_helper", ai_provider.name()).await?;
    let scores: JsonValue = row
        .try_get::<String>("", "dimension_scores")
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_else(|| serde_json::json!([]));
    let roadmap: JsonValue = row
        .try_get::<String>("", "career_roadmap")
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_else(|| serde_json::json!({}));
    let summary: String = row.try_get("", "summary_text")?;
    let assessment_name: String = row.try_get("", "assessment_name")?;
    let (names, schools) = known_pii_terms(db, 500).await?;
    let redaction = redact(&summary, &names, &schools);
    let (safe_input, _) = sanitize_user_input(&redaction.masked);
    let system = format!(
        "Anda adalah AI Career Helper GENMATIKA. Jelaskan hasil asesmen dengan bahasa ramah siswa, \
         tekankan bahwa hasil bersifat indikatif, dan sertakan '{DISCLAIMER}'."
    );
    let user_prompt = format!(
        "Instrument: {assessment_name}. Ringkasan: {safe_input}. Skor: {scores}. Peta jalan: {roadmap}."
    );

    let generated = if ai_provider.name() == "gemini" {
        ai_provider.generate(&system, &user_prompt).await?
    } else {
        let top = scores
            .as_array()
            .and_then(|a| a.first())
            .and_then(|v| v["dimension_name"].as_str())
            .unwrap_or("dimensi utama");
        let text = format!(
            "Asesmen {assessment_name} menunjukkan {top} sebagai kekuatan utama Anda. {summary} \
             Gunakan peta jalan bertahap, coba kursus rekomendasi, dan diskusikan dengan Career Advisor. \
             {DISCLAIMER}"
        );
        crate::services::ai_gateway::Generated {
            text,
            prompt_tokens: user_prompt.chars().count() as i64 / 4,
            completion_tokens: 0,
            provider: ai_provider.name().to_string(),
        }
    };
    let _ = log_usage(
        db,
        crate::services::ai_gateway::UsageLogInput {
            user_id: actor.user_id,
            service: "career_helper".to_string(),
            provider: generated.provider.clone(),
            prompt_tokens: generated.prompt_tokens,
            completion_tokens: generated.completion_tokens,
            estimated_cost_usd: estimate_cost_usd(
                &generated.provider,
                generated.prompt_tokens,
                generated.completion_tokens,
            ),
            pii_redactions: redaction.count() as i64,
            status: "success".to_string(),
            latency_ms: started.elapsed().as_millis() as i64,
            redacted_prompt: safe_input.chars().take(500).collect(),
            metadata: serde_json::json!({ "result_id": req.result_id }),
        },
    )
    .await;

    Ok(CareerInterpretDto {
        result_id: req.result_id,
        narrative: generated.text,
        provider: generated.provider,
        disclaimer: DISCLAIMER.to_string(),
    })
}

/// AI Content Assistant: bantu editor merangkum materi/berita atau ide konten.
pub async fn assist_content(
    db: &DatabaseConnection,
    actor: &AuthUser,
    req: ContentAssistRequest,
) -> AppResult<ContentAssistDto> {
    require_any_role(actor, &["content_editor", "course_manager", "admin"])?;
    if !["summarize", "idea"].contains(&req.kind.as_str()) {
        return Err(AppError::Validation(
            "kind harus summarize atau idea".to_string(),
        ));
    }
    if req.source_text.trim().is_empty() {
        return Err(AppError::Validation("Teks sumber tidak boleh kosong".to_string()));
    }
    let started = Instant::now();
    let ai_provider = provider();
    consume_quota(actor, "content_assistant", ai_provider.name()).await?;
    let (names, schools) = known_pii_terms(db, 500).await?;
    let redaction = redact(&req.source_text, &names, &schools);
    let (safe_input, _) = sanitize_user_input(&redaction.masked);
    let system = format!(
        "Anda adalah AI Content Assistant GENMATIKA. Mode: {}. Bantu editor menghasilkan draf \
         ringkas atau ide konten inspiratif. Jangan memuat data pribadi.",
        req.kind
    );
    let generated = if ai_provider.name() == "gemini" {
        ai_provider.generate(&system, &safe_input).await?
    } else {
        let words: Vec<&str> = safe_input.split_whitespace().collect();
        let preview: String = words.iter().take(40).copied().collect::<Vec<_>>().join(" ");
        let text = if req.kind == "summarize" {
            format!("Ringkasan draf (gunakan sebagai referensi, sunting sebelum publish): {preview}")
        } else {
            format!(
                "Ide konten: angkat kisah nyata di balik topik '{preview}'. Sajikan langkah praktis, \
                 kutipan inspiratif, dan ajakan refleksi singkat."
            )
        };
        crate::services::ai_gateway::Generated {
            text,
            prompt_tokens: safe_input.chars().count() as i64 / 4,
            completion_tokens: 0,
            provider: ai_provider.name().to_string(),
        }
    };
    let _ = log_usage(
        db,
        crate::services::ai_gateway::UsageLogInput {
            user_id: actor.user_id,
            service: "content_assistant".to_string(),
            provider: generated.provider.clone(),
            prompt_tokens: generated.prompt_tokens,
            completion_tokens: generated.completion_tokens,
            estimated_cost_usd: estimate_cost_usd(
                &generated.provider,
                generated.prompt_tokens,
                generated.completion_tokens,
            ),
            pii_redactions: redaction.count() as i64,
            status: "success".to_string(),
            latency_ms: started.elapsed().as_millis() as i64,
            redacted_prompt: safe_input.chars().take(500).collect(),
            metadata: serde_json::json!({ "kind": req.kind }),
        },
    )
    .await;

    Ok(ContentAssistDto {
        kind: req.kind,
        output: generated.text,
        provider: generated.provider,
        disclaimer: DISCLAIMER.to_string(),
    })
}
