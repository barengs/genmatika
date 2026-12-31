use std::path::Path;

use async_trait::async_trait;
use axum::Router as AxumRouter;
use loco_rs::{
    Result,
    app::{AppContext, Hooks},
    bgworker::Queue,
    boot::{BootResult, StartMode, create_app},
    config::Config,
    controller::AppRoutes,
    environment::Environment,
    task::Tasks,
};
use migration::Migrator;
use utoipa::OpenApi;
use utoipa_swagger_ui::SwaggerUi;

use crate::{controllers, openapi::ApiDoc, services::seed_service, tasks};

pub struct App;

#[async_trait]
impl Hooks for App {
    fn app_name() -> &'static str {
        "genmatika-backend"
    }

    fn app_version() -> String {
        format!("v{}", env!("CARGO_PKG_VERSION"))
    }

    async fn boot(mode: StartMode, environment: &Environment, config: Config) -> Result<BootResult> {
        create_app::<Self, Migrator>(mode, environment, config).await
    }

    fn routes(_ctx: &AppContext) -> AppRoutes {
        AppRoutes::with_default_routes()
            .add_route(controllers::health::routes())
            .add_route(controllers::ai::routes())
            .add_route(controllers::auth::routes())
            .add_route(controllers::schools::routes())
            .add_route(controllers::users::routes())
            .add_route(controllers::rbac::routes())
            .add_route(controllers::dashboard::routes())
            .add_route(controllers::news::routes())
            .add_route(controllers::programs::routes())
            .add_route(controllers::learning::routes())
            .add_route(controllers::exam::routes())
            .add_route(controllers::certificates::routes())
            .add_route(controllers::career::routes())
            .add_route(controllers::inspire::routes())
            .add_route(controllers::exam_ws::routes())
    }

    async fn after_routes(router: AxumRouter, _ctx: &AppContext) -> Result<AxumRouter> {
        let swagger = SwaggerUi::new("/swagger-ui")
            .url("/api-docs/openapi.json", ApiDoc::openapi());
        Ok(router.merge(swagger))
    }

    async fn before_run(app_context: &AppContext) -> Result<()> {
        if app_context.environment == Environment::Development {
            seed_service::seed_demo_data(&app_context.db)
                .await
                .map_err(|e| loco_rs::Error::Message(e.to_string()))?;
        }
        Ok(())
    }

    async fn connect_workers(ctx: &AppContext, queue: &Queue) -> Result<()> {
        queue
            .register(crate::workers::ai_essay_grader_worker::AiEssayGraderWorker {
                db: ctx.db.clone(),
            })
            .await?;
        Ok(())
    }

    fn register_tasks(tasks: &mut Tasks) {
        tasks.register(tasks::seed_data::SeedData);
    }

    async fn truncate(_ctx: &AppContext) -> Result<()> {
        Ok(())
    }

    async fn seed(ctx: &AppContext, _path: &Path) -> Result<()> {
        seed_service::seed_demo_data(&ctx.db)
            .await
            .map_err(|e| loco_rs::Error::Message(e.to_string()))?;
        Ok(())
    }
}
