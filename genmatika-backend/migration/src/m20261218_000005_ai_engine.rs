use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();

        db.execute_unprepared(
            r#"
            -- Aktifkan pgvector hanya jika tersedia di server. Aplikasi tetap
            -- berjalan dengan cosine similarity di Rust saat extension tidak ada.
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
                    CREATE EXTENSION IF NOT EXISTS vector;
                END IF;
            END $$;
            "#,
        )
        .await?;

        // knowledge_embeddings: kolom embedding memakai VECTOR(768) saat pgvector
        // tersedia, dan TEXT (JSON array) jika tidak agar migrasi tetap portabel.
        db.execute_unprepared(
            r#"
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
                    EXECUTE '
                        CREATE TABLE IF NOT EXISTS knowledge_embeddings (
                            id UUID PRIMARY KEY,
                            course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                            lesson_id UUID REFERENCES lessons(id) ON DELETE CASCADE,
                            chunk_index INTEGER NOT NULL DEFAULT 0,
                            chunk_text TEXT NOT NULL,
                            embedding VECTOR(768),
                            embedding_json TEXT NOT NULL DEFAULT ''[]'',
                            source_title TEXT NOT NULL DEFAULT '''',
                            token_count INTEGER NOT NULL DEFAULT 0,
                            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                        )';
                ELSE
                    EXECUTE '
                        CREATE TABLE IF NOT EXISTS knowledge_embeddings (
                            id UUID PRIMARY KEY,
                            course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                            lesson_id UUID REFERENCES lessons(id) ON DELETE CASCADE,
                            chunk_index INTEGER NOT NULL DEFAULT 0,
                            chunk_text TEXT NOT NULL,
                            embedding TEXT,
                            embedding_json TEXT NOT NULL DEFAULT ''[]'',
                            source_title TEXT NOT NULL DEFAULT '''',
                            token_count INTEGER NOT NULL DEFAULT 0,
                            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                        )';
                END IF;
            END $$;

            CREATE INDEX IF NOT EXISTS idx_knowledge_embeddings_course
                ON knowledge_embeddings(course_id);
            CREATE INDEX IF NOT EXISTS idx_knowledge_embeddings_lesson
                ON knowledge_embeddings(lesson_id);

            -- Audit seluruh aktivitas AI (wajib untuk kontrol biaya & PDP).
            CREATE TABLE IF NOT EXISTS ai_usage_logs (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                service VARCHAR(40) NOT NULL,
                provider VARCHAR(40) NOT NULL,
                prompt_tokens INTEGER NOT NULL DEFAULT 0,
                completion_tokens INTEGER NOT NULL DEFAULT 0,
                total_tokens INTEGER NOT NULL DEFAULT 0,
                estimated_cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
                pii_redactions INTEGER NOT NULL DEFAULT 0,
                status VARCHAR(20) NOT NULL DEFAULT 'success'
                    CHECK (status IN ('success','error','quota_exceeded')),
                latency_ms INTEGER NOT NULL DEFAULT 0,
                redacted_prompt TEXT NOT NULL DEFAULT '',
                metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_user_created
                ON ai_usage_logs(user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_service_created
                ON ai_usage_logs(service, created_at DESC);

            -- Draf evaluasi esai dari AI; mentor tetap berwenang menyetujui nilai.
            CREATE TABLE IF NOT EXISTS ai_essay_drafts (
                id UUID PRIMARY KEY,
                submission_id UUID REFERENCES submissions(id) ON DELETE CASCADE,
                exam_session_id UUID REFERENCES exam_sessions(id) ON DELETE CASCADE,
                question_id UUID REFERENCES questions(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                draft_feedback TEXT NOT NULL DEFAULT '',
                suggested_score DOUBLE PRECISION,
                rubric_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
                status VARCHAR(20) NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','ready','approved','rejected')),
                reviewed_by UUID REFERENCES users(id),
                reviewer_note TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_ai_essay_drafts_submission
                ON ai_essay_drafts(submission_id);
            CREATE INDEX IF NOT EXISTS idx_ai_essay_drafts_status
                ON ai_essay_drafts(status, created_at DESC);

            ALTER TABLE ai_usage_logs
                ALTER COLUMN estimated_cost_usd TYPE DOUBLE PRECISION
                USING estimated_cost_usd::double precision;
            ALTER TABLE ai_essay_drafts
                ALTER COLUMN suggested_score TYPE DOUBLE PRECISION
                USING suggested_score::double precision;
            "#,
        )
        .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.execute_unprepared(
            r#"
            DROP TABLE IF EXISTS ai_essay_drafts;
            DROP TABLE IF EXISTS ai_usage_logs;
            DROP TABLE IF EXISTS knowledge_embeddings;
            "#,
        )
        .await?;
        Ok(())
    }
}
