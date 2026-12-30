use argon2::{
    Argon2, PasswordHash, PasswordHasher, PasswordVerifier,
    password_hash::{SaltString, rand_core::OsRng},
};
use axum::{
    extract::{FromRef, FromRequestParts},
    http::{header::AUTHORIZATION, request::Parts},
};
use axum_extra::extract::CookieJar;
use chrono::{Duration, Utc};
use jsonwebtoken::{DecodingKey, EncodingKey, Header, Validation, decode, encode};
use loco_rs::app::AppContext;
use sea_orm::{ConnectionTrait, DbBackend, Statement};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::{AppError, AppResult};

pub const ACCESS_COOKIE_NAME: &str = "genmatika_access_token";
pub const REFRESH_COOKIE_NAME: &str = "genmatika_refresh_token";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TokenKind {
    Access,
    Refresh,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub email: String,
    pub kind: TokenKind,
    pub exp: usize,
    pub iat: usize,
}

#[derive(Debug, Clone)]
pub struct JwtConfig {
    pub secret: String,
    pub access_ttl_seconds: i64,
    pub refresh_ttl_seconds: i64,
}

impl JwtConfig {
    pub fn from_ctx(ctx: &AppContext) -> Self {
        let (secret, access_ttl) = ctx
            .config
            .auth
            .as_ref()
            .and_then(|a| a.jwt.as_ref())
            .map(|j| (j.secret.clone(), j.expiration as i64))
            .unwrap_or_else(|| {
                (
                    std::env::var("JWT_SECRET")
                        .unwrap_or_else(|_| "genmatika-dev-jwt-secret-change-in-production-2026".to_string()),
                    900,
                )
            });

        Self {
            secret,
            access_ttl_seconds: access_ttl.max(300),
            refresh_ttl_seconds: 60 * 60 * 24 * 7,
        }
    }
}

pub fn hash_password(password: &str) -> AppResult<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|e| AppError::Internal(format!("password hash error: {e}")))
}

pub fn verify_password(password: &str, hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

pub fn create_token(
    user_id: Uuid,
    email: &str,
    kind: TokenKind,
    cfg: &JwtConfig,
) -> AppResult<String> {
    let now = Utc::now();
    let ttl = match kind {
        TokenKind::Access => cfg.access_ttl_seconds,
        TokenKind::Refresh => cfg.refresh_ttl_seconds,
    };
    let claims = Claims {
        sub: user_id.to_string(),
        email: email.to_string(),
        kind,
        iat: now.timestamp() as usize,
        exp: (now + Duration::seconds(ttl)).timestamp() as usize,
    };
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(cfg.secret.as_bytes()),
    )
    .map_err(|e| AppError::Internal(format!("jwt encode error: {e}")))
}

pub fn verify_token(token: &str, expected_kind: TokenKind, cfg: &JwtConfig) -> AppResult<Claims> {
    let decoded = decode::<Claims>(
        token,
        &DecodingKey::from_secret(cfg.secret.as_bytes()),
        &Validation::default(),
    )
    .map_err(|_| AppError::Unauthorized("Sesi autentikasi tidak valid atau telah kedaluwarsa".to_string()))?;

    if decoded.claims.kind != expected_kind {
        return Err(AppError::Unauthorized("Jenis token tidak valid".to_string()));
    }
    Ok(decoded.claims)
}

#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: Uuid,
    pub full_name: String,
    pub email: String,
    pub roles: Vec<String>,
    pub permissions: Vec<String>,
}

impl AuthUser {
    pub fn has_role(&self, code: &str) -> bool {
        self.roles.iter().any(|r| r == code)
    }

    pub fn has_any_role(&self, codes: &[&str]) -> bool {
        codes.iter().any(|code| self.has_role(code))
    }

    pub fn has_permission(&self, code: &str) -> bool {
        self.has_role("super_admin") || self.permissions.iter().any(|p| p == code)
    }
}

impl<S> FromRequestParts<S> for AuthUser
where
    AppContext: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let ctx = AppContext::from_ref(state);
        let cfg = JwtConfig::from_ctx(&ctx);

        // Extract JWT from Authorization Bearer header first; if missing or stale, fallback to HttpOnly cookie
        let bearer_token = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.strip_prefix("Bearer "))
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned);

        let jar = CookieJar::from_headers(&parts.headers);
        let cookie_token = jar
            .get(ACCESS_COOKIE_NAME)
            .map(|c| c.value().trim().to_string())
            .filter(|s| !s.is_empty());

        let claims = match (bearer_token.as_deref(), cookie_token.as_deref()) {
            (Some(bearer), Some(cookie)) if bearer != cookie => {
                verify_token(bearer, TokenKind::Access, &cfg)
                    .or_else(|_| verify_token(cookie, TokenKind::Access, &cfg))?
            }
            (Some(bearer), _) => verify_token(bearer, TokenKind::Access, &cfg)?,
            (None, Some(cookie)) => verify_token(cookie, TokenKind::Access, &cfg)?,
            (None, None) => {
                return Err(AppError::Unauthorized(
                    "Autentikasi diperlukan untuk mengakses endpoint ini".to_string(),
                ));
            }
        };
        let user_id = Uuid::parse_str(&claims.sub)
            .map_err(|_| AppError::Unauthorized("Token tidak valid".to_string()))?;

        // Fetch user status + active roles
        let user_row = ctx
            .db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id, full_name, email, status FROM users WHERE id = $1 AND deleted_at IS NULL",
                [user_id.into()],
            ))
            .await?
            .ok_or_else(|| AppError::Unauthorized("Akun pengguna tidak ditemukan".to_string()))?;

        let status: String = user_row.try_get("", "status")?;
        if status != "active" {
            return Err(AppError::Forbidden("Akun pengguna sedang tidak aktif".to_string()));
        }

        let full_name: String = user_row.try_get("", "full_name")?;
        let email: String = user_row.try_get("", "email")?;

        let role_rows = ctx
            .db
            .query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT r.code
                FROM roles r
                INNER JOIN user_roles ur ON ur.role_id = r.id
                WHERE ur.user_id = $1
                ORDER BY r.code
                "#,
                [user_id.into()],
            ))
            .await?;

        let mut roles = Vec::with_capacity(role_rows.len());
        for row in role_rows {
            roles.push(row.try_get::<String>("", "code")?);
        }

        let perm_rows = ctx
            .db
            .query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT DISTINCT p.code
                FROM permissions p
                INNER JOIN role_permissions rp ON rp.permission_id = p.id
                INNER JOIN user_roles ur ON ur.role_id = rp.role_id
                WHERE ur.user_id = $1
                ORDER BY p.code
                "#,
                [user_id.into()],
            ))
            .await?;

        let mut permissions = Vec::with_capacity(perm_rows.len());
        for row in perm_rows {
            permissions.push(row.try_get::<String>("", "code")?);
        }

        Ok(Self {
            user_id,
            full_name,
            email,
            roles,
            permissions,
        })
    }
}

/// Optional authenticated user extractor for public endpoints that enrich responses when signed in.
#[derive(Debug, Clone)]
pub struct OptionalAuthUser(pub Option<AuthUser>);

impl<S> FromRequestParts<S> for OptionalAuthUser
where
    AppContext: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let user = AuthUser::from_request_parts(parts, state).await.ok();
        Ok(Self(user))
    }
}
