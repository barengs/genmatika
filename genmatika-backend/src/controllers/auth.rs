use axum::{
    Json,
    extract::State,
    http::StatusCode,
    routing::{get, post},
};
use axum_extra::extract::{
    CookieJar,
    cookie::{Cookie, SameSite},
};
use loco_rs::{app::AppContext, controller::Routes};
use time::Duration;

use crate::{
    dto::ApiResponse,
    error::{AppError, AppResult},
    middlewares::{
        AuthUser, JwtConfig,
        auth::{ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME},
    },
    services::auth_service::{
        self, AuthPayload, ConsentRecordDto, ConsentRequest, LoginRequest, RegisterRequest,
        UserProfileDto,
    },
};

fn attach_auth_cookies(jar: CookieJar, payload: &AuthPayload, cfg: &JwtConfig) -> CookieJar {
    let access_cookie = Cookie::build((ACCESS_COOKIE_NAME, payload.access_token.clone()))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .max_age(Duration::seconds(cfg.access_ttl_seconds))
        .build();

    let refresh_cookie = Cookie::build((REFRESH_COOKIE_NAME, payload.refresh_token.clone()))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .max_age(Duration::seconds(cfg.refresh_ttl_seconds))
        .build();

    jar.add(access_cookie).add(refresh_cookie)
}

#[utoipa::path(
    post,
    path = "/api/v1/auth/register",
    tag = "Auth",
    request_body = RegisterRequest,
    responses(
        (status = 201, description = "Registrasi berhasil", body = ApiResponse<AuthPayload>),
        (status = 422, description = "Validasi gagal")
    )
)]
pub async fn register(
    State(ctx): State<AppContext>,
    jar: CookieJar,
    Json(req): Json<RegisterRequest>,
) -> AppResult<(StatusCode, CookieJar, Json<ApiResponse<AuthPayload>>)> {
    let jwt_cfg = JwtConfig::from_ctx(&ctx);
    let payload = auth_service::register(&ctx.db, &jwt_cfg, req).await?;
    let jar = attach_auth_cookies(jar, &payload, &jwt_cfg);
    Ok((
        StatusCode::CREATED,
        jar,
        Json(ApiResponse::ok("Registrasi akun GENMATIKA berhasil", payload)),
    ))
}

#[utoipa::path(
    post,
    path = "/api/v1/auth/login",
    tag = "Auth",
    request_body = LoginRequest,
    responses(
        (status = 200, description = "Login berhasil", body = ApiResponse<AuthPayload>),
        (status = 401, description = "Kredensial tidak valid")
    )
)]
pub async fn login(
    State(ctx): State<AppContext>,
    jar: CookieJar,
    Json(req): Json<LoginRequest>,
) -> AppResult<(CookieJar, Json<ApiResponse<AuthPayload>>)> {
    let jwt_cfg = JwtConfig::from_ctx(&ctx);
    let payload = auth_service::login(&ctx.db, &jwt_cfg, req).await?;
    let jar = attach_auth_cookies(jar, &payload, &jwt_cfg);
    Ok((jar, Json(ApiResponse::ok("Login berhasil", payload))))
}

#[utoipa::path(
    post,
    path = "/api/v1/auth/refresh",
    tag = "Auth",
    responses(
        (status = 200, description = "Token berhasil diperbarui", body = ApiResponse<AuthPayload>),
        (status = 401, description = "Refresh token tidak valid")
    )
)]
pub async fn refresh(
    State(ctx): State<AppContext>,
    jar: CookieJar,
) -> AppResult<(CookieJar, Json<ApiResponse<AuthPayload>>)> {
    let refresh_token = jar
        .get(REFRESH_COOKIE_NAME)
        .map(|c| c.value().to_string())
        .ok_or_else(|| AppError::Unauthorized("Refresh token tidak ditemukan".to_string()))?;

    let jwt_cfg = JwtConfig::from_ctx(&ctx);
    let payload = auth_service::refresh_tokens(&ctx.db, &jwt_cfg, &refresh_token).await?;
    let jar = attach_auth_cookies(jar, &payload, &jwt_cfg);
    Ok((jar, Json(ApiResponse::ok("Token sesi diperbarui", payload))))
}

#[utoipa::path(
    post,
    path = "/api/v1/auth/logout",
    tag = "Auth",
    responses(
        (status = 200, description = "Logout berhasil")
    )
)]
pub async fn logout(jar: CookieJar) -> (CookieJar, Json<ApiResponse<serde_json::Value>>) {
    let clear_access = Cookie::build((ACCESS_COOKIE_NAME, ""))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .max_age(Duration::seconds(0))
        .build();
    let clear_refresh = Cookie::build((REFRESH_COOKIE_NAME, ""))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .max_age(Duration::seconds(0))
        .build();

    let jar = jar.add(clear_access).add(clear_refresh);
    (
        jar,
        Json(ApiResponse::ok("Berhasil keluar dari sesi", serde_json::json!({ "logged_out": true }))),
    )
}

#[utoipa::path(
    get,
    path = "/api/v1/auth/me",
    tag = "Auth",
    security(("bearer_auth" = [])),
    responses(
        (status = 200, description = "Profil pengguna saat ini", body = ApiResponse<UserProfileDto>),
        (status = 401, description = "Tidak terautentikasi")
    )
)]
pub async fn me(
    State(ctx): State<AppContext>,
    auth: AuthUser,
) -> AppResult<Json<ApiResponse<UserProfileDto>>> {
    let profile = auth_service::build_user_profile(&ctx.db, auth.user_id).await?;
    Ok(Json(ApiResponse::ok("Profil pengguna berhasil dimuat", profile)))
}

#[utoipa::path(
    post,
    path = "/api/v1/users/me/consents",
    tag = "Auth",
    security(("bearer_auth" = [])),
    request_body = ConsentRequest,
    responses(
        (status = 201, description = "Persetujuan UU PDP tercatat", body = ApiResponse<ConsentRecordDto>)
    )
)]
pub async fn record_consent(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<ConsentRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<ConsentRecordDto>>)> {
    let record = auth_service::record_consent(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Persetujuan privasi berhasil dicatat", record)),
    ))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/auth/register", post(register))
        .add("/auth/login", post(login))
        .add("/auth/refresh", post(refresh))
        .add("/auth/logout", post(logout))
        .add("/auth/me", get(me))
        .add("/users/me/consents", post(record_consent))
}
