pub mod embedding;
pub mod pii;
pub mod provider;
pub mod quota;
pub mod usage;

pub use embedding::{chunk_text, cosine, embed, from_stored, to_pgvector, EMBEDDING_DIM};
pub use pii::{redact, sanitize_user_input, PiiRedaction};
pub use provider::{estimate_cost_usd, provider, Generated};
pub use quota::{QuotaDecision, QuotaManager};
pub use usage::{known_pii_terms, list_usage, log_usage, validate_structured_output, UsageLogDto, UsageLogInput};
