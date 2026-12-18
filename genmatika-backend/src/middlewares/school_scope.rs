use axum::{
    extract::{FromRef, FromRequestParts},
    http::request::Parts,
};
use loco_rs::app::AppContext;
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    middlewares::AuthUser,
};

/// Single-Tenant Multi-School Isolation Extractor (Anti-IDOR).
/// - `super_admin` and `admin` operate with `Global` visibility.
/// - `school_admin`, `mentor`, and `student` are strictly scoped to their `school_members` rows.
#[derive(Debug, Clone)]
pub enum SchoolScope {
    Global,
    Scoped(Vec<Uuid>),
}

impl SchoolScope {
    pub fn is_global(&self) -> bool {
        matches!(self, Self::Global)
    }

    pub fn allowed_school_ids(&self) -> Option<&[Uuid]> {
        match self {
            Self::Global => None,
            Self::Scoped(ids) => Some(ids.as_slice()),
        }
    }

    /// Ensures the authenticated actor is authorized to access the target `school_id`.
    /// Returns `403 Forbidden` (`FORBIDDEN_SCHOOL_SCOPE`) on any cross-school access attempt.
    pub fn ensure_school_access(&self, target_school_id: Uuid) -> AppResult<()> {
        match self {
            Self::Global => Ok(()),
            Self::Scoped(ids) if ids.contains(&target_school_id) => Ok(()),
            Self::Scoped(_) => Err(AppError::ForbiddenSchoolScope(
                "Akses ditolak: Anda tidak memiliki cakupan akses ke sekolah ini".to_string(),
            )),
        }
    }
}

impl<S> FromRequestParts<S> for SchoolScope
where
    AppContext: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let user = AuthUser::from_request_parts(parts, state).await?;
        if user.has_any_role(&["super_admin", "admin"]) {
            return Ok(Self::Global);
        }

        let ctx = AppContext::from_ref(state);
        let rows = ctx
            .db
            .query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT school_id
                FROM school_members
                WHERE user_id = $1 AND status = 'active'
                "#,
                [user.user_id.into()],
            ))
            .await?;

        let mut ids = Vec::with_capacity(rows.len());
        for row in rows {
            ids.push(row.try_get::<Uuid>("", "school_id")?);
        }
        Ok(Self::Scoped(ids))
    }
}
