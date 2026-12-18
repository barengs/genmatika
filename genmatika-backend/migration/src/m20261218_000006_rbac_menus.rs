use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();

        db.execute_unprepared(
            r#"
            CREATE TABLE IF NOT EXISTS menus (
                id UUID PRIMARY KEY,
                code VARCHAR(64) NOT NULL UNIQUE,
                label VARCHAR(120) NOT NULL,
                href VARCHAR(255) NOT NULL,
                icon VARCHAR(64) NOT NULL DEFAULT 'Circle',
                group_name VARCHAR(64) NOT NULL DEFAULT 'MENU UTAMA',
                badge VARCHAR(32),
                parent_id UUID REFERENCES menus(id) ON DELETE SET NULL,
                sort_order INT NOT NULL DEFAULT 0,
                is_external BOOLEAN NOT NULL DEFAULT FALSE,
                is_active BOOLEAN NOT NULL DEFAULT TRUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_menus_sort_order ON menus(sort_order, label);
            CREATE INDEX IF NOT EXISTS idx_menus_group_active ON menus(group_name, is_active);

            CREATE TABLE IF NOT EXISTS role_menu_permissions (
                role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
                menu_id UUID NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
                can_create BOOLEAN NOT NULL DEFAULT FALSE,
                can_read BOOLEAN NOT NULL DEFAULT FALSE,
                can_update BOOLEAN NOT NULL DEFAULT FALSE,
                can_delete BOOLEAN NOT NULL DEFAULT FALSE,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                PRIMARY KEY (role_id, menu_id)
            );

            CREATE INDEX IF NOT EXISTS idx_role_menu_permissions_role ON role_menu_permissions(role_id);
            CREATE INDEX IF NOT EXISTS idx_role_menu_permissions_menu ON role_menu_permissions(menu_id);
            "#,
        )
        .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.execute_unprepared(
            r#"
            DROP TABLE IF EXISTS role_menu_permissions;
            DROP TABLE IF EXISTS menus;
            "#,
        )
        .await?;
        Ok(())
    }
}
