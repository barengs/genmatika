use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();

        db.execute_unprepared(
            r#"
            CREATE TABLE IF NOT EXISTS featured_programs (
                id UUID PRIMARY KEY,
                slug VARCHAR(120) NOT NULL UNIQUE,
                title VARCHAR(160) NOT NULL,
                icon VARCHAR(48) NOT NULL DEFAULT 'Brain',
                accent_color VARCHAR(16) NOT NULL DEFAULT '#142D6B',
                check_color VARCHAR(16) NOT NULL DEFAULT '#D95F18',
                items JSONB NOT NULL DEFAULT '[]'::jsonb,
                cta_label VARCHAR(64) NOT NULL DEFAULT 'Pilih Program',
                cta_href VARCHAR(255) NOT NULL DEFAULT '/register',
                sort_order INT NOT NULL DEFAULT 0,
                is_active BOOLEAN NOT NULL DEFAULT TRUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_featured_programs_active_order
                ON featured_programs(is_active, sort_order, created_at);

            -- Seed 8 Program Unggulan bawaan (idempotent)
            INSERT INTO featured_programs (
                id, slug, title, icon, accent_color, check_color, items, cta_label, cta_href, sort_order, is_active
            ) VALUES
            (
                '019b7a00-0000-7000-8000-000000000001',
                'artificial-intelligence',
                'Artificial Intelligence',
                'Brain',
                '#142D6B',
                '#D95F18',
                '["AI Fundamental & Prompt Eng.", "ChatGPT & LLM Tools", "Machine Learning Basics", "Computer Vision & Data Science"]'::jsonb,
                'Pilih Program',
                '/register?program=artificial-intelligence',
                10,
                TRUE
            ),
            (
                '019b7a00-0000-7000-8000-000000000002',
                'robotics-iot',
                'Robotics & IoT',
                'Bot',
                '#EA580C',
                '#EA580C',
                '["Arduino & ESP32 Dev", "Integrasi Sensor & Aktuator", "Smart Home Systems", "Internet of Things Project"]'::jsonb,
                'Pilih Program',
                '/register?program=robotics-iot',
                20,
                TRUE
            ),
            (
                '019b7a00-0000-7000-8000-000000000003',
                'office-automation',
                'Office Automation',
                'FileSpreadsheet',
                '#163E9C',
                '#163E9C',
                '["Microsoft Office Expert", "Excel Advanced & Dashboard", "Google Workspace Tools", "Power BI & AI Office"]'::jsonb,
                'Pilih Program',
                '/register?program=office-automation',
                30,
                TRUE
            ),
            (
                '019b7a00-0000-7000-8000-000000000004',
                'graphic-design',
                'Graphic Design',
                'PenTool',
                '#D97706',
                '#D97706',
                '["Canva Pro & Photoshop", "Adobe Illustrator & CorelDraw", "Figma UI/UX Design", "Brand Identity & Assets"]'::jsonb,
                'Pilih Program',
                '/register?program=graphic-design',
                40,
                TRUE
            ),
            (
                '019b7a00-0000-7000-8000-000000000005',
                'video-editing',
                'Video Editing',
                'Video',
                '#B83B0A',
                '#B83B0A',
                '["CapCut Desktop & Mobile", "Adobe Premiere Pro", "DaVinci Resolve Color Grading", "Motion Graphic & Content Creator"]'::jsonb,
                'Pilih Program',
                '/register?program=video-editing',
                50,
                TRUE
            ),
            (
                '019b7a00-0000-7000-8000-000000000006',
                'animation-game',
                'Animation & Game',
                'Gamepad2',
                '#0D1B4C',
                '#0D1B4C',
                '["Blender 3D Modeling", "Unity & Unreal Engine", "2D & 3D Animation Basics", "Game Mechanics & Rigging"]'::jsonb,
                'Pilih Program',
                '/register?program=animation-game',
                60,
                TRUE
            ),
            (
                '019b7a00-0000-7000-8000-000000000007',
                'mobile-app-dev',
                'Mobile App Dev',
                'Smartphone',
                '#E55A0E',
                '#E55A0E',
                '["Flutter & Dart Framework", "Android Studio & Kotlin", "Firebase Backend Integration", "React Native Basics"]'::jsonb,
                'Pilih Program',
                '/register?program=mobile-app-dev',
                70,
                TRUE
            ),
            (
                '019b7a00-0000-7000-8000-000000000008',
                'digital-marketing',
                'Digital Marketing',
                'LineChart',
                '#142F75',
                '#142F75',
                '["SEO & Website Optimization", "Meta Ads (FB & Instagram)", "Google Ads & Analytics", "TikTok Marketing & Marketplace"]'::jsonb,
                'Pilih Program',
                '/register?program=digital-marketing',
                80,
                TRUE
            )
            ON CONFLICT (slug) DO NOTHING;

            -- Tambahkan menu RBAC 'Program Unggulan' di workspace admin (idempotent)
            INSERT INTO menus (
                id, code, label, href, icon, workspace, group_name, badge, sort_order, is_external, is_active
            ) VALUES (
                '019b7a00-0000-7000-8000-000000000101',
                'programs',
                'Program Unggulan',
                '/admin/programs',
                'Layers',
                'admin',
                'MANAJEMEN KONTEN',
                NULL,
                25,
                FALSE,
                TRUE
            )
            ON CONFLICT (code) DO NOTHING;

            -- Petakan izin default ke peran admin sistem (jika peran sudah ada)
            INSERT INTO role_menu_permissions (role_id, menu_id, can_create, can_read, can_update, can_delete)
            SELECT r.id, m.id, v.can_create, v.can_read, v.can_update, v.can_delete
            FROM (VALUES
                ('super_admin',    TRUE, TRUE, TRUE, TRUE),
                ('admin',          TRUE, TRUE, TRUE, TRUE),
                ('content_editor', TRUE, TRUE, TRUE, TRUE),
                ('course_manager', TRUE, TRUE, TRUE, FALSE)
            ) AS v(role_code, can_create, can_read, can_update, can_delete)
            JOIN roles r ON r.code = v.role_code
            JOIN menus m ON m.code = 'programs'
            ON CONFLICT (role_id, menu_id) DO NOTHING;
            "#,
        )
        .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.execute_unprepared(
            r#"
            DELETE FROM role_menu_permissions
            WHERE menu_id IN (SELECT id FROM menus WHERE code = 'programs');
            DELETE FROM menus WHERE code = 'programs';
            DROP TABLE IF EXISTS featured_programs;
            "#,
        )
        .await?;
        Ok(())
    }
}
