use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, TransactionTrait};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    middlewares::AuthUser,
};

pub const SYSTEM_ROLE_CODES: &[&str] = &[
    "super_admin",
    "admin",
    "content_editor",
    "course_manager",
    "exam_manager",
    "career_advisor",
    "school_admin",
    "mentor",
    "student",
    "alumni",
    "recruiter",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CrudAction {
    Create,
    Read,
    Update,
    Delete,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct RbacRoleDto {
    pub id: Uuid,
    pub code: String,
    pub name: String,
    pub description: String,
    pub is_system: bool,
    pub user_count: i64,
    pub menu_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct RbacMenuDto {
    pub id: Uuid,
    pub code: String,
    pub label: String,
    pub href: String,
    pub icon: String,
    pub group_name: String,
    pub badge: Option<String>,
    pub parent_id: Option<Uuid>,
    pub sort_order: i32,
    pub is_external: bool,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct RoleMenuPermissionDto {
    pub role_id: Uuid,
    pub menu_id: Uuid,
    pub can_create: bool,
    pub can_read: bool,
    pub can_update: bool,
    pub can_delete: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct MyMenuItemDto {
    pub id: Uuid,
    pub code: String,
    pub label: String,
    pub href: String,
    pub icon: String,
    pub group_name: String,
    pub badge: Option<String>,
    pub parent_id: Option<Uuid>,
    pub sort_order: i32,
    pub is_external: bool,
    pub can_create: bool,
    pub can_read: bool,
    pub can_update: bool,
    pub can_delete: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct RbacMatrixDto {
    pub roles: Vec<RbacRoleDto>,
    pub menus: Vec<RbacMenuDto>,
    pub permissions: Vec<RoleMenuPermissionDto>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateRoleRequest {
    pub code: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateRoleRequest {
    pub name: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpsertMenuRequest {
    pub code: String,
    pub label: String,
    pub href: String,
    #[serde(default = "default_icon")]
    pub icon: String,
    #[serde(default = "default_group")]
    pub group_name: String,
    #[serde(default)]
    pub badge: Option<String>,
    #[serde(default)]
    pub parent_id: Option<Uuid>,
    #[serde(default)]
    pub sort_order: i32,
    #[serde(default)]
    pub is_external: bool,
    #[serde(default = "default_true")]
    pub is_active: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct RoleMenuCrudInput {
    pub menu_id: Uuid,
    #[serde(default)]
    pub can_create: bool,
    #[serde(default)]
    pub can_read: bool,
    #[serde(default)]
    pub can_update: bool,
    #[serde(default)]
    pub can_delete: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateRoleMatrixRequest {
    pub permissions: Vec<RoleMenuCrudInput>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateUserRolesRequest {
    pub role_codes: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct UserRolesResultDto {
    pub user_id: Uuid,
    pub roles: Vec<String>,
}

fn default_icon() -> String {
    "Circle".to_string()
}

fn default_group() -> String {
    "MENU UTAMA".to_string()
}

fn default_true() -> bool {
    true
}

fn normalize_code(raw: &str, label: &str) -> AppResult<String> {
    let code = raw.trim().to_lowercase();
    if code.len() < 2 || code.len() > 64 {
        return Err(AppError::BadRequest(format!(
            "Kode {label} harus terdiri dari 2 hingga 64 karakter"
        )));
    }
    if !code
        .chars()
        .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '-')
    {
        return Err(AppError::BadRequest(format!(
            "Kode {label} hanya boleh berisi huruf kecil, angka, garis bawah (_), atau tanda hubung (-)"
        )));
    }
    Ok(code)
}

fn row_to_menu(row: &sea_orm::QueryResult) -> AppResult<RbacMenuDto> {
    Ok(RbacMenuDto {
        id: row.try_get("", "id")?,
        code: row.try_get("", "code")?,
        label: row.try_get("", "label")?,
        href: row.try_get("", "href")?,
        icon: row.try_get("", "icon")?,
        group_name: row.try_get("", "group_name")?,
        badge: row.try_get("", "badge")?,
        parent_id: row.try_get("", "parent_id")?,
        sort_order: row.try_get("", "sort_order")?,
        is_external: row.try_get("", "is_external")?,
        is_active: row.try_get("", "is_active")?,
        created_at: row.try_get("", "created_at")?,
        updated_at: row.try_get("", "updated_at")?,
    })
}

/// Seed menu bawaan dan matriks izin CRUD default secara idempoten.
pub async fn seed_rbac_menus(db: &DatabaseConnection) -> AppResult<()> {
    // (code, label, href, icon, group_name, badge, sort_order, is_external)
    const DEFAULT_MENUS: &[(&str, &str, &str, &str, &str, Option<&str>, i32, bool)] = &[
        ("dashboard", "Dashboard", "/dashboard", "LayoutDashboard", "MENU UTAMA", None, 10, false),
        ("news", "GM-NEWS", "/news", "Newspaper", "MENU UTAMA", None, 20, false),
        ("learning", "GM-LEARN (LMS)", "/learning", "BookOpen", "MENU UTAMA", None, 30, false),
        ("exam", "GM-EXAM (CBT)", "/exam", "ClipboardCheck", "MENU UTAMA", Some("CBT"), 40, false),
        ("career", "GM-CAREER", "/career", "Briefcase", "MENU UTAMA", None, 50, false),
        ("inspire", "GM-INSPIRE", "/inspire", "Sparkles", "MENU UTAMA", None, 60, false),
        ("ai", "GEN-BOT (AI)", "/ai", "Bot", "MENU UTAMA", Some("AI"), 70, false),
        ("schools", "Sekolah Mitra", "/schools", "Building2", "ORGANISASI & DATA", None, 80, false),
        ("users", "Pengguna & RBAC", "/users", "Users", "ORGANISASI & DATA", None, 90, false),
        ("rbac", "Matrix Role & Menu", "/rbac", "ShieldCheck", "ORGANISASI & DATA", Some("RBAC"), 95, false),
        ("certificates", "E-Sertifikat", "/certificates", "Award", "ORGANISASI & DATA", None, 100, false),
        ("landing", "Landing Page", "/", "Globe", "PORTAL & API", None, 110, false),
        ("swagger", "OpenAPI Swagger", "/swagger-ui/", "ExternalLink", "PORTAL & API", None, 120, true),
    ];

    for (code, label, href, icon, group_name, badge, sort_order, is_external) in DEFAULT_MENUS {
        let id = Uuid::now_v7();
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO menus (id, code, label, href, icon, group_name, badge, sort_order, is_external, is_active)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE)
            ON CONFLICT (code) DO NOTHING
            "#,
            [
                id.into(),
                (*code).into(),
                (*label).into(),
                (*href).into(),
                (*icon).into(),
                (*group_name).into(),
                badge.map(str::to_string).into(),
                (*sort_order).into(),
                (*is_external).into(),
            ],
        ))
        .await?;
    }

    // (role_code, menu_code, can_create, can_read, can_update, can_delete)
    const DEFAULT_MATRIX: &[(&str, &str, bool, bool, bool, bool)] = &[
        // super_admin: penuh untuk seluruh menu
        ("super_admin", "dashboard", true, true, true, true),
        ("super_admin", "news", true, true, true, true),
        ("super_admin", "learning", true, true, true, true),
        ("super_admin", "exam", true, true, true, true),
        ("super_admin", "career", true, true, true, true),
        ("super_admin", "inspire", true, true, true, true),
        ("super_admin", "ai", true, true, true, true),
        ("super_admin", "schools", true, true, true, true),
        ("super_admin", "users", true, true, true, true),
        ("super_admin", "rbac", true, true, true, true),
        ("super_admin", "certificates", true, true, true, true),
        ("super_admin", "landing", true, true, true, true),
        ("super_admin", "swagger", true, true, true, true),
        // admin
        ("admin", "dashboard", false, true, false, false),
        ("admin", "news", true, true, true, true),
        ("admin", "learning", true, true, true, true),
        ("admin", "exam", true, true, true, true),
        ("admin", "career", true, true, true, false),
        ("admin", "inspire", true, true, true, true),
        ("admin", "ai", true, true, true, false),
        ("admin", "schools", true, true, true, true),
        ("admin", "users", true, true, true, false),
        ("admin", "rbac", false, true, false, false),
        ("admin", "certificates", true, true, true, true),
        ("admin", "landing", false, true, false, false),
        ("admin", "swagger", false, true, false, false),
        // content_editor
        ("content_editor", "dashboard", false, true, false, false),
        ("content_editor", "news", true, true, true, true),
        ("content_editor", "inspire", true, true, true, true),
        ("content_editor", "ai", true, true, false, false),
        ("content_editor", "landing", false, true, false, false),
        // course_manager
        ("course_manager", "dashboard", false, true, false, false),
        ("course_manager", "learning", true, true, true, true),
        ("course_manager", "certificates", true, true, true, false),
        ("course_manager", "ai", true, true, false, false),
        ("course_manager", "landing", false, true, false, false),
        // exam_manager
        ("exam_manager", "dashboard", false, true, false, false),
        ("exam_manager", "exam", true, true, true, true),
        ("exam_manager", "certificates", true, true, true, true),
        ("exam_manager", "ai", true, true, false, false),
        ("exam_manager", "landing", false, true, false, false),
        // career_advisor
        ("career_advisor", "dashboard", false, true, false, false),
        ("career_advisor", "career", true, true, true, false),
        ("career_advisor", "ai", true, true, false, false),
        ("career_advisor", "landing", false, true, false, false),
        // school_admin
        ("school_admin", "dashboard", false, true, false, false),
        ("school_admin", "news", false, true, false, false),
        ("school_admin", "learning", false, true, false, false),
        ("school_admin", "exam", false, true, false, false),
        ("school_admin", "ai", true, true, false, false),
        ("school_admin", "schools", true, true, true, false),
        ("school_admin", "users", true, true, true, false),
        ("school_admin", "certificates", false, true, false, false),
        ("school_admin", "landing", false, true, false, false),
        // mentor
        ("mentor", "dashboard", false, true, false, false),
        ("mentor", "news", false, true, false, false),
        ("mentor", "learning", true, true, true, false),
        ("mentor", "exam", true, true, true, false),
        ("mentor", "inspire", false, true, false, false),
        ("mentor", "ai", true, true, true, false),
        ("mentor", "schools", false, true, false, false),
        ("mentor", "users", false, true, false, false),
        ("mentor", "certificates", false, true, false, false),
        ("mentor", "landing", false, true, false, false),
        // student
        ("student", "dashboard", false, true, false, false),
        ("student", "news", true, true, false, false),
        ("student", "learning", true, true, false, false),
        ("student", "exam", true, true, false, false),
        ("student", "career", true, true, false, false),
        ("student", "inspire", true, true, false, false),
        ("student", "ai", true, true, false, false),
        ("student", "certificates", false, true, false, false),
        ("student", "landing", false, true, false, false),
        // alumni
        ("alumni", "dashboard", false, true, false, false),
        ("alumni", "news", true, true, false, false),
        ("alumni", "learning", true, true, false, false),
        ("alumni", "exam", true, true, false, false),
        ("alumni", "career", true, true, true, true),
        ("alumni", "inspire", true, true, false, false),
        ("alumni", "ai", true, true, false, false),
        ("alumni", "certificates", false, true, false, false),
        ("alumni", "landing", false, true, false, false),
        // recruiter
        ("recruiter", "dashboard", false, true, false, false),
        ("recruiter", "news", false, true, false, false),
        ("recruiter", "career", true, true, true, false),
        ("recruiter", "landing", false, true, false, false),
    ];

    for (role_code, menu_code, can_create, can_read, can_update, can_delete) in DEFAULT_MATRIX {
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO role_menu_permissions (role_id, menu_id, can_create, can_read, can_update, can_delete)
            SELECT r.id, m.id, $3, $4, $5, $6
            FROM roles r
            INNER JOIN menus m ON m.code = $2
            WHERE r.code = $1
            ON CONFLICT (role_id, menu_id) DO NOTHING
            "#,
            [
                (*role_code).into(),
                (*menu_code).into(),
                (*can_create).into(),
                (*can_read).into(),
                (*can_update).into(),
                (*can_delete).into(),
            ],
        ))
        .await?;
    }

    Ok(())
}

/// Memeriksa apakah pengguna memiliki izin CRUD tertentu pada suatu menu di database.
pub async fn check_menu_permission(
    db: &DatabaseConnection,
    auth: &AuthUser,
    menu_code: &str,
    action: CrudAction,
) -> AppResult<bool> {
    if auth.has_role("super_admin") {
        return Ok(true);
    }

    let column = match action {
        CrudAction::Create => "rmp.can_create",
        CrudAction::Read => "rmp.can_read",
        CrudAction::Update => "rmp.can_update",
        CrudAction::Delete => "rmp.can_delete",
    };

    let sql = format!(
        r#"
        SELECT COALESCE(BOOL_OR({column}), FALSE) AS allowed
        FROM role_menu_permissions rmp
        INNER JOIN user_roles ur ON ur.role_id = rmp.role_id
        INNER JOIN menus m ON m.id = rmp.menu_id
        WHERE ur.user_id = $1 AND m.code = $2 AND m.is_active = TRUE
        "#
    );

    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            sql,
            [auth.user_id.into(), menu_code.to_string().into()],
        ))
        .await?;

    Ok(row
        .and_then(|r| r.try_get::<bool>("", "allowed").ok())
        .unwrap_or(false))
}

/// Mengambil menu aktif yang dapat diakses pengguna beserta izin CRUD teragregasi dari semua perannya.
pub async fn get_my_menus(
    db: &DatabaseConnection,
    auth: &AuthUser,
) -> AppResult<Vec<MyMenuItemDto>> {
    let rows = if auth.has_role("super_admin") {
        db.query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT
                m.id,
                m.code,
                m.label,
                m.href,
                m.icon,
                m.group_name,
                m.badge,
                m.parent_id,
                m.sort_order,
                m.is_external,
                TRUE AS can_create,
                TRUE AS can_read,
                TRUE AS can_update,
                TRUE AS can_delete
            FROM menus m
            WHERE m.is_active = TRUE
            ORDER BY m.sort_order ASC, m.label ASC
            "#
            .to_string(),
        ))
        .await?
    } else {
        db.query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT
                m.id,
                m.code,
                m.label,
                m.href,
                m.icon,
                m.group_name,
                m.badge,
                m.parent_id,
                m.sort_order,
                m.is_external,
                BOOL_OR(rmp.can_create) AS can_create,
                BOOL_OR(rmp.can_read) AS can_read,
                BOOL_OR(rmp.can_update) AS can_update,
                BOOL_OR(rmp.can_delete) AS can_delete
            FROM menus m
            INNER JOIN role_menu_permissions rmp ON rmp.menu_id = m.id
            INNER JOIN user_roles ur ON ur.role_id = rmp.role_id
            WHERE ur.user_id = $1
              AND m.is_active = TRUE
            GROUP BY
                m.id, m.code, m.label, m.href, m.icon,
                m.group_name, m.badge, m.parent_id, m.sort_order, m.is_external
            HAVING BOOL_OR(rmp.can_read) = TRUE
                OR BOOL_OR(rmp.can_create) = TRUE
                OR BOOL_OR(rmp.can_update) = TRUE
                OR BOOL_OR(rmp.can_delete) = TRUE
            ORDER BY m.sort_order ASC, m.label ASC
            "#,
            [auth.user_id.into()],
        ))
        .await?
    };

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(MyMenuItemDto {
            id: row.try_get("", "id")?,
            code: row.try_get("", "code")?,
            label: row.try_get("", "label")?,
            href: row.try_get("", "href")?,
            icon: row.try_get("", "icon")?,
            group_name: row.try_get("", "group_name")?,
            badge: row.try_get("", "badge")?,
            parent_id: row.try_get("", "parent_id")?,
            sort_order: row.try_get("", "sort_order")?,
            is_external: row.try_get("", "is_external")?,
            can_create: row.try_get("", "can_create")?,
            can_read: row.try_get("", "can_read")?,
            can_update: row.try_get("", "can_update")?,
            can_delete: row.try_get("", "can_delete")?,
        });
    }

    Ok(items)
}

pub async fn list_roles(db: &DatabaseConnection) -> AppResult<Vec<RbacRoleDto>> {
    let rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT
                r.id,
                r.code,
                r.name,
                r.description,
                (SELECT COUNT(*)::bigint FROM user_roles ur WHERE ur.role_id = r.id) AS user_count,
                (SELECT COUNT(*)::bigint FROM role_menu_permissions rmp
                 WHERE rmp.role_id = r.id
                   AND (rmp.can_create OR rmp.can_read OR rmp.can_update OR rmp.can_delete)) AS menu_count
            FROM roles r
            ORDER BY
                CASE WHEN r.code = 'super_admin' THEN 0
                     WHEN r.code = 'admin' THEN 1
                     ELSE 2 END,
                r.name ASC
            "#
            .to_string(),
        ))
        .await?;

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        let code: String = row.try_get("", "code")?;
        let is_system = SYSTEM_ROLE_CODES.contains(&code.as_str());
        items.push(RbacRoleDto {
            id: row.try_get("", "id")?,
            code,
            name: row.try_get("", "name")?,
            description: row.try_get("", "description")?,
            is_system,
            user_count: row.try_get("", "user_count")?,
            menu_count: row.try_get("", "menu_count")?,
        });
    }
    Ok(items)
}

pub async fn create_role(
    db: &DatabaseConnection,
    req: CreateRoleRequest,
) -> AppResult<RbacRoleDto> {
    let code = normalize_code(&req.code, "peran")?;
    let name = req.name.trim();
    if name.len() < 2 || name.len() > 120 {
        return Err(AppError::BadRequest(
            "Nama peran harus terdiri dari 2 hingga 120 karakter".to_string(),
        ));
    }

    let dup = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM roles WHERE code = $1",
            [code.clone().into()],
        ))
        .await?;
    if dup.is_some() {
        return Err(AppError::Conflict("Kode peran sudah digunakan".to_string()));
    }

    let id = Uuid::now_v7();
    let description = req.description.trim().to_string();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO roles (id, code, name, description) VALUES ($1, $2, $3, $4)",
        [
            id.into(),
            code.clone().into(),
            name.to_string().into(),
            description.clone().into(),
        ],
    ))
    .await?;

    Ok(RbacRoleDto {
        id,
        code: code.clone(),
        name: name.to_string(),
        description,
        is_system: SYSTEM_ROLE_CODES.contains(&code.as_str()),
        user_count: 0,
        menu_count: 0,
    })
}

pub async fn update_role(
    db: &DatabaseConnection,
    role_id: Uuid,
    req: UpdateRoleRequest,
) -> AppResult<RbacRoleDto> {
    let name = req.name.trim();
    if name.len() < 2 || name.len() > 120 {
        return Err(AppError::BadRequest(
            "Nama peran harus terdiri dari 2 hingga 120 karakter".to_string(),
        ));
    }

    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, code FROM roles WHERE id = $1",
            [role_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Peran tidak ditemukan".to_string()))?;

    let code: String = existing.try_get("", "code")?;
    let description = req.description.trim().to_string();

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "UPDATE roles SET name = $2, description = $3 WHERE id = $1",
        [role_id.into(), name.to_string().into(), description.clone().into()],
    ))
    .await?;

    let roles = list_roles(db).await?;
    roles
        .into_iter()
        .find(|r| r.id == role_id)
        .ok_or_else(|| AppError::NotFound(format!("Peran '{code}' tidak ditemukan")))
}

pub async fn delete_role(db: &DatabaseConnection, role_id: Uuid) -> AppResult<()> {
    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT code FROM roles WHERE id = $1",
            [role_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Peran tidak ditemukan".to_string()))?;

    let code: String = existing.try_get("", "code")?;
    if SYSTEM_ROLE_CODES.contains(&code.as_str()) {
        return Err(AppError::BadRequest(
            "Peran bawaan sistem tidak dapat dihapus".to_string(),
        ));
    }

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "DELETE FROM roles WHERE id = $1",
        [role_id.into()],
    ))
    .await?;

    Ok(())
}

pub async fn list_menus(db: &DatabaseConnection) -> AppResult<Vec<RbacMenuDto>> {
    let rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT id, code, label, href, icon, group_name, badge, parent_id, sort_order, is_external, is_active, created_at, updated_at
            FROM menus
            ORDER BY sort_order ASC, label ASC
            "#
            .to_string(),
        ))
        .await?;

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(row_to_menu(&row)?);
    }
    Ok(items)
}

pub async fn create_menu(
    db: &DatabaseConnection,
    req: UpsertMenuRequest,
) -> AppResult<RbacMenuDto> {
    let code = normalize_code(&req.code, "menu")?;
    let label = req.label.trim();
    let href = req.href.trim();
    if label.len() < 2 || label.len() > 120 {
        return Err(AppError::BadRequest(
            "Nama menu harus terdiri dari 2 hingga 120 karakter".to_string(),
        ));
    }
    if href.is_empty() || href.len() > 255 {
        return Err(AppError::BadRequest(
            "Rute (href) menu tidak boleh kosong".to_string(),
        ));
    }

    let dup = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM menus WHERE code = $1",
            [code.clone().into()],
        ))
        .await?;
    if dup.is_some() {
        return Err(AppError::Conflict("Kode menu sudah digunakan".to_string()));
    }

    let id = Uuid::now_v7();
    let icon = if req.icon.trim().is_empty() {
        "Circle".to_string()
    } else {
        req.icon.trim().to_string()
    };
    let group_name = if req.group_name.trim().is_empty() {
        "MENU UTAMA".to_string()
    } else {
        req.group_name.trim().to_uppercase()
    };
    let badge = req
        .badge
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);

    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO menus (id, code, label, href, icon, group_name, badge, parent_id, sort_order, is_external, is_active)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING id, code, label, href, icon, group_name, badge, parent_id, sort_order, is_external, is_active, created_at, updated_at
            "#,
            [
                id.into(),
                code.into(),
                label.to_string().into(),
                href.to_string().into(),
                icon.into(),
                group_name.into(),
                badge.into(),
                req.parent_id.into(),
                req.sort_order.into(),
                req.is_external.into(),
                req.is_active.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal menyimpan menu".to_string()))?;

    // Otomatis berikan izin CRUD penuh kepada super_admin pada menu baru
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO role_menu_permissions (role_id, menu_id, can_create, can_read, can_update, can_delete)
        SELECT r.id, $1, TRUE, TRUE, TRUE, TRUE
        FROM roles r
        WHERE r.code = 'super_admin'
        ON CONFLICT (role_id, menu_id) DO NOTHING
        "#,
        [id.into()],
    ))
    .await?;

    row_to_menu(&row)
}

pub async fn update_menu(
    db: &DatabaseConnection,
    menu_id: Uuid,
    req: UpsertMenuRequest,
) -> AppResult<RbacMenuDto> {
    let code = normalize_code(&req.code, "menu")?;
    let label = req.label.trim();
    let href = req.href.trim();
    if label.len() < 2 || label.len() > 120 {
        return Err(AppError::BadRequest(
            "Nama menu harus terdiri dari 2 hingga 120 karakter".to_string(),
        ));
    }
    if href.is_empty() || href.len() > 255 {
        return Err(AppError::BadRequest(
            "Rute (href) menu tidak boleh kosong".to_string(),
        ));
    }
    if req.parent_id == Some(menu_id) {
        return Err(AppError::BadRequest(
            "Menu tidak dapat menjadi induk dari dirinya sendiri".to_string(),
        ));
    }

    let dup = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM menus WHERE code = $1 AND id <> $2",
            [code.clone().into(), menu_id.into()],
        ))
        .await?;
    if dup.is_some() {
        return Err(AppError::Conflict("Kode menu sudah digunakan oleh menu lain".to_string()));
    }

    let icon = if req.icon.trim().is_empty() {
        "Circle".to_string()
    } else {
        req.icon.trim().to_string()
    };
    let group_name = if req.group_name.trim().is_empty() {
        "MENU UTAMA".to_string()
    } else {
        req.group_name.trim().to_uppercase()
    };
    let badge = req
        .badge
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);

    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            UPDATE menus
            SET code = $2,
                label = $3,
                href = $4,
                icon = $5,
                group_name = $6,
                badge = $7,
                parent_id = $8,
                sort_order = $9,
                is_external = $10,
                is_active = $11,
                updated_at = NOW()
            WHERE id = $1
            RETURNING id, code, label, href, icon, group_name, badge, parent_id, sort_order, is_external, is_active, created_at, updated_at
            "#,
            [
                menu_id.into(),
                code.into(),
                label.to_string().into(),
                href.to_string().into(),
                icon.into(),
                group_name.into(),
                badge.into(),
                req.parent_id.into(),
                req.sort_order.into(),
                req.is_external.into(),
                req.is_active.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Menu tidak ditemukan".to_string()))?;

    row_to_menu(&row)
}

pub async fn delete_menu(db: &DatabaseConnection, menu_id: Uuid) -> AppResult<()> {
    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT code FROM menus WHERE id = $1",
            [menu_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Menu tidak ditemukan".to_string()))?;

    let code: String = existing.try_get("", "code")?;
    if code == "rbac" || code == "dashboard" {
        return Err(AppError::BadRequest(
            "Menu inti sistem (Dashboard & Matrix Role) tidak dapat dihapus".to_string(),
        ));
    }

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "DELETE FROM menus WHERE id = $1",
        [menu_id.into()],
    ))
    .await?;

    Ok(())
}

pub async fn get_rbac_matrix(db: &DatabaseConnection) -> AppResult<RbacMatrixDto> {
    let roles = list_roles(db).await?;
    let menus = list_menus(db).await?;
    let perm_rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            r#"
            SELECT role_id, menu_id, can_create, can_read, can_update, can_delete
            FROM role_menu_permissions
            ORDER BY role_id, menu_id
            "#
            .to_string(),
        ))
        .await?;

    let mut permissions = Vec::with_capacity(perm_rows.len());
    for row in perm_rows {
        permissions.push(RoleMenuPermissionDto {
            role_id: row.try_get("", "role_id")?,
            menu_id: row.try_get("", "menu_id")?,
            can_create: row.try_get("", "can_create")?,
            can_read: row.try_get("", "can_read")?,
            can_update: row.try_get("", "can_update")?,
            can_delete: row.try_get("", "can_delete")?,
        });
    }

    Ok(RbacMatrixDto {
        roles,
        menus,
        permissions,
    })
}

pub async fn update_role_matrix(
    db: &DatabaseConnection,
    role_id: Uuid,
    req: UpdateRoleMatrixRequest,
) -> AppResult<Vec<RoleMenuPermissionDto>> {
    let role_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT code FROM roles WHERE id = $1",
            [role_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Peran tidak ditemukan".to_string()))?;

    let role_code: String = role_row.try_get("", "code")?;
    let rbac_menu_id: Option<Uuid> = db
        .query_one_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id FROM menus WHERE code = 'rbac'".to_string(),
        ))
        .await?
        .and_then(|r| r.try_get("", "id").ok());

    let txn = db.begin().await?;

    for item in &req.permissions {
        let mut can_create = item.can_create;
        let mut can_read = item.can_read;
        let mut can_update = item.can_update;
        let mut can_delete = item.can_delete;

        // Jaga agar super_admin tidak kehilangan akses ke halaman RBAC
        if role_code == "super_admin" && rbac_menu_id == Some(item.menu_id) {
            can_create = true;
            can_read = true;
            can_update = true;
            can_delete = true;
        }

        if !can_create && !can_read && !can_update && !can_delete {
            txn.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "DELETE FROM role_menu_permissions WHERE role_id = $1 AND menu_id = $2",
                [role_id.into(), item.menu_id.into()],
            ))
            .await?;
        } else {
            txn.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO role_menu_permissions (role_id, menu_id, can_create, can_read, can_update, can_delete, updated_at)
                VALUES ($1, $2, $3, $4, $5, $6, NOW())
                ON CONFLICT (role_id, menu_id)
                DO UPDATE SET
                    can_create = EXCLUDED.can_create,
                    can_read = EXCLUDED.can_read,
                    can_update = EXCLUDED.can_update,
                    can_delete = EXCLUDED.can_delete,
                    updated_at = NOW()
                "#,
                [
                    role_id.into(),
                    item.menu_id.into(),
                    can_create.into(),
                    can_read.into(),
                    can_update.into(),
                    can_delete.into(),
                ],
            ))
            .await?;
        }
    }

    txn.commit().await?;

    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT role_id, menu_id, can_create, can_read, can_update, can_delete
            FROM role_menu_permissions
            WHERE role_id = $1
            ORDER BY menu_id
            "#,
            [role_id.into()],
        ))
        .await?;

    let mut result = Vec::with_capacity(rows.len());
    for row in rows {
        result.push(RoleMenuPermissionDto {
            role_id: row.try_get("", "role_id")?,
            menu_id: row.try_get("", "menu_id")?,
            can_create: row.try_get("", "can_create")?,
            can_read: row.try_get("", "can_read")?,
            can_update: row.try_get("", "can_update")?,
            can_delete: row.try_get("", "can_delete")?,
        });
    }

    Ok(result)
}

pub async fn update_user_roles(
    db: &DatabaseConnection,
    actor: &AuthUser,
    target_user_id: Uuid,
    req: UpdateUserRolesRequest,
) -> AppResult<UserRolesResultDto> {
    if req.role_codes.is_empty() {
        return Err(AppError::BadRequest(
            "Pengguna minimal harus memiliki satu peran".to_string(),
        ));
    }

    let user_exists = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL",
            [target_user_id.into()],
        ))
        .await?;
    if user_exists.is_none() {
        return Err(AppError::NotFound("Pengguna tidak ditemukan".to_string()));
    }

    let mut clean_codes: Vec<String> = req
        .role_codes
        .into_iter()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .collect();
    clean_codes.sort();
    clean_codes.dedup();

    if clean_codes.is_empty() {
        return Err(AppError::BadRequest(
            "Pengguna minimal harus memiliki satu peran".to_string(),
        ));
    }

    if actor.user_id == target_user_id && !clean_codes.iter().any(|c| c == "super_admin") {
        return Err(AppError::BadRequest(
            "Anda tidak dapat mencabut peran super_admin dari akun Anda sendiri".to_string(),
        ));
    }

    // Validasi semua kode peran ada di database
    let mut role_ids: Vec<(Uuid, String)> = Vec::with_capacity(clean_codes.len());
    for code in &clean_codes {
        let row = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id, code FROM roles WHERE code = $1",
                [code.clone().into()],
            ))
            .await?
            .ok_or_else(|| {
                AppError::BadRequest(format!("Peran '{code}' tidak terdaftar di sistem"))
            })?;
        role_ids.push((row.try_get("", "id")?, row.try_get("", "code")?));
    }

    let txn = db.begin().await?;
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "DELETE FROM user_roles WHERE user_id = $1",
        [target_user_id.into()],
    ))
    .await?;

    for (role_id, _) in &role_ids {
        txn.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
            [target_user_id.into(), (*role_id).into()],
        ))
        .await?;
    }

    txn.commit().await?;

    Ok(UserRolesResultDto {
        user_id: target_user_id,
        roles: role_ids.into_iter().map(|(_, code)| code).collect(),
    })
}
