use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, TransactionTrait};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

use crate::{
    error::{AppError, AppResult},
    middlewares::{
        AuthUser, JwtConfig, TokenKind, create_token, hash_password, verify_password, verify_token,
    },
};

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct RegisterRequest {
    #[validate(length(min = 2, max = 180))]
    pub full_name: String,
    #[validate(email)]
    pub email: String,
    #[validate(length(min = 8, max = 128))]
    pub password: String,
    pub phone: Option<String>,
    pub role: Option<String>,
    /// Wajib menyetujui kebijakan privasi UU PDP
    pub accept_privacy_policy: bool,
    pub guardian_name: Option<String>,
    pub guardian_contact: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct LoginRequest {
    #[validate(email)]
    pub email: String,
    #[validate(length(min = 1))]
    pub password: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ConsentRequest {
    pub consent_type: String,
    pub policy_version: Option<String>,
    pub is_granted: bool,
    pub guardian_name: Option<String>,
    pub guardian_contact: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct UserProfileDto {
    pub id: Uuid,
    pub full_name: String,
    pub email: String,
    pub phone: Option<String>,
    pub status: String,
    pub roles: Vec<String>,
    pub permissions: Vec<String>,
    pub school_ids: Vec<Uuid>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AuthPayload {
    pub access_token: String,
    pub refresh_token: String,
    pub token_type: String,
    pub expires_in: i64,
    pub user: UserProfileDto,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ConsentRecordDto {
    pub id: Uuid,
    pub consent_type: String,
    pub policy_version: String,
    pub is_granted: bool,
    pub granted_at: DateTime<Utc>,
}

pub async fn build_user_profile(db: &DatabaseConnection, user_id: Uuid) -> AppResult<UserProfileDto> {
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, full_name, email, phone, status FROM users WHERE id = $1 AND deleted_at IS NULL",
            [user_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Pengguna tidak ditemukan".to_string()))?;

    let role_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT r.code FROM roles r INNER JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = $1 ORDER BY r.code",
            [user_id.into()],
        ))
        .await?;
    let mut roles = Vec::with_capacity(role_rows.len());
    for r in role_rows {
        roles.push(r.try_get::<String>("", "code")?);
    }

    let perm_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT DISTINCT p.code FROM permissions p
            INNER JOIN role_permissions rp ON rp.permission_id = p.id
            INNER JOIN user_roles ur ON ur.role_id = rp.role_id
            WHERE ur.user_id = $1 ORDER BY p.code
            "#,
            [user_id.into()],
        ))
        .await?;
    let mut permissions = Vec::with_capacity(perm_rows.len());
    for p in perm_rows {
        permissions.push(p.try_get::<String>("", "code")?);
    }

    let school_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT school_id FROM school_members WHERE user_id = $1 AND status = 'active'",
            [user_id.into()],
        ))
        .await?;
    let mut school_ids = Vec::with_capacity(school_rows.len());
    for s in school_rows {
        school_ids.push(s.try_get::<Uuid>("", "school_id")?);
    }

    Ok(UserProfileDto {
        id: row.try_get("", "id")?,
        full_name: row.try_get("", "full_name")?,
        email: row.try_get("", "email")?,
        phone: row.try_get("", "phone")?,
        status: row.try_get("", "status")?,
        roles,
        permissions,
        school_ids,
    })
}

pub async fn register(
    db: &DatabaseConnection,
    jwt_cfg: &JwtConfig,
    req: RegisterRequest,
) -> AppResult<AuthPayload> {
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data pendaftaran tidak valid: {e}")))?;

    if !req.accept_privacy_policy {
        return Err(AppError::Validation(
            "Persetujuan Kebijakan Privasi (UU PDP) wajib dicentang".to_string(),
        ));
    }

    let normalized_email = req.email.trim().to_lowercase();
    let password_hash = hash_password(&req.password)?;
    let user_id = Uuid::now_v7();

    // Only safe self-registration roles allowed publicly
    let requested_role = match req.role.as_deref() {
        Some("alumni") => "alumni",
        _ => "student",
    };

    let txn = db.begin().await?;
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO users (id, full_name, email, password_hash, phone, status)
        VALUES ($1, $2, $3, $4, $5, 'active')
        "#,
        [
            user_id.into(),
            req.full_name.trim().into(),
            normalized_email.clone().into(),
            password_hash.into(),
            req.phone.into(),
        ],
    ))
    .await?;

    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO user_roles (user_id, role_id)
        SELECT $1, id FROM roles WHERE code = $2
        "#,
        [user_id.into(), requested_role.into()],
    ))
    .await?;

    // Record UU PDP privacy consent
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO user_consents (id, user_id, consent_type, policy_version, is_granted, guardian_name, guardian_contact)
        VALUES ($1, $2, 'privacy_policy', 'v2.1', TRUE, $3, $4)
        "#,
        [
            Uuid::now_v7().into(),
            user_id.into(),
            req.guardian_name.into(),
            req.guardian_contact.into(),
        ],
    ))
    .await?;

    txn.commit().await?;

    let user = build_user_profile(db, user_id).await?;
    let access_token = create_token(user.id, &user.email, TokenKind::Access, jwt_cfg)?;
    let refresh_token = create_token(user.id, &user.email, TokenKind::Refresh, jwt_cfg)?;

    Ok(AuthPayload {
        access_token,
        refresh_token,
        token_type: "Bearer".to_string(),
        expires_in: jwt_cfg.access_ttl_seconds,
        user,
    })
}

pub async fn login(
    db: &DatabaseConnection,
    jwt_cfg: &JwtConfig,
    req: LoginRequest,
) -> AppResult<AuthPayload> {
    req.validate()
        .map_err(|e| AppError::Validation(format!("Format email atau kata sandi tidak valid: {e}")))?;

    let normalized_email = req.email.trim().to_lowercase();
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, password_hash, status FROM users WHERE email = $1 AND deleted_at IS NULL",
            [normalized_email.into()],
        ))
        .await?
        .ok_or_else(|| AppError::Unauthorized("Email atau kata sandi salah".to_string()))?;

    let status: String = row.try_get("", "status")?;
    if status != "active" {
        return Err(AppError::Forbidden("Akun Anda sedang dinonaktifkan".to_string()));
    }

    let hash: Option<String> = row.try_get("", "password_hash")?;
    let Some(hash_str) = hash else {
        return Err(AppError::Unauthorized(
            "Akun ini menggunakan login OAuth. Silakan masuk melalui Google.".to_string(),
        ));
    };

    if !verify_password(&req.password, &hash_str) {
        return Err(AppError::Unauthorized("Email atau kata sandi salah".to_string()));
    }

    let user_id: Uuid = row.try_get("", "id")?;
    let user = build_user_profile(db, user_id).await?;
    let access_token = create_token(user.id, &user.email, TokenKind::Access, jwt_cfg)?;
    let refresh_token = create_token(user.id, &user.email, TokenKind::Refresh, jwt_cfg)?;

    Ok(AuthPayload {
        access_token,
        refresh_token,
        token_type: "Bearer".to_string(),
        expires_in: jwt_cfg.access_ttl_seconds,
        user,
    })
}

pub async fn refresh_tokens(
    db: &DatabaseConnection,
    jwt_cfg: &JwtConfig,
    refresh_token: &str,
) -> AppResult<AuthPayload> {
    let claims = verify_token(refresh_token, TokenKind::Refresh, jwt_cfg)?;
    let user_id = Uuid::parse_str(&claims.sub)
        .map_err(|_| AppError::Unauthorized("Refresh token tidak valid".to_string()))?;
    let user = build_user_profile(db, user_id).await?;
    if user.status != "active" {
        return Err(AppError::Forbidden(
            "Akun Anda sedang dinonaktifkan".to_string(),
        ));
    }
    let access_token = create_token(user.id, &user.email, TokenKind::Access, jwt_cfg)?;
    let new_refresh = create_token(user.id, &user.email, TokenKind::Refresh, jwt_cfg)?;

    Ok(AuthPayload {
        access_token,
        refresh_token: new_refresh,
        token_type: "Bearer".to_string(),
        expires_in: jwt_cfg.access_ttl_seconds,
        user,
    })
}

pub async fn record_consent(
    db: &DatabaseConnection,
    user: &AuthUser,
    req: ConsentRequest,
) -> AppResult<ConsentRecordDto> {
    let allowed_types = [
        "privacy_policy",
        "parental_consent",
        "alumni_public_showcase",
        "ai_processing",
    ];
    if !allowed_types.contains(&req.consent_type.as_str()) {
        return Err(AppError::Validation("Jenis persetujuan (consent_type) tidak valid".to_string()));
    }

    let id = Uuid::now_v7();
    let version = req.policy_version.unwrap_or_else(|| "v2.1".to_string());
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO user_consents (id, user_id, consent_type, policy_version, is_granted, guardian_name, guardian_contact)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING id, consent_type, policy_version, is_granted, granted_at
            "#,
            [
                id.into(),
                user.user_id.into(),
                req.consent_type.into(),
                version.into(),
                req.is_granted.into(),
                req.guardian_name.into(),
                req.guardian_contact.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal menyimpan persetujuan".to_string()))?;

    Ok(ConsentRecordDto {
        id: row.try_get("", "id")?,
        consent_type: row.try_get("", "consent_type")?,
        policy_version: row.try_get("", "policy_version")?,
        is_granted: row.try_get("", "is_granted")?,
        granted_at: row.try_get("", "granted_at")?,
    })
}
