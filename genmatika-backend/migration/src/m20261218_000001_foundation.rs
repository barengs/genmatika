use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();

        db.execute_unprepared(
            r#"
            -- A. Identity, OAuth, RBAC & Consent (UU PDP)
            CREATE TABLE IF NOT EXISTS users (
                id UUID PRIMARY KEY,
                full_name VARCHAR(180) NOT NULL,
                email VARCHAR(255) NOT NULL UNIQUE,
                password_hash TEXT,
                phone VARCHAR(40),
                birth_date DATE,
                avatar_url TEXT,
                status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
                email_verified_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                deleted_at TIMESTAMPTZ
            );

            CREATE TABLE IF NOT EXISTS user_identities (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                provider VARCHAR(32) NOT NULL CHECK (provider IN ('google')),
                provider_user_id VARCHAR(255) NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (provider, provider_user_id)
            );

            CREATE TABLE IF NOT EXISTS roles (
                id UUID PRIMARY KEY,
                code VARCHAR(64) NOT NULL UNIQUE,
                name VARCHAR(120) NOT NULL,
                description TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS permissions (
                id UUID PRIMARY KEY,
                code VARCHAR(100) NOT NULL UNIQUE,
                module VARCHAR(64) NOT NULL,
                description TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS user_roles (
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
                assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                PRIMARY KEY (user_id, role_id)
            );

            CREATE TABLE IF NOT EXISTS role_permissions (
                role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
                permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
                PRIMARY KEY (role_id, permission_id)
            );

            CREATE TABLE IF NOT EXISTS user_consents (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                consent_type VARCHAR(48) NOT NULL CHECK (
                    consent_type IN ('privacy_policy', 'parental_consent', 'alumni_public_showcase', 'ai_processing')
                ),
                policy_version VARCHAR(32) NOT NULL DEFAULT 'v1.0',
                is_granted BOOLEAN NOT NULL DEFAULT TRUE,
                guardian_name VARCHAR(180),
                guardian_contact VARCHAR(120),
                granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                revoked_at TIMESTAMPTZ,
                ip_address VARCHAR(64)
            );
            CREATE INDEX IF NOT EXISTS idx_user_consents_user_type ON user_consents(user_id, consent_type);

            -- B. Organization (Multi-Sekolah Single-Tenant)
            CREATE TABLE IF NOT EXISTS schools (
                id UUID PRIMARY KEY,
                name VARCHAR(200) NOT NULL,
                npsn VARCHAR(32) NOT NULL UNIQUE,
                level VARCHAR(16) NOT NULL CHECK (level IN ('sma', 'smk', 'ma', 'other')),
                address TEXT NOT NULL DEFAULT '',
                province VARCHAR(120) NOT NULL,
                city VARCHAR(120) NOT NULL,
                email VARCHAR(255),
                phone VARCHAR(40),
                status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'inactive')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                deleted_at TIMESTAMPTZ
            );

            CREATE TABLE IF NOT EXISTS school_members (
                id UUID PRIMARY KEY,
                school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                member_role VARCHAR(24) NOT NULL CHECK (member_role IN ('school_admin', 'mentor', 'student')),
                nisn_or_nip VARCHAR(64),
                status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
                joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (school_id, user_id)
            );
            CREATE INDEX IF NOT EXISTS idx_school_members_user ON school_members(user_id);

            CREATE TABLE IF NOT EXISTS classes (
                id UUID PRIMARY KEY,
                school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
                name VARCHAR(120) NOT NULL,
                grade_level VARCHAR(32) NOT NULL,
                academic_year VARCHAR(32) NOT NULL,
                join_code VARCHAR(24) NOT NULL UNIQUE,
                is_active BOOLEAN NOT NULL DEFAULT TRUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_classes_school ON classes(school_id);

            CREATE TABLE IF NOT EXISTS class_members (
                id UUID PRIMARY KEY,
                class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
                student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                status VARCHAR(24) NOT NULL DEFAULT 'active',
                joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                UNIQUE (class_id, student_id)
            );

            -- C. Core Learning, Exam, Certificate & Activity tables for Fase 0/1 Dashboard & Analytics
            CREATE TABLE IF NOT EXISTS course_categories (
                id UUID PRIMARY KEY,
                name VARCHAR(120) NOT NULL,
                slug VARCHAR(120) NOT NULL UNIQUE,
                description TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS courses (
                id UUID PRIMARY KEY,
                category_id UUID REFERENCES course_categories(id) ON DELETE SET NULL,
                school_id UUID REFERENCES schools(id) ON DELETE SET NULL,
                created_by UUID REFERENCES users(id) ON DELETE SET NULL,
                title VARCHAR(220) NOT NULL,
                slug VARCHAR(220) NOT NULL UNIQUE,
                description TEXT NOT NULL DEFAULT '',
                level VARCHAR(24) NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner', 'intermediate', 'advanced')),
                duration_hours INT NOT NULL DEFAULT 8,
                passing_score NUMERIC(5,2) NOT NULL DEFAULT 75.00,
                status VARCHAR(24) NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS enrollments (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
                progress_percentage NUMERIC(5,2) NOT NULL DEFAULT 0.00,
                status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'dropped')),
                enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                completed_at TIMESTAMPTZ,
                UNIQUE (user_id, course_id)
            );

            CREATE TABLE IF NOT EXISTS exams (
                id UUID PRIMARY KEY,
                course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
                school_id UUID REFERENCES schools(id) ON DELETE SET NULL,
                title VARCHAR(220) NOT NULL,
                exam_type VARCHAR(24) NOT NULL DEFAULT 'tryout' CHECK (exam_type IN ('tryout', 'midterm', 'final', 'certification')),
                duration_minutes INT NOT NULL DEFAULT 60,
                passing_score NUMERIC(5,2) NOT NULL DEFAULT 75.00,
                status VARCHAR(24) NOT NULL DEFAULT 'published',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS exam_sessions (
                id UUID PRIMARY KEY,
                exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                server_deadline_at TIMESTAMPTZ NOT NULL,
                submitted_at TIMESTAMPTZ,
                total_score NUMERIC(5,2),
                status VARCHAR(24) NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'auto_submitted', 'graded', 'disqualified')),
                cheat_warnings_count INT NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS certificates (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
                exam_id UUID REFERENCES exams(id) ON DELETE SET NULL,
                certificate_number VARCHAR(80) NOT NULL UNIQUE,
                verification_code VARCHAR(80) NOT NULL UNIQUE,
                issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                revoked_at TIMESTAMPTZ
            );

            CREATE TABLE IF NOT EXISTS activity_logs (
                id UUID PRIMARY KEY,
                user_id UUID REFERENCES users(id) ON DELETE SET NULL,
                action VARCHAR(120) NOT NULL,
                module VARCHAR(64) NOT NULL,
                entity_type VARCHAR(64) NOT NULL,
                entity_id UUID,
                ip_address VARCHAR(64),
                user_agent TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at DESC);
            "#,
        )
        .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.execute_unprepared(
            r#"
            DROP TABLE IF EXISTS activity_logs;
            DROP TABLE IF EXISTS certificates;
            DROP TABLE IF EXISTS exam_sessions;
            DROP TABLE IF EXISTS exams;
            DROP TABLE IF EXISTS enrollments;
            DROP TABLE IF EXISTS courses;
            DROP TABLE IF EXISTS course_categories;
            DROP TABLE IF EXISTS class_members;
            DROP TABLE IF EXISTS classes;
            DROP TABLE IF EXISTS school_members;
            DROP TABLE IF EXISTS schools;
            DROP TABLE IF EXISTS user_consents;
            DROP TABLE IF EXISTS role_permissions;
            DROP TABLE IF EXISTS user_roles;
            DROP TABLE IF EXISTS permissions;
            DROP TABLE IF EXISTS roles;
            DROP TABLE IF EXISTS user_identities;
            DROP TABLE IF EXISTS users;
            "#,
        )
        .await?;
        Ok(())
    }
}
