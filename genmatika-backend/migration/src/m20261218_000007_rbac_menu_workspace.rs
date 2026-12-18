use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();

        db.execute_unprepared(
            r#"
            ALTER TABLE menus
                ADD COLUMN IF NOT EXISTS workspace VARCHAR(24) NOT NULL DEFAULT 'admin';

            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = 'menus_workspace_check'
                ) THEN
                    ALTER TABLE menus
                        ADD CONSTRAINT menus_workspace_check
                        CHECK (workspace IN ('portal', 'school', 'admin'));
                END IF;
            END $$;

            CREATE INDEX IF NOT EXISTS idx_menus_workspace_active
                ON menus(workspace, is_active, sort_order);

            -- Migrasi rute menu bawaan v1 ke struktur 3 workspace (admin / school / portal)
            UPDATE menus SET workspace = 'portal', href = '/portal', label = 'Beranda', group_name = 'BELAJAR'
            WHERE code = 'dashboard' AND href = '/dashboard';

            UPDATE menus SET workspace = 'portal', group_name = 'EKSPLORASI', label = 'Beranda Publik'
            WHERE code = 'landing' AND href = '/';

            UPDATE menus SET workspace = 'admin', href = '/admin/news', label = 'CMS Berita & Agenda', group_name = 'MANAJEMEN KONTEN', badge = 'CMS'
            WHERE code = 'news' AND href = '/news';

            UPDATE menus SET workspace = 'admin', href = '/admin/learning', label = 'Studio Kurikulum', group_name = 'MANAJEMEN KONTEN'
            WHERE code = 'learning' AND href = '/learning';

            UPDATE menus SET workspace = 'admin', href = '/admin/exam', label = 'Manajemen CBT', group_name = 'EVALUASI & TALENTA'
            WHERE code = 'exam' AND href = '/exam';

            UPDATE menus SET workspace = 'admin', href = '/admin/certificates', label = 'E-Sertifikat', group_name = 'EVALUASI & TALENTA'
            WHERE code = 'certificates' AND href = '/certificates';

            UPDATE menus SET workspace = 'admin', href = '/admin/career', label = 'Karier & Mitra', group_name = 'EVALUASI & TALENTA'
            WHERE code = 'career' AND href = '/career';

            UPDATE menus SET workspace = 'admin', href = '/admin/inspire', label = 'Moderasi Inspire', group_name = 'MANAJEMEN KONTEN'
            WHERE code = 'inspire' AND href = '/inspire';

            UPDATE menus SET workspace = 'admin', href = '/admin/ai', label = 'Tata Kelola AI', group_name = 'SISTEM & AI'
            WHERE code = 'ai' AND href = '/ai';

            UPDATE menus SET workspace = 'admin', href = '/admin/schools', label = 'Sekolah Mitra', group_name = 'ORGANISASI & RBAC'
            WHERE code = 'schools' AND href = '/schools';

            UPDATE menus SET workspace = 'admin', href = '/admin/users', label = 'Pengguna & Peran', group_name = 'ORGANISASI & RBAC'
            WHERE code = 'users' AND href = '/users';

            UPDATE menus SET workspace = 'admin', href = '/admin/rbac', label = 'Matrix Role & Menu', group_name = 'ORGANISASI & RBAC'
            WHERE code = 'rbac' AND href = '/rbac';

            UPDATE menus SET workspace = 'admin', group_name = 'SISTEM & AI'
            WHERE code = 'swagger';

            -- Bersihkan mapping lama agar peran peserta/sekolah hanya terpetakan ke workspace-nya
            DELETE FROM role_menu_permissions rmp
            USING roles r, menus m
            WHERE rmp.role_id = r.id
              AND rmp.menu_id = m.id
              AND r.code IN ('student', 'alumni', 'recruiter')
              AND m.workspace = 'admin';

            DELETE FROM role_menu_permissions rmp
            USING roles r, menus m
            WHERE rmp.role_id = r.id
              AND rmp.menu_id = m.id
              AND r.code IN ('school_admin', 'mentor')
              AND m.workspace = 'admin';
            "#,
        )
        .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.execute_unprepared(
            r#"
            DROP INDEX IF EXISTS idx_menus_workspace_active;
            ALTER TABLE menus DROP CONSTRAINT IF EXISTS menus_workspace_check;
            ALTER TABLE menus DROP COLUMN IF EXISTS workspace;
            "#,
        )
        .await?;
        Ok(())
    }
}
