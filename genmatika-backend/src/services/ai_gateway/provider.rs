use std::{sync::Arc, time::Duration};

use async_trait::async_trait;
use serde_json::{Value, json};

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone)]
pub struct Generated {
    pub text: String,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
    pub provider: String,
}

#[async_trait]
pub trait AiProvider: Send + Sync {
    fn name(&self) -> &'static str;
    async fn generate(&self, system: &str, user: &str) -> AppResult<Generated>;
}

/// Penyedia fallback tanpa kredensial luar: menjawab hanya dari konteks RAG
/// yang diberikan, sehingga tidak mengarang informasi dan tetap dapat diuji.
pub struct GroundedProvider;

#[async_trait]
impl AiProvider for GroundedProvider {
    fn name(&self) -> &'static str {
        "grounded-local"
    }

    async fn generate(&self, system: &str, _user: &str) -> AppResult<Generated> {
        let context = system
            .split("<context>")
            .nth(1)
            .and_then(|s| s.split("</context>").next())
            .unwrap_or("")
            .trim();
        let excerpts: Vec<&str> = context
            .split("\n---\n")
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .take(4)
            .collect();
        let answer = if excerpts.is_empty() {
            "Belum ada materi GENMATIKA yang relevan untuk pertanyaan ini. Coba sebutkan topik \
             dari kursus yang sedang Anda ikuti, atau tanyakan kepada guru/mentor Anda."
                .to_string()
        } else {
            format!(
                "Berdasarkan materi GENMATIKA yang relevan:\n\n{}\n\nRingkaslah dengan bahasa Anda \
                 sendiri dan diskusikan kembali dengan guru/mentor. Saran AI — bukan keputusan final.",
                excerpts.join("\n\n---\n\n")
            )
        };
        let completion_tokens = answer.chars().count() as i64 / 4;
        Ok(Generated {
            text: answer,
            prompt_tokens: context.chars().count() as i64 / 4,
            completion_tokens,
            provider: self.name().to_string(),
        })
    }
}

/// Penyedia Gemini API. API key hanya berada di backend (AI Gateway).
pub struct GeminiProvider {
    api_key: String,
    model: String,
}

impl GeminiProvider {
    pub fn from_env(api_key: String) -> Self {
        Self {
            api_key,
            model: std::env::var("GENMATIKA_AI_MODEL")
                .unwrap_or_else(|_| "gemini-2.0-flash".to_string()),
        }
    }
}

#[async_trait]
impl AiProvider for GeminiProvider {
    fn name(&self) -> &'static str {
        "gemini"
    }

    async fn generate(&self, system: &str, user: &str) -> AppResult<Generated> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(25))
            .build()
            .map_err(|e| AppError::Internal(format!("Gagal membangun klien AI: {e}")))?;
        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
            self.model, self.api_key
        );
        let payload = json!({
            "system_instruction": { "parts": [{ "text": system }] },
            "contents": [{ "role": "user", "parts": [{ "text": user }] }],
            "generationConfig": { "temperature": 0.2, "maxOutputTokens": 1024 }
        });
        let response = client
            .post(url)
            .json(&payload)
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("Permintaan AI gagal: {e}")))?;
        if !response.status().is_success() {
            return Err(AppError::Internal(format!(
                "Penyedia AI mengembalikan status {}",
                response.status()
            )));
        }
        let value: Value = response
            .json()
            .await
            .map_err(|e| AppError::Internal(format!("Respons AI tidak valid: {e}")))?;
        let text = value["candidates"][0]["content"]["parts"]
            .as_array()
            .map(|parts| {
                parts
                    .iter()
                    .filter_map(|p| p["text"].as_str())
                    .collect::<Vec<_>>()
                    .join("")
            })
            .unwrap_or_default();
        if text.trim().is_empty() {
            return Err(AppError::Internal("Penyedia AI tidak mengembalikan teks".to_string()));
        }
        Ok(Generated {
            text,
            prompt_tokens: value["usageMetadata"]["promptTokenCount"].as_i64().unwrap_or(0),
            completion_tokens: value["usageMetadata"]["candidatesTokenCount"]
                .as_i64()
                .unwrap_or(0),
            provider: self.name().to_string(),
        })
    }
}

static PROVIDER: std::sync::OnceLock<Arc<dyn AiProvider>> = std::sync::OnceLock::new();

pub fn provider() -> Arc<dyn AiProvider> {
    PROVIDER
        .get_or_init(|| match std::env::var("GENMATIKA_AI_API_KEY") {
            Ok(key) if !key.trim().is_empty() => {
                Arc::new(GeminiProvider::from_env(key)) as Arc<dyn AiProvider>
            }
            _ => Arc::new(GroundedProvider) as Arc<dyn AiProvider>,
        })
        .clone()
}

/// Estimasi biaya USD berdasarkan token (penyedia lokal tidak berbiaya).
pub fn estimate_cost_usd(provider: &str, prompt_tokens: i64, completion_tokens: i64) -> f64 {
    if provider == "gemini" {
        (prompt_tokens as f64 * 0.00000015) + (completion_tokens as f64 * 0.0000006)
    } else {
        0.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn grounded_provider_uses_only_context() {
        let provider = GroundedProvider;
        let result = provider
            .generate("<context>RIASEC terdiri dari enam dimensi.</context>", "jelaskan RIASEC")
            .await
            .unwrap();
        assert!(result.text.contains("RIASEC terdiri dari enam dimensi"));
        assert!(result.text.contains("bukan keputusan final"));
        assert_eq!(result.provider, "grounded-local");
    }

    #[test]
    fn cost_estimation_is_zero_for_local_provider() {
        assert_eq!(estimate_cost_usd("grounded-local", 1000, 1000), 0.0);
        assert!(estimate_cost_usd("gemini", 1000, 1000) > 0.0);
    }
}
