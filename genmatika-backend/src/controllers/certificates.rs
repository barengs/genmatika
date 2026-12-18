use axum::{
    Json,
    body::Body,
    extract::{Path, Query, State},
    http::{HeaderValue, StatusCode, header},
    response::Response,
    routing::{get, post},
};
use loco_rs::{app::AppContext, controller::Routes};
use serde::Deserialize;
use uuid::Uuid;

use crate::{
    dto::{ApiResponse, TableQuery},
    error::AppResult,
    middlewares::AuthUser,
    services::certificate_service::{
        self, CertificateDto, IssueCertificateRequest, PublicCertificateVerificationDto,
    },
};

#[derive(Debug, Deserialize)]
pub struct CertificateListQuery {
    #[serde(flatten)]
    pub table: TableQuery,
    #[serde(default)]
    pub all: Option<bool>,
}

fn pdf_response(file_name: &str, bytes: Vec<u8>) -> Response {
    let disposition = format!("attachment; filename=\"{file_name}\"");
    let mut response = Response::new(Body::from(bytes));
    *response.status_mut() = StatusCode::OK;
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/pdf"),
    );
    if let Ok(value) = HeaderValue::from_str(&disposition) {
        headers.insert(header::CONTENT_DISPOSITION, value);
    }
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

fn svg_response(svg: String) -> Response {
    let mut response = Response::new(Body::from(svg));
    *response.status_mut() = StatusCode::OK;
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("image/svg+xml; charset=utf-8"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

#[utoipa::path(
    get,
    path = "/api/v1/certificates",
    tag = "Certificates",
    security(("bearer_auth" = [])),
    responses((status = 200, description = "Daftar e-sertifikat milik pengguna / seluruh sertifikat untuk pengelola", body = ApiResponse<Vec<CertificateDto>>))
)]
pub async fn list_certificates(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Query(query): Query<CertificateListQuery>,
) -> AppResult<Json<ApiResponse<Vec<CertificateDto>>>> {
    let (items, meta) = certificate_service::list_certificates(
        &ctx.db,
        &auth,
        &query.table,
        query.all.unwrap_or(false),
    )
    .await?;
    Ok(Json(ApiResponse::paginated(
        "Daftar sertifikat berhasil dimuat",
        items,
        meta,
    )))
}

#[utoipa::path(
    post,
    path = "/api/v1/certificates/issue",
    tag = "Certificates",
    security(("bearer_auth" = [])),
    request_body = IssueCertificateRequest,
    responses((status = 201, description = "Sertifikat diterbitkan manual oleh pengelola", body = ApiResponse<CertificateDto>))
)]
pub async fn issue_certificate(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Json(req): Json<IssueCertificateRequest>,
) -> AppResult<(StatusCode, Json<ApiResponse<CertificateDto>>)> {
    let cert = certificate_service::issue_manual(&ctx.db, &auth, req).await?;
    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::ok("Sertifikat berhasil diterbitkan", cert)),
    ))
}

#[utoipa::path(
    get,
    path = "/api/v1/certificates/{id}",
    tag = "Certificates",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sertifikat")),
    responses((status = 200, description = "Detail sertifikat", body = ApiResponse<CertificateDto>))
)]
pub async fn get_certificate(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<CertificateDto>>> {
    let cert = certificate_service::get_certificate_for_viewer(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("Detail sertifikat berhasil dimuat", cert)))
}

#[utoipa::path(
    get,
    path = "/api/v1/certificates/{id}/pdf",
    tag = "Certificates",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sertifikat")),
    responses((status = 200, description = "Unduhan berkas PDF sertifikat"))
)]
pub async fn download_certificate_pdf(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Response> {
    let (file_name, bytes) =
        certificate_service::certificate_pdf_for_viewer(&ctx.db, &auth, id).await?;
    Ok(pdf_response(&file_name, bytes))
}

#[utoipa::path(
    post,
    path = "/api/v1/certificates/{id}/revoke",
    tag = "Certificates",
    security(("bearer_auth" = [])),
    params(("id" = Uuid, Path, description = "ID Sertifikat")),
    responses((status = 200, description = "Sertifikat dicabut (revoked)", body = ApiResponse<CertificateDto>))
)]
pub async fn revoke_certificate(
    State(ctx): State<AppContext>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ApiResponse<CertificateDto>>> {
    let cert = certificate_service::revoke_certificate(&ctx.db, &auth, id).await?;
    Ok(Json(ApiResponse::ok("Sertifikat berhasil dicabut", cert)))
}

/// Public verification endpoint — no authentication required.
#[utoipa::path(
    get,
    path = "/api/v1/public/certificates/verify/{code}",
    tag = "Certificates",
    params(("code" = String, Path, description = "Kode verifikasi sertifikat")),
    responses((status = 200, description = "Status keaslian sertifikat publik", body = ApiResponse<PublicCertificateVerificationDto>))
)]
pub async fn verify_certificate_public(
    State(ctx): State<AppContext>,
    Path(code): Path<String>,
) -> AppResult<Json<ApiResponse<PublicCertificateVerificationDto>>> {
    let data = certificate_service::verify_public(&ctx.db, &code).await?;
    let msg = if data.valid {
        "Sertifikat valid dan terverifikasi"
    } else {
        "Sertifikat telah dicabut"
    };
    Ok(Json(ApiResponse::ok(msg, data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/public/certificates/verify/{code}/pdf",
    tag = "Certificates",
    params(("code" = String, Path, description = "Kode verifikasi sertifikat")),
    responses((status = 200, description = "Berkas PDF sertifikat berdasarkan kode verifikasi"))
)]
pub async fn download_certificate_pdf_public(
    State(ctx): State<AppContext>,
    Path(code): Path<String>,
) -> AppResult<Response> {
    let (file_name, bytes) = certificate_service::certificate_pdf_by_code(&ctx.db, &code).await?;
    Ok(pdf_response(&file_name, bytes))
}

#[utoipa::path(
    get,
    path = "/api/v1/public/certificates/verify/{code}/qr.svg",
    tag = "Certificates",
    params(("code" = String, Path, description = "Kode verifikasi sertifikat")),
    responses((status = 200, description = "QR Code SVG menuju halaman verifikasi publik"))
)]
pub async fn certificate_qr_public(
    State(ctx): State<AppContext>,
    Path(code): Path<String>,
) -> AppResult<Response> {
    let svg = certificate_service::certificate_qr_svg_by_code(&ctx.db, &code).await?;
    Ok(svg_response(svg))
}

pub fn routes() -> Routes {
    Routes::new()
        .prefix("/api/v1")
        .add("/certificates", get(list_certificates))
        .add("/certificates/issue", post(issue_certificate))
        .add("/certificates/{id}", get(get_certificate))
        .add("/certificates/{id}/pdf", get(download_certificate_pdf))
        .add("/certificates/{id}/revoke", post(revoke_certificate))
        .add(
            "/public/certificates/verify/{code}",
            get(verify_certificate_public),
        )
        .add(
            "/public/certificates/verify/{code}/pdf",
            get(download_certificate_pdf_public),
        )
        .add(
            "/public/certificates/verify/{code}/qr.svg",
            get(certificate_qr_public),
        )
}
