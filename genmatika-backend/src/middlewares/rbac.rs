use crate::{
    error::{AppError, AppResult},
    middlewares::AuthUser,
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
