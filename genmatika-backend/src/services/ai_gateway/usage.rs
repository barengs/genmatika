use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone)]
pub struct UsageLogInput {
    pub user_id: Uuid,
    pub service: String,
    pub provider: String,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
    pub estimated_cost_usd: f64,
    pub pii_redactions: i64,
    pub status: String,
    pub latency_ms: i64,
    pub redacted_prompt: String,
    pub metadata: Value,
}

pub async fn log_usage(db: &DatabaseConnection, input: UsageLogInput) -> AppResult<()> {
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO ai_usage_logs
            (id, user_id, service, provider, prompt_tokens, completion_tokens,
             total_tokens, estimated_cost_usd, pii_redactions, status, latency_ms,
             redacted_prompt, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
        "#,
        [
            Uuid::now_v7().into(),
            input.user_id.into(),
            input.service.into(),
            input.provider.into(),
            input.prompt_tokens.into(),
            input.completion_tokens.into(),
            (input.prompt_tokens + input.completion_tokens).into(),
            input.estimated_cost_usd.into(),
            input.pii_redactions.into(),
            input.status.into(),
            input.latency_ms.into(),
            input.redacted_prompt.into(),
            serde_json::to_string(&input.metadata)
                .unwrap_or_else(|_| "{}".to_string())
                .into(),
        ],
    ))
    .await?;
    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct UsageLogDto {
    pub id: Uuid,
    pub user_id: Uuid,
    pub service: String,
    pub provider: String,
    pub total_tokens: i64,
    pub estimated_cost_usd: f64,
    pub pii_redactions: i64,
    pub status: String,
    pub latency_ms: i64,
    pub redacted_prompt: String,
    pub created_at: DateTime<Utc>,
}

pub async fn list_usage(
    db: &DatabaseConnection,
    user_id: Option<Uuid>,
    limit: u64,
) -> AppResult<(Vec<UsageLogDto>, i64)> {
    let where_clause = match user_id {
        Some(_) => "WHERE user_id = $1",
        None => "",
    };
    let mut params = Vec::new();
    if let Some(uid) = user_id {
        params.push(uid.into());
    }
    params.push(limit.into());
    let sql = format!(
        r#"SELECT id, user_id, service, provider, total_tokens, estimated_cost_usd,
                  pii_redactions, status, latency_ms, redacted_prompt, created_at
           FROM ai_usage_logs {where_clause}
           ORDER BY created_at DESC LIMIT ${}"#,
        params.len()
    );
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(DbBackend::Postgres, sql, params))
        .await?;
    let items = rows
        .into_iter()
        .map(|row| -> AppResult<UsageLogDto> {
            Ok(UsageLogDto {
                id: row.try_get("", "id")?,
                user_id: row.try_get("", "user_id")?,
                service: row.try_get("", "service")?,
                provider: row.try_get("", "provider")?,
                total_tokens: row.try_get::<i32>("", "total_tokens")? as i64,
                estimated_cost_usd: row.try_get("", "estimated_cost_usd")?,
                pii_redactions: row.try_get::<i32>("", "pii_redactions")? as i64,
                status: row.try_get("", "status")?,
                latency_ms: row.try_get::<i32>("", "latency_ms")? as i64,
                redacted_prompt: row.try_get("", "redacted_prompt")?,
                created_at: row.try_get("", "created_at")?,
            })
        })
        .collect::<AppResult<Vec<_>>>()?;

    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            format!("SELECT COUNT(*)::bigint AS cnt FROM ai_usage_logs {where_clause}"),
            if user_id.is_some() {
                vec![user_id.unwrap().into()]
            } else {
                Vec::new()
            },
        ))
        .await?;
    let total = count_row
        .and_then(|r| r.try_get::<i64>("", "cnt").ok())
        .unwrap_or(0);
    Ok((items, total))
}

/// Memuat daftar PII yang diketahui dari database untuk filter yang lebih akurat.
pub async fn known_pii_terms(
    db: &DatabaseConnection,
    limit: i64,
) -> AppResult<(Vec<String>, Vec<String>)> {
    let names = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT full_name FROM users WHERE status = 'active' ORDER BY full_name LIMIT $1",
            [limit.into()],
        ))
        .await?;
    let schools = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT name FROM schools ORDER BY name LIMIT $1",
            [limit.into()],
        ))
        .await?;
    Ok((
        names
            .iter()
            .filter_map(|r| r.try_get::<String>("", "full_name").ok())
            .collect(),
        schools
            .iter()
            .filter_map(|r| r.try_get::<String>("", "name").ok())
            .collect(),
    ))
}

pub fn validate_structured_output(raw: &str, required_keys: &[&str]) -> AppResult<Value> {
    let value: Value = serde_json::from_str(raw)
        .map_err(|_| AppError::Validation("Output AI bukan JSON yang valid".to_string()))?;
    for key in required_keys {
        if value.get(key).is_none() {
            return Err(AppError::Validation(format!(
                "Output AI kehilangan field wajib: {key}"
            )));
        }
    }
    Ok(value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn structured_output_validation() {
        assert!(validate_structured_output("{\"score\": 80}", &["score"]).is_ok());
        assert!(validate_structured_output("{\"score\": 80}", &["feedback"]).is_err());
        assert!(validate_structured_output("bukan json", &[]).is_err());
    }
}
