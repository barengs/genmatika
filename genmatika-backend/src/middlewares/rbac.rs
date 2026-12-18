use sea_orm::DatabaseConnection;

use crate::{
    error::{AppError, AppResult},
    middlewares::AuthUser,
    services::rbac_service::{CrudAction, check_menu_permission},
};

pub fn require_any_role(user: &AuthUser, allowed: &[&str]) -> AppResult<()> {
    if user.has_role("super_admin") || user.has_any_role(allowed) {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "Anda tidak memiliki peran yang diperlukan untuk aksi ini".to_string(),
        ))
    }
}

pub fn require_permission(user: &AuthUser, permission_code: &str) -> AppResult<()> {
    if user.has_permission(permission_code) {
        Ok(())
    } else {
        Err(AppError::Forbidden(format!(
            "Izin '{permission_code}' diperlukan untuk aksi ini"
        )))
    }
}

pub async fn require_menu_permission(
    db: &DatabaseConnection,
    user: &AuthUser,
    menu_code: &str,
    action: CrudAction,
) -> AppResult<()> {
    if check_menu_permission(db, user, menu_code, action).await? {
        Ok(())
    } else {
        let label = match action {
            CrudAction::Create => "membuat data",
            CrudAction::Read => "melihat menu",
            CrudAction::Update => "mengubah data",
            CrudAction::Delete => "menghapus data",
        };
        Err(AppError::Forbidden(format!(
            "Anda tidak memiliki izin untuk {label} pada modul ini"
        )))
    }
}
