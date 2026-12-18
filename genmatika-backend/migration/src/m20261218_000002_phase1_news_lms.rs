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
            -- FASE 1A: GM-NEWS (Articles, Categories, Tags, Comments, Events)
            -- =========================================================
            CREATE TABLE IF NOT EXISTS news_categories (
                id UUID PRIMARY KEY,
                name VARCHAR(120) NOT NULL,
                slug VARCHAR(120) NOT NULL UNIQUE,
                description TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS tags (
                id UUID PRIMARY KEY,
                name VARCHAR(80) NOT NULL,
                slug VARCHAR(80) NOT NULL UNIQUE
            );

            CREATE TABLE IF NOT EXISTS articles (
                id UUID PRIMARY KEY,
                category_id UUID REFERENCES news_categories(id) ON DELETE SET NULL,
                author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title VARCHAR(260) NOT NULL,
                slug VARCHAR(260) NOT NULL UNIQUE,
                excerpt TEXT NOT NULL DEFAULT '',
                content TEXT NOT NULL,
                thumbnail_url TEXT,
                video_embed_url TEXT,
                status VARCHAR(24) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'review', 'scheduled', 'published')),
                views_count INT NOT NULL DEFAULT 0,
                published_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                deleted_at TIMESTAMPTZ
            );
            CREATE INDEX IF NOT EXISTS idx_articles_status_published ON articles(status, published_at DESC);
            CREATE INDEX IF NOT EXISTS idx_articles_fts ON articles USING GIN (
                to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(excerpt, '') || ' ' || coalesce(content, ''))
            );

            CREATE TABLE IF NOT EXISTS article_tags (
                article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
                tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
                PRIMARY KEY (article_id, tag_id)
            );

            CREATE TABLE IF NOT EXISTS article_interactions (
                id UUID PRIMARY KEY,
                article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                interaction_type VARCHAR(24) NOT NULL CHECK (interaction_type IN ('like', 'bookmark')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (article_id, user_id, interaction_type)
            );

            CREATE TABLE IF NOT EXISTS article_comments (
                id UUID PRIMARY KEY,
                article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                parent_id UUID REFERENCES article_comments(id) ON DELETE CASCADE,
                body TEXT NOT NULL,
                status VARCHAR(24) NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden', 'flagged')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_article_comments_article ON article_comments(article_id, created_at ASC);

            CREATE TABLE IF NOT EXISTS events (
                id UUID PRIMARY KEY,
                title VARCHAR(220) NOT NULL,
                slug VARCHAR(220) NOT NULL UNIQUE,
                description TEXT NOT NULL DEFAULT '',
                banner_url TEXT,
                event_type VARCHAR(32) NOT NULL DEFAULT 'webinar' CHECK (event_type IN ('webinar', 'workshop', 'competition', 'bootcamp')),
                start_at TIMESTAMPTZ NOT NULL,
                end_at TIMESTAMPTZ NOT NULL,
                registration_url TEXT,
                status VARCHAR(24) NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'completed', 'cancelled')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            -- =========================================================
            -- FASE 1B: GM-LEARN (Learning Paths, Modules, Lessons, Progress, Discussions, Rubrics, Assignments, Basic Quizzes)
            -- =========================================================
            CREATE TABLE IF NOT EXISTS learning_paths (
                id UUID PRIMARY KEY,
                title VARCHAR(200) NOT NULL,
                slug VARCHAR(200) NOT NULL UNIQUE,
                description TEXT NOT NULL DEFAULT '',
                thumbnail_url TEXT,
                is_published BOOLEAN NOT NULL DEFAULT TRUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS learning_path_courses (
                learning_path_id UUID NOT NULL REFERENCES learning_paths(id) ON DELETE CASCADE,
                course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                order_index INT NOT NULL DEFAULT 1,
                PRIMARY KEY (learning_path_id, course_id)
            );

            CREATE TABLE IF NOT EXISTS course_modules (
                id UUID PRIMARY KEY,
                course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                title VARCHAR(220) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                order_index INT NOT NULL DEFAULT 1,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_course_modules_course ON course_modules(course_id, order_index ASC);

            CREATE TABLE IF NOT EXISTS lessons (
                id UUID PRIMARY KEY,
                module_id UUID NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
                title VARCHAR(220) NOT NULL,
                lesson_type VARCHAR(24) NOT NULL CHECK (lesson_type IN ('youtube_video', 'pdf', 'article', 'live_link')),
                content_markdown TEXT,
                video_provider VARCHAR(24) CHECK (video_provider IN ('youtube', 'vimeo')),
                video_external_id VARCHAR(64),
                video_url TEXT,
                pdf_url TEXT,
                live_meeting_url TEXT,
                duration_minutes INT NOT NULL DEFAULT 10,
                order_index INT NOT NULL DEFAULT 1,
                is_preview BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_lessons_module ON lessons(module_id, order_index ASC);

            CREATE TABLE IF NOT EXISTS lesson_progress (
                id UUID PRIMARY KEY,
                enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
                lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
                status VARCHAR(24) NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
                watched_seconds INT NOT NULL DEFAULT 0,
                completed_at TIMESTAMPTZ,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (enrollment_id, lesson_id)
            );

            CREATE TABLE IF NOT EXISTS course_discussions (
                id UUID PRIMARY KEY,
                course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                lesson_id UUID REFERENCES lessons(id) ON DELETE SET NULL,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                parent_id UUID REFERENCES course_discussions(id) ON DELETE CASCADE,
                body TEXT NOT NULL,
                is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_course_discussions_course ON course_discussions(course_id, created_at DESC);

            CREATE TABLE IF NOT EXISTS rubrics (
                id UUID PRIMARY KEY,
                name VARCHAR(180) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                version INT NOT NULL DEFAULT 1,
                created_by UUID REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS rubric_criteria (
                id UUID PRIMARY KEY,
                rubric_id UUID NOT NULL REFERENCES rubrics(id) ON DELETE CASCADE,
                criterion_name VARCHAR(180) NOT NULL,
                weight NUMERIC(5,2) NOT NULL DEFAULT 25.00,
                max_points NUMERIC(5,2) NOT NULL DEFAULT 100.00,
                description TEXT NOT NULL DEFAULT '',
                order_index INT NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS assignments (
                id UUID PRIMARY KEY,
                course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                module_id UUID REFERENCES course_modules(id) ON DELETE SET NULL,
                rubric_id UUID REFERENCES rubrics(id) ON DELETE SET NULL,
                title VARCHAR(220) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                deadline_at TIMESTAMPTZ,
                max_score NUMERIC(5,2) NOT NULL DEFAULT 100.00,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS submissions (
                id UUID PRIMARY KEY,
                assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                submission_text TEXT NOT NULL DEFAULT '',
                repo_or_demo_url TEXT,
                score NUMERIC(5,2),
                feedback TEXT,
                graded_by UUID REFERENCES users(id) ON DELETE SET NULL,
                status VARCHAR(24) NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'ai_drafted', 'graded', 'revision_needed')),
                submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                graded_at TIMESTAMPTZ,
                UNIQUE (assignment_id, user_id)
            );

            CREATE TABLE IF NOT EXISTS rubric_scores (
                id UUID PRIMARY KEY,
                submission_id UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
                criterion_id UUID NOT NULL REFERENCES rubric_criteria(id) ON DELETE CASCADE,
                score NUMERIC(5,2) NOT NULL,
                feedback TEXT NOT NULL DEFAULT '',
                UNIQUE (submission_id, criterion_id)
            );

            -- Basic LMS Quizzes for Fase 1
            CREATE TABLE IF NOT EXISTS lms_quizzes (
                id UUID PRIMARY KEY,
                course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                module_id UUID REFERENCES course_modules(id) ON DELETE SET NULL,
                title VARCHAR(220) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                passing_score NUMERIC(5,2) NOT NULL DEFAULT 75.00,
                time_limit_minutes INT NOT NULL DEFAULT 15,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS lms_quiz_questions (
                id UUID PRIMARY KEY,
                quiz_id UUID NOT NULL REFERENCES lms_quizzes(id) ON DELETE CASCADE,
                question_text TEXT NOT NULL,
                options_json JSONB NOT NULL,
                correct_option_index INT NOT NULL,
                explanation TEXT NOT NULL DEFAULT '',
                order_index INT NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS lms_quiz_attempts (
                id UUID PRIMARY KEY,
                quiz_id UUID NOT NULL REFERENCES lms_quizzes(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                answers_json JSONB NOT NULL,
                score NUMERIC(5,2) NOT NULL,
                passed BOOLEAN NOT NULL DEFAULT FALSE,
                submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            "#,
        )
        .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.execute_unprepared(
            r#"
            DROP TABLE IF EXISTS lms_quiz_attempts;
            DROP TABLE IF EXISTS lms_quiz_questions;
            DROP TABLE IF EXISTS lms_quizzes;
            DROP TABLE IF EXISTS rubric_scores;
            DROP TABLE IF EXISTS submissions;
            DROP TABLE IF EXISTS assignments;
            DROP TABLE IF EXISTS rubric_criteria;
            DROP TABLE IF EXISTS rubrics;
            DROP TABLE IF EXISTS course_discussions;
            DROP TABLE IF EXISTS lesson_progress;
            DROP TABLE IF EXISTS lessons;
            DROP TABLE IF EXISTS course_modules;
            DROP TABLE IF EXISTS learning_path_courses;
            DROP TABLE IF EXISTS learning_paths;
            DROP TABLE IF EXISTS events;
            DROP TABLE IF EXISTS article_comments;
            DROP TABLE IF EXISTS article_interactions;
            DROP TABLE IF EXISTS article_tags;
            DROP TABLE IF EXISTS articles;
            DROP TABLE IF EXISTS tags;
            DROP TABLE IF EXISTS news_categories;
            "#,
        )
        .await?;
        Ok(())
    }
}
