use loco_rs::prelude::*;

use crate::services::seed_service;

pub struct SeedData;

#[async_trait]
impl Task for SeedData {
    fn task(&self) -> TaskInfo {
        TaskInfo {
            name: "seed_data".to_string(),
            detail: "Seed core RBAC roles, permissions, and GENMATIKA demo data".to_string(),
        }
    }

    async fn run(&self, app_context: &AppContext, _vars: &task::Vars) -> Result<()> {
        seed_service::seed_demo_data(&app_context.db)
            .await
            .map_err(|e| Error::Message(e.to_string()))?;
        println!("GENMATIKA demo data seeded successfully.");
        Ok(())
    }
}
