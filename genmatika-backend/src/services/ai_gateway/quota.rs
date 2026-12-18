use std::{collections::HashMap, sync::Arc};

use chrono::{Duration, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    net::TcpStream,
    sync::Mutex,
};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct QuotaDecision {
    pub allowed: bool,
    pub used: i64,
    pub limit: i64,
    pub backend: String,
    pub reset_at: String,
    pub reason: Option<String>,
}

/// Klien Redis minimal (inline protocol) — tanpa dependensi tambahan.
/// Jika Redis tidak tersedia, kuota jatuh ke penyimpanan mem proses.
struct RedisConn {
    reader: BufReader<TcpStream>,
}

impl RedisConn {
    async fn connect(url: &str) -> Option<Self> {
        let addr = url.strip_prefix("redis://").unwrap_or(url);
        let stream = tokio::time::timeout(
            std::time::Duration::from_millis(500),
            TcpStream::connect(addr),
        )
        .await
        .ok()?
        .ok()?;
        Some(Self { reader: BufReader::new(stream) })
    }

    async fn command(&mut self, line: &str) -> Option<String> {
        tokio::time::timeout(
            std::time::Duration::from_millis(500),
            async {
                self.reader.get_mut().write_all(format!("{line}\r\n").as_bytes()).await.ok()?;
                let mut response = String::new();
                self.reader.read_line(&mut response).await.ok()?;
                Some(response.trim().to_string())
            },
        )
        .await
        .ok()?
    }

    async fn integer(&mut self, line: &str) -> Option<i64> {
        let response = self.command(line).await?;
        response.strip_prefix(':')?.parse().ok()
    }
}

#[derive(Debug, Clone)]
pub struct QuotaManager {
    redis_url: String,
    memory: Arc<Mutex<HashMap<String, (i64, i64)>>>,
}

impl Default for QuotaManager {
    fn default() -> Self {
        Self::new()
    }
}

static GLOBAL_QUOTA: std::sync::OnceLock<QuotaManager> = std::sync::OnceLock::new();

impl QuotaManager {
    /// satu instance bersama sehingga kuota fallback memori tetap konsisten
    /// antar request ketika Redis tidak tersedia.
    pub fn global() -> &'static Self {
        GLOBAL_QUOTA.get_or_init(Self::new)
    }

    pub fn new() -> Self {
        Self {
            redis_url: std::env::var("REDIS_URL")
                .unwrap_or_else(|_| "redis://127.0.0.1:6379".to_string()),
            memory: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn daily_limit(&self) -> i64 {
        std::env::var("GENMATIKA_AI_DAILY_LIMIT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(20)
    }

    pub fn monthly_budget_micro(&self) -> i64 {
        let usd: f64 = std::env::var("GENMATIKA_AI_MONTHLY_BUDGET_USD")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(50.0);
        (usd * 1_000_000.0) as i64
    }

    /// Mengonsumsi satu kuota harian per pengguna per layanan dan memeriksa
    /// hard budget cap bulanan sistem.
    pub async fn consume(
        &self,
        user_id: Uuid,
        service: &str,
        limit: i64,
        estimated_cost_micro: i64,
    ) -> QuotaDecision {
        let now = Utc::now();
        let day = now.format("%Y-%m-%d").to_string();
        let month = now.format("%Y-%m").to_string();
        let tomorrow = (now + Duration::days(1)).date_naive().and_hms_opt(0, 0, 0).unwrap();
        let ttl = (tomorrow - now.naive_utc()).num_seconds().max(60);
        let daily_key = format!("genmatika:ai:quota:{user_id}:{service}:{day}");
        let budget_key = format!("genmatika:ai:budget:{month}");
        let reset_at = tomorrow.and_utc().to_rfc3339();

        let redis = RedisConn::connect(&self.redis_url).await;
        let mut used = None;
        let mut budget = None;
        let mut backend = "redis";

        if let Some(mut conn) = redis {
            used = conn.integer(&format!("INCR {daily_key}")).await;
            if used == Some(1) {
                let _ = conn.integer(&format!("EXPIRE {daily_key} {ttl}")).await;
            }
            budget = conn
                .integer(&format!("INCRBY {budget_key} {estimated_cost_micro}"))
                .await;
        }

        if used.is_none() || budget.is_none() {
            backend = "memory";
            let mut store = self.memory.lock().await;
            let expiry = now.timestamp() + ttl;
            let entry = store.entry(daily_key.clone()).or_insert((0, expiry));
            if entry.1 < now.timestamp() {
                *entry = (0, expiry);
            }
            entry.0 += 1;
            used = Some(entry.0);
            let budget_entry = store.entry(budget_key.clone()).or_insert((0, 0));
            budget_entry.0 += estimated_cost_micro;
            budget = Some(budget_entry.0);
        }

        let used = used.unwrap_or(1);
        let cap = self.monthly_budget_micro();
        let reason = if budget.unwrap_or(0) > cap {
            Some("Anggaran AI bulanan sistem telah mencapai batas".to_string())
        } else if used > limit {
            Some("Kuota harian AI Anda habis".to_string())
        } else {
            None
        };

        QuotaDecision {
            allowed: reason.is_none(),
            used,
            limit,
            backend: backend.to_string(),
            reset_at,
            reason,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn consumes_daily_quota_and_enforces_limit() {
        // Paksa jalur memori agar deterministik tanpa Redis.
        let manager = QuotaManager { redis_url: "127.0.0.1:1".to_string(), ..QuotaManager::new() };
        let user = Uuid::new_v4();
        for expected in 1..=3 {
            let decision = manager.consume(user, "gen_bot", 2, 100).await;
            assert_eq!(decision.used, expected);
            assert_eq!(decision.allowed, expected <= 2);
            assert_eq!(decision.backend, "memory");
        }
        let blocked = manager.consume(user, "gen_bot", 2, 100).await;
        assert!(!blocked.allowed);
        assert!(blocked.reason.is_some());
    }

    #[tokio::test]
    async fn budget_cap_blocks_even_when_daily_quota_available() {
        let manager = QuotaManager { redis_url: "127.0.0.1:1".to_string(), ..QuotaManager::new() };
        let user = Uuid::new_v4();
        let decision = manager.consume(user, "essay_grader", 100, i64::MAX / 4).await;
        assert!(!decision.allowed);
        assert!(decision.reason.unwrap().contains("Anggaran"));
    }
}
