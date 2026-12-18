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
            -- FASE 3A: GM-CAREER — Career Assessment & Pemetaan Potensi
            -- =========================================================
            CREATE TABLE IF NOT EXISTS assessment_types (
                id UUID PRIMARY KEY,
                code VARCHAR(64) NOT NULL UNIQUE,
                name VARCHAR(180) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                instrument_version VARCHAR(32) NOT NULL DEFAULT 'v1.0',
                status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'archived')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS assessment_dimensions (
                id UUID PRIMARY KEY,
                assessment_type_id UUID NOT NULL REFERENCES assessment_types(id) ON DELETE CASCADE,
                code VARCHAR(64) NOT NULL,
                name VARCHAR(180) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                order_index INT NOT NULL DEFAULT 1,
                UNIQUE (assessment_type_id, code)
            );
            CREATE INDEX IF NOT EXISTS idx_assessment_dimensions_type
                ON assessment_dimensions(assessment_type_id, order_index ASC);

            CREATE TABLE IF NOT EXISTS assessment_items (
                id UUID PRIMARY KEY,
                dimension_id UUID NOT NULL REFERENCES assessment_dimensions(id) ON DELETE CASCADE,
                question_text TEXT NOT NULL,
                response_type VARCHAR(32) NOT NULL DEFAULT 'scale_1_5',
                scoring_config JSONB NOT NULL DEFAULT '{"scale_min":1,"scale_max":5,"reverse":false}'::jsonb,
                order_index INT NOT NULL DEFAULT 1
            );
            CREATE INDEX IF NOT EXISTS idx_assessment_items_dimension
                ON assessment_items(dimension_id, order_index ASC);

            CREATE TABLE IF NOT EXISTS assessment_sessions (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                assessment_type_id UUID NOT NULL REFERENCES assessment_types(id) ON DELETE CASCADE,
                instrument_version VARCHAR(32) NOT NULL,
                started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                completed_at TIMESTAMPTZ,
                status VARCHAR(24) NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned'))
            );
            CREATE INDEX IF NOT EXISTS idx_assessment_sessions_user
                ON assessment_sessions(user_id, started_at DESC);

            CREATE TABLE IF NOT EXISTS assessment_responses (
                id UUID PRIMARY KEY,
                session_id UUID NOT NULL REFERENCES assessment_sessions(id) ON DELETE CASCADE,
                item_id UUID NOT NULL REFERENCES assessment_items(id) ON DELETE CASCADE,
                response_value JSONB NOT NULL,
                computed_score NUMERIC(8,2) NOT NULL DEFAULT 0,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (session_id, item_id)
            );
            CREATE INDEX IF NOT EXISTS idx_assessment_responses_session
                ON assessment_responses(session_id);

            CREATE TABLE IF NOT EXISTS career_results (
                id UUID PRIMARY KEY,
                session_id UUID NOT NULL UNIQUE REFERENCES assessment_sessions(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                summary_text TEXT NOT NULL DEFAULT '',
                dimension_scores JSONB NOT NULL DEFAULT '[]'::jsonb,
                career_roadmap JSONB NOT NULL DEFAULT '{}'::jsonb,
                reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
                advisor_notes TEXT,
                review_status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'reviewed')),
                generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_career_results_user
                ON career_results(user_id, generated_at DESC);
            CREATE INDEX IF NOT EXISTS idx_career_results_review
                ON career_results(review_status, generated_at DESC);

            CREATE TABLE IF NOT EXISTS career_references (
                id UUID PRIMARY KEY,
                ref_type VARCHAR(32) NOT NULL CHECK (ref_type IN ('major', 'occupation', 'career_field', 'education_pathway')),
                title VARCHAR(220) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
                dimension_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
                source_citation TEXT NOT NULL DEFAULT '',
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (ref_type, title)
            );

            CREATE TABLE IF NOT EXISTS career_recommendations (
                id UUID PRIMARY KEY,
                career_result_id UUID NOT NULL REFERENCES career_results(id) ON DELETE CASCADE,
                reference_id UUID NOT NULL REFERENCES career_references(id) ON DELETE CASCADE,
                recommended_course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
                relevance_score NUMERIC(5,2) NOT NULL DEFAULT 0,
                explanation TEXT NOT NULL DEFAULT ''
            );
            CREATE INDEX IF NOT EXISTS idx_career_recommendations_result
                ON career_recommendations(career_result_id, relevance_score DESC);

            -- =========================================================
            -- FASE 3B: Alumni Showcase, Portofolio, Talent Pool & Job Board
            -- =========================================================
            CREATE TABLE IF NOT EXISTS alumni_profiles (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
                graduation_batch INT,
                headline VARCHAR(220) NOT NULL DEFAULT '',
                current_role_title VARCHAR(180) NOT NULL DEFAULT '',
                company_or_campus VARCHAR(220) NOT NULL DEFAULT '',
                city VARCHAR(120) NOT NULL DEFAULT '',
                bio TEXT NOT NULL DEFAULT '',
                skills JSONB NOT NULL DEFAULT '[]'::jsonb,
                linkedin_url TEXT,
                github_url TEXT,
                website_url TEXT,
                is_open_to_work BOOLEAN NOT NULL DEFAULT FALSE,
                is_public_profile BOOLEAN NOT NULL DEFAULT FALSE,
                verified_alumni_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_alumni_profiles_public
                ON alumni_profiles(is_public_profile, is_open_to_work);

            CREATE TABLE IF NOT EXISTS alumni_portfolios (
                id UUID PRIMARY KEY,
                alumni_profile_id UUID NOT NULL REFERENCES alumni_profiles(id) ON DELETE CASCADE,
                title VARCHAR(220) NOT NULL,
                summary TEXT NOT NULL DEFAULT '',
                category VARCHAR(120) NOT NULL DEFAULT 'project',
                tech_stack JSONB NOT NULL DEFAULT '[]'::jsonb,
                project_url TEXT,
                repo_url TEXT,
                youtube_demo_url TEXT,
                thumbnail_url TEXT,
                is_featured BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_alumni_portfolios_profile
                ON alumni_portfolios(alumni_profile_id, is_featured DESC, created_at DESC);

            CREATE TABLE IF NOT EXISTS industry_partners (
                id UUID PRIMARY KEY,
                company_name VARCHAR(220) NOT NULL,
                industry_sector VARCHAR(160) NOT NULL DEFAULT '',
                website_url TEXT,
                logo_url TEXT,
                city VARCHAR(120) NOT NULL DEFAULT '',
                is_verified BOOLEAN NOT NULL DEFAULT FALSE,
                created_by UUID REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (company_name)
            );

            CREATE TABLE IF NOT EXISTS job_postings (
                id UUID PRIMARY KEY,
                partner_id UUID NOT NULL REFERENCES industry_partners(id) ON DELETE CASCADE,
                posted_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title VARCHAR(220) NOT NULL,
                job_type VARCHAR(24) NOT NULL CHECK (job_type IN ('internship', 'full_time', 'part_time', 'freelance')),
                work_mode VARCHAR(16) NOT NULL CHECK (work_mode IN ('onsite', 'hybrid', 'remote')),
                location VARCHAR(180) NOT NULL DEFAULT '',
                description TEXT NOT NULL DEFAULT '',
                required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
                deadline_at TIMESTAMPTZ,
                status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_job_postings_status ON job_postings(status, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_job_postings_posted_by ON job_postings(posted_by);

            CREATE TABLE IF NOT EXISTS job_applications (
                id UUID PRIMARY KEY,
                job_posting_id UUID NOT NULL REFERENCES job_postings(id) ON DELETE CASCADE,
                applicant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                cover_note TEXT NOT NULL DEFAULT '',
                resume_file_id UUID REFERENCES files(id) ON DELETE SET NULL,
                status VARCHAR(24) NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'shortlisted', 'interview', 'accepted', 'rejected')),
                applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (job_posting_id, applicant_id)
            );
            CREATE INDEX IF NOT EXISTS idx_job_applications_applicant
                ON job_applications(applicant_id, applied_at DESC);
            CREATE INDEX IF NOT EXISTS idx_job_applications_posting
                ON job_applications(job_posting_id, applied_at DESC);

            -- =========================================================
            -- FASE 3C: GM-INSPIRE — Motivasi, Tantangan, Gamifikasi & Moderasi
            -- =========================================================
            CREATE TABLE IF NOT EXISTS motivations (
                id UUID PRIMARY KEY,
                type VARCHAR(24) NOT NULL CHECK (type IN ('quote', 'success_story')),
                theme_category VARCHAR(80) NOT NULL DEFAULT 'umum',
                title VARCHAR(240),
                content TEXT NOT NULL,
                author_name VARCHAR(180) NOT NULL DEFAULT 'GENMATIKA',
                thumbnail_url TEXT,
                video_embed_url TEXT,
                is_featured BOOLEAN NOT NULL DEFAULT FALSE,
                published_at TIMESTAMPTZ,
                status VARCHAR(24) NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
                created_by UUID REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_motivations_type_status
                ON motivations(type, status, published_at DESC);

            CREATE TABLE IF NOT EXISTS challenges (
                id UUID PRIMARY KEY,
                title VARCHAR(220) NOT NULL UNIQUE,
                description TEXT NOT NULL DEFAULT '',
                start_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                end_date TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
                points_reward INT NOT NULL DEFAULT 20,
                status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'completed')),
                created_by UUID REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_challenges_status_dates
                ON challenges(status, start_date DESC);

            CREATE TABLE IF NOT EXISTS user_reflections (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                challenge_id UUID REFERENCES challenges(id) ON DELETE SET NULL,
                content TEXT NOT NULL,
                mood_tag VARCHAR(40) NOT NULL DEFAULT 'netral',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_user_reflections_user
                ON user_reflections(user_id, created_at DESC);
            CREATE UNIQUE INDEX IF NOT EXISTS uq_user_reflections_challenge
                ON user_reflections(user_id, challenge_id)
                WHERE challenge_id IS NOT NULL;

            CREATE TABLE IF NOT EXISTS achievements (
                id UUID PRIMARY KEY,
                code VARCHAR(80) NOT NULL UNIQUE,
                name VARCHAR(180) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                icon_url TEXT NOT NULL DEFAULT '',
                points INT NOT NULL DEFAULT 10
            );

            CREATE TABLE IF NOT EXISTS user_achievements (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                achievement_id UUID NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
                achieved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (user_id, achievement_id)
            );

            CREATE TABLE IF NOT EXISTS user_points (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                points INT NOT NULL DEFAULT 0,
                source_type VARCHAR(48) NOT NULL,
                source_id UUID,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_user_points_user
                ON user_points(user_id, created_at DESC);
            CREATE UNIQUE INDEX IF NOT EXISTS uq_user_points_source
                ON user_points(user_id, source_type, source_id)
                WHERE source_id IS NOT NULL;

            CREATE TABLE IF NOT EXISTS content_reports (
                id UUID PRIMARY KEY,
                reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                target_type VARCHAR(32) NOT NULL CHECK (target_type IN ('motivation', 'reflection', 'comment')),
                target_id UUID NOT NULL,
                reason TEXT NOT NULL,
                status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
                resolution_note TEXT NOT NULL DEFAULT '',
                resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
                resolved_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_content_reports_status
                ON content_reports(status, created_at DESC);
            "#,
        )
        .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.execute_unprepared(
            r#"
            DROP TABLE IF EXISTS content_reports;
            DROP TABLE IF EXISTS user_points;
            DROP TABLE IF EXISTS user_achievements;
            DROP TABLE IF EXISTS achievements;
            DROP TABLE IF EXISTS user_reflections;
            DROP TABLE IF EXISTS challenges;
            DROP TABLE IF EXISTS motivations;
            DROP TABLE IF EXISTS job_applications;
            DROP TABLE IF EXISTS job_postings;
            DROP TABLE IF EXISTS industry_partners;
            DROP TABLE IF EXISTS alumni_portfolios;
            DROP TABLE IF EXISTS alumni_profiles;
            DROP TABLE IF EXISTS career_recommendations;
            DROP TABLE IF EXISTS career_references;
            DROP TABLE IF EXISTS career_results;
            DROP TABLE IF EXISTS assessment_responses;
            DROP TABLE IF EXISTS assessment_sessions;
            DROP TABLE IF EXISTS assessment_items;
            DROP TABLE IF EXISTS assessment_dimensions;
            DROP TABLE IF EXISTS assessment_types;
            "#,
        )
        .await?;
        Ok(())
    }
}
