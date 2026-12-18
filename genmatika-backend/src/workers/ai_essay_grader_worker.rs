use async_trait::async_trait;
use loco_rs::{app::AppContext, bgworker::BackgroundWorker};
use sea_orm::DatabaseConnection;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{error::AppResult, services::ai_essay_service};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EssayDraftArgs {
    pub draft_id: Uuid,
    pub student_id: Uuid,
    pub requested_by: Uuid,
    pub answer_text: String,
    pub rubric_json: String,
}

/// Antrian asinkron Loco untuk menghasilkan draf penilaian esai.
/// Mentor tetap wajib meninjau dan menyetujui nilai final.
pub struct AiEssayGraderWorker {
    pub db: DatabaseConnection,
}

#[async_trait]
impl BackgroundWorker<EssayDraftArgs> for AiEssayGraderWorker {
    fn build(ctx: &AppContext) -> Self {
        Self { db: ctx.db.clone() }
    }

    async fn perform(&self, args: EssayDraftArgs) -> loco_rs::Result<()> {
        let result: AppResult<()> = ai_essay_service::process_draft(&self.db, args).await;
        result.map_err(|e| loco_rs::Error::Message(e.to_string()))
    }
}
