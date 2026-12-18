use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();

        db.execute_unprepared(
            r#"
            -- =========================================================
            -- FASE 2A: CMDB/Exam Bank Soal Independen (6 tipe soal)
            -- =========================================================
            CREATE TABLE IF NOT EXISTS files (
                id UUID PRIMARY KEY,
                owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
                bucket VARCHAR(80) NOT NULL DEFAULT 'certificates',
                storage_key TEXT NOT NULL UNIQUE,
                original_name TEXT NOT NULL,
                mime_type VARCHAR(120) NOT NULL,
                file_size_bytes BIGINT NOT NULL DEFAULT 0,
                visibility VARCHAR(16) NOT NULL DEFAULT 'private' CHECK (visibility IN ('public', 'private')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS questions (
                id UUID PRIMARY KEY,
                category_code VARCHAR(80) NOT NULL DEFAULT 'general',
                competency_tag VARCHAR(120) NOT NULL DEFAULT 'general',
                difficulty VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
                question_type VARCHAR(32) NOT NULL CHECK (question_type IN (
                    'multiple_choice', 'complex_multiple_choice', 'true_false',
                    'short_answer', 'matching', 'essay'
                )),
                question_text TEXT NOT NULL,
                media_file_id UUID REFERENCES files(id) ON DELETE SET NULL,
                answer_key_json JSONB NOT NULL DEFAULT '{}'::jsonb,
                explanation TEXT NOT NULL DEFAULT '',
                rubric_id UUID REFERENCES rubrics(id) ON DELETE SET NULL,
                created_by UUID REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_questions_filter
                ON questions(question_type, difficulty, category_code);
            CREATE INDEX IF NOT EXISTS idx_questions_competency ON questions(competency_tag);

            CREATE TABLE IF NOT EXISTS question_options (
                id UUID PRIMARY KEY,
                question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
                option_label VARCHAR(24) NOT NULL,
                option_text TEXT NOT NULL,
                media_file_id UUID REFERENCES files(id) ON DELETE SET NULL,
                is_correct BOOLEAN NOT NULL DEFAULT FALSE,
                match_pair_key VARCHAR(80),
                order_index INT NOT NULL DEFAULT 1
            );
            CREATE INDEX IF NOT EXISTS idx_question_options_question
                ON question_options(question_id, order_index ASC);

            -- =========================================================
            -- FASE 2B: Paket Ujian CBT & Sesi
            -- =========================================================
            ALTER TABLE exams ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
            ALTER TABLE exams ADD COLUMN IF NOT EXISTS max_attempts INT NOT NULL DEFAULT 1;
            ALTER TABLE exams ADD COLUMN IF NOT EXISTS is_randomized BOOLEAN NOT NULL DEFAULT TRUE;
            ALTER TABLE exams ADD COLUMN IF NOT EXISTS strict_anticheat BOOLEAN NOT NULL DEFAULT FALSE;
            ALTER TABLE exams ADD COLUMN IF NOT EXISTS max_cheat_warnings INT NOT NULL DEFAULT 3;
            ALTER TABLE exams ADD COLUMN IF NOT EXISTS start_time TIMESTAMPTZ;
            ALTER TABLE exams ADD COLUMN IF NOT EXISTS end_time TIMESTAMPTZ;
            ALTER TABLE exams ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL;
            ALTER TABLE exams ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

            CREATE TABLE IF NOT EXISTS exam_questions (
                exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
                question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
                points NUMERIC(5,2) NOT NULL DEFAULT 1.00,
                order_index INT NOT NULL DEFAULT 1,
                PRIMARY KEY (exam_id, question_id)
            );
            CREATE INDEX IF NOT EXISTS idx_exam_questions_order
                ON exam_questions(exam_id, order_index ASC);

            ALTER TABLE exam_sessions ADD COLUMN IF NOT EXISTS question_order_json JSONB NOT NULL DEFAULT '[]'::jsonb;
            ALTER TABLE exam_sessions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

            CREATE UNIQUE INDEX IF NOT EXISTS uq_exam_sessions_active
                ON exam_sessions(exam_id, user_id)
                WHERE status = 'in_progress';
            CREATE INDEX IF NOT EXISTS idx_exam_sessions_user
                ON exam_sessions(user_id, started_at DESC);
            CREATE INDEX IF NOT EXISTS idx_exam_sessions_exam
                ON exam_sessions(exam_id, status);

            CREATE TABLE IF NOT EXISTS exam_answers (
                id UUID PRIMARY KEY,
                session_id UUID NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
                question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
                answer_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
                awarded_score NUMERIC(5,2),
                is_correct BOOLEAN,
                saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                graded_by UUID REFERENCES users(id) ON DELETE SET NULL,
                graded_at TIMESTAMPTZ,
                feedback TEXT NOT NULL DEFAULT '',
                UNIQUE (session_id, question_id)
            );
            CREATE INDEX IF NOT EXISTS idx_exam_answers_session ON exam_answers(session_id);

            CREATE TABLE IF NOT EXISTS exam_cheat_logs (
                id UUID PRIMARY KEY,
                session_id UUID NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
                event_type VARCHAR(32) NOT NULL CHECK (event_type IN (
                    'tab_switch', 'window_blur', 'fullscreen_exit',
                    'copy_paste_attempt', 'disconnect', 'reconnect'
                )),
                metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
                occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_exam_cheat_logs_session
                ON exam_cheat_logs(session_id, occurred_at DESC);

            -- =========================================================
            -- FASE 2C: E-Sertifikat (PDF + QR verification)
            -- =========================================================
            ALTER TABLE certificates ADD COLUMN IF NOT EXISTS file_id UUID REFERENCES files(id) ON DELETE SET NULL;
            ALTER TABLE certificates ADD COLUMN IF NOT EXISTS title VARCHAR(240) NOT NULL DEFAULT '';
            ALTER TABLE certificates ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
            ALTER TABLE certificates ADD COLUMN IF NOT EXISTS score NUMERIC(5,2);

            CREATE SEQUENCE IF NOT EXISTS certificate_number_seq START WITH 1001 INCREMENT BY 1;
            CREATE INDEX IF NOT EXISTS idx_certificates_user ON certificates(user_id, issued_at DESC);
            CREATE INDEX IF NOT EXISTS idx_certificates_verification_code ON certificates(verification_code);
            "#,
        )
        .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.execute_unprepared(
            r#"
            ALTER TABLE certificates DROP COLUMN IF EXISTS score;
            ALTER TABLE certificates DROP COLUMN IF EXISTS description;
            ALTER TABLE certificates DROP COLUMN IF EXISTS title;
            ALTER TABLE certificates DROP COLUMN IF EXISTS file_id;
            DROP INDEX IF EXISTS idx_certificates_verification_code;
            DROP INDEX IF EXISTS idx_certificates_user;
            DROP SEQUENCE IF EXISTS certificate_number_seq;

            DROP TABLE IF EXISTS exam_cheat_logs;
            DROP TABLE IF EXISTS exam_answers;
            DROP INDEX IF EXISTS idx_exam_sessions_exam;
            DROP INDEX IF EXISTS idx_exam_sessions_user;
            DROP INDEX IF EXISTS uq_exam_sessions_active;
            ALTER TABLE exam_sessions DROP COLUMN IF EXISTS updated_at;
            ALTER TABLE exam_sessions DROP COLUMN IF EXISTS question_order_json;
            DROP TABLE IF EXISTS exam_questions;

            ALTER TABLE exams DROP COLUMN IF EXISTS updated_at;
            ALTER TABLE exams DROP COLUMN IF EXISTS created_by;
            ALTER TABLE exams DROP COLUMN IF EXISTS end_time;
            ALTER TABLE exams DROP COLUMN IF EXISTS start_time;
            ALTER TABLE exams DROP COLUMN IF EXISTS max_cheat_warnings;
            ALTER TABLE exams DROP COLUMN IF EXISTS strict_anticheat;
            ALTER TABLE exams DROP COLUMN IF EXISTS is_randomized;
            ALTER TABLE exams DROP COLUMN IF EXISTS max_attempts;
            ALTER TABLE exams DROP COLUMN IF EXISTS description;

            DROP TABLE IF EXISTS question_options;
            DROP TABLE IF EXISTS questions;
            DROP TABLE IF EXISTS files;
            "#,
        )
        .await?;
        Ok(())
    }
}
