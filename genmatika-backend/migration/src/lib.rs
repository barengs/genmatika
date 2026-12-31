pub use sea_orm_migration::prelude::*;

mod m20261218_000001_foundation;
mod m20261218_000002_phase1_news_lms;
mod m20261218_000003_phase2_exam_certificates;
mod m20261218_000004_phase3_career_inspire;
mod m20261218_000005_ai_engine;
mod m20261218_000006_rbac_menus;
mod m20261218_000007_rbac_menu_workspace;
mod m20261231_000008_featured_programs;

pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![
            Box::new(m20261218_000001_foundation::Migration),
            Box::new(m20261218_000002_phase1_news_lms::Migration),
            Box::new(m20261218_000003_phase2_exam_certificates::Migration),
            Box::new(m20261218_000004_phase3_career_inspire::Migration),
            Box::new(m20261218_000005_ai_engine::Migration),
            Box::new(m20261218_000006_rbac_menus::Migration),
            Box::new(m20261218_000007_rbac_menu_workspace::Migration),
            Box::new(m20261231_000008_featured_programs::Migration),
        ]
    }
}
