use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement};

use crate::{error::AppResult, services::ai_service};

/// Mengindeks materi demo ke knowledge base RAG GEN-Bot (idempotent).
pub async fn seed_ai_data(db: &DatabaseConnection) -> AppResult<()> {
    let courses = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM courses ORDER BY id".to_string(),
        ))
        .await?;
    for row in &courses {
        let Ok(course_id) = row.try_get::<uuid::Uuid>("", "id") else {
            continue;
        };
        let count_row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT COUNT(*)::bigint AS cnt FROM knowledge_embeddings WHERE course_id = $1",
                [course_id.into()],
            ))
            .await?;
        let count = count_row
            .and_then(|r| r.try_get::<i64>("", "cnt").ok())
            .unwrap_or(0);
        if count == 0 {
            ai_service::reindex_course(db, course_id).await?;
        }
    }
    Ok(())
}
