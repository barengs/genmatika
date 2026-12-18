use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, Value};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

use crate::{
    dto::{PaginationMeta, TableQuery},
    error::{AppError, AppResult},
    middlewares::{AuthUser, SchoolScope, hash_password, require_any_role},
};

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SchoolDto {
    pub id: Uuid,
    pub name: String,
    pub npsn: String,
    pub level: String,
    pub province: String,
    pub city: String,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub status: String,
    pub classes_count: i64,
    pub students_count: i64,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateSchoolRequest {
    #[validate(length(min = 3, max = 200))]
    pub name: String,
    #[validate(length(min = 6, max = 32))]
    pub npsn: String,
    pub level: String,
    pub address: Option<String>,
    #[validate(length(min = 2, max = 120))]
    pub province: String,
    #[validate(length(min = 2, max = 120))]
    pub city: String,
    pub email: Option<String>,
    pub phone: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ClassDto {
    pub id: Uuid,
    pub school_id: Uuid,
    pub name: String,
    pub grade_level: String,
    pub academic_year: String,
    pub join_code: String,
    pub is_active: bool,
    pub students_count: i64,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateClassRequest {
    #[validate(length(min = 2, max = 120))]
    pub name: String,
    #[validate(length(min = 1, max = 32))]
    pub grade_level: String,
    #[validate(length(min = 4, max = 32))]
    pub academic_year: String,
    pub join_code: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct JoinClassRequest {
    #[validate(length(min = 4, max = 24))]
    pub join_code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SchoolStudentDto {
    pub id: Uuid,
    pub full_name: String,
    pub email: String,
    pub member_role: String,
    pub nisn_or_nip: Option<String>,
    pub status: String,
    pub joined_at: DateTime<Utc>,
}

pub async fn list_schools(
    db: &DatabaseConnection,
    scope: &SchoolScope,
    query: &TableQuery,
) -> AppResult<(Vec<SchoolDto>, PaginationMeta)> {
    let mut where_clauses = vec!["s.deleted_at IS NULL".to_string()];
    let mut params: Vec<Value> = Vec::new();

    if let Some(allowed) = scope.allowed_school_ids() {
        if allowed.is_empty() {
            return Ok((vec![], PaginationMeta::new(query.normalized_page(), query.normalized_per_page(), 0)));
        }
        let placeholders: Vec<String> = allowed
            .iter()
            .map(|id| {
                params.push((*id).into());
                format!("${}", params.len())
            })
            .collect();
        where_clauses.push(format!("s.id IN ({})", placeholders.join(", ")));
    }

    if let Some(ref search) = query.search {
        let trimmed = search.trim();
        if !trimmed.is_empty() {
            params.push(format!("%{trimmed}%").into());
            let idx = params.len();
            where_clauses.push(format!(
                "(s.name ILIKE ${idx} OR s.npsn ILIKE ${idx} OR s.province ILIKE ${idx} OR s.city ILIKE ${idx})"
            ));
        }
    }

    if let Some(ref status) = query.status {
        let trimmed = status.trim();
        if !trimmed.is_empty() && trimmed != "all" {
            params.push(trimmed.to_string().into());
            where_clauses.push(format!("s.status = ${}", params.len()));
        }
    }

    let where_sql = where_clauses.join(" AND ");
    let count_sql = format!("SELECT COUNT(*)::bigint AS total FROM schools s WHERE {where_sql}");
    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            count_sql,
            params.clone(),
        ))
        .await?;
    let total: i64 = count_row
        .map(|r| r.try_get("", "total").unwrap_or(0))
        .unwrap_or(0);

    let sort_col = match query.sort_by.as_deref() {
        Some("name") => "s.name",
        Some("npsn") => "s.npsn",
        Some("province") => "s.province",
        Some("status") => "s.status",
        Some("students_count") => "students_count",
        _ => "s.created_at",
    };
    let sort_dir = match query.sort_dir.as_deref() {
        Some("asc") | Some("ASC") => "ASC",
        _ => "DESC",
    };

    params.push((query.normalized_per_page() as i64).into());
    let limit_idx = params.len();
    params.push((query.offset() as i64).into());
    let offset_idx = params.len();

    let data_sql = format!(
        r#"
        SELECT
            s.id, s.name, s.npsn, s.level, s.province, s.city, s.email, s.phone, s.status, s.created_at,
            (SELECT COUNT(*)::bigint FROM classes c WHERE c.school_id = s.id) AS classes_count,
            (SELECT COUNT(*)::bigint FROM school_members sm WHERE sm.school_id = s.id AND sm.member_role = 'student') AS students_count
        FROM schools s
        WHERE {where_sql}
        ORDER BY {sort_col} {sort_dir}
        LIMIT ${limit_idx} OFFSET ${offset_idx}
        "#
    );

    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            data_sql,
            params,
        ))
        .await?;

    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(SchoolDto {
            id: row.try_get("", "id")?,
            name: row.try_get("", "name")?,
            npsn: row.try_get("", "npsn")?,
            level: row.try_get("", "level")?,
            province: row.try_get("", "province")?,
            city: row.try_get("", "city")?,
            email: row.try_get("", "email")?,
            phone: row.try_get("", "phone")?,
            status: row.try_get("", "status")?,
            classes_count: row.try_get("", "classes_count")?,
            students_count: row.try_get("", "students_count")?,
            created_at: row.try_get("", "created_at")?,
        });
    }

    let meta = PaginationMeta::new(query.normalized_page(), query.normalized_per_page(), total as u64);
    Ok((items, meta))
}

pub async fn get_school(
    db: &DatabaseConnection,
    scope: &SchoolScope,
    school_id: Uuid,
) -> AppResult<SchoolDto> {
    scope.ensure_school_access(school_id)?;

    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT
                s.id, s.name, s.npsn, s.level, s.province, s.city, s.email, s.phone, s.status, s.created_at,
                (SELECT COUNT(*)::bigint FROM classes c WHERE c.school_id = s.id) AS classes_count,
                (SELECT COUNT(*)::bigint FROM school_members sm WHERE sm.school_id = s.id AND sm.member_role = 'student') AS students_count
            FROM schools s
            WHERE s.id = $1 AND s.deleted_at IS NULL
            "#,
            [school_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Sekolah tidak ditemukan".to_string()))?;

    Ok(SchoolDto {
        id: row.try_get("", "id")?,
        name: row.try_get("", "name")?,
        npsn: row.try_get("", "npsn")?,
        level: row.try_get("", "level")?,
        province: row.try_get("", "province")?,
        city: row.try_get("", "city")?,
        email: row.try_get("", "email")?,
        phone: row.try_get("", "phone")?,
        status: row.try_get("", "status")?,
        classes_count: row.try_get("", "classes_count")?,
        students_count: row.try_get("", "students_count")?,
        created_at: row.try_get("", "created_at")?,
    })
}

pub async fn create_school(
    db: &DatabaseConnection,
    user: &AuthUser,
    req: CreateSchoolRequest,
) -> AppResult<SchoolDto> {
    require_any_role(user, &["super_admin", "admin"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data sekolah tidak valid: {e}")))?;

    let level = req.level.to_lowercase();
    if !["sma", "smk", "ma", "other"].contains(&level.as_str()) {
        return Err(AppError::Validation("Jenjang sekolah harus sma, smk, ma, atau other".to_string()));
    }

    let id = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO schools (id, name, npsn, level, address, province, city, email, phone, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active')
        "#,
        [
            id.into(),
            req.name.trim().into(),
            req.npsn.trim().into(),
            level.into(),
            req.address.unwrap_or_default().into(),
            req.province.trim().into(),
            req.city.trim().into(),
            req.email.into(),
            req.phone.into(),
        ],
    ))
    .await?;

    get_school(db, &SchoolScope::Global, id).await
}

pub async fn list_school_classes(
    db: &DatabaseConnection,
    scope: &SchoolScope,
    school_id: Uuid,
) -> AppResult<Vec<ClassDto>> {
    scope.ensure_school_access(school_id)?;

    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT
                c.id, c.school_id, c.name, c.grade_level, c.academic_year, c.join_code, c.is_active,
                (SELECT COUNT(*)::bigint FROM class_members cm WHERE cm.class_id = c.id) AS students_count
            FROM classes c
            WHERE c.school_id = $1
            ORDER BY c.created_at DESC
            "#,
            [school_id.into()],
        ))
        .await?;

    let mut classes = Vec::with_capacity(rows.len());
    for row in rows {
        classes.push(ClassDto {
            id: row.try_get("", "id")?,
            school_id: row.try_get("", "school_id")?,
            name: row.try_get("", "name")?,
            grade_level: row.try_get("", "grade_level")?,
            academic_year: row.try_get("", "academic_year")?,
            join_code: row.try_get("", "join_code")?,
            is_active: row.try_get("", "is_active")?,
            students_count: row.try_get("", "students_count")?,
        });
    }
    Ok(classes)
}

pub async fn create_school_class(
    db: &DatabaseConnection,
    user: &AuthUser,
    scope: &SchoolScope,
    school_id: Uuid,
    req: CreateClassRequest,
) -> AppResult<ClassDto> {
    require_any_role(user, &["super_admin", "admin", "school_admin"])?;
    scope.ensure_school_access(school_id)?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data kelas tidak valid: {e}")))?;

    let id = Uuid::now_v7();
    let join_code = req.join_code.unwrap_or_else(|| {
        let id_simple = id.simple().to_string();
        let suffix = id_simple[id_simple.len() - 6..].to_uppercase();
        format!("GM-{suffix}")
    });

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO classes (id, school_id, name, grade_level, academic_year, join_code, is_active)
        VALUES ($1, $2, $3, $4, $5, $6, TRUE)
        "#,
        [
            id.into(),
            school_id.into(),
            req.name.trim().into(),
            req.grade_level.trim().into(),
            req.academic_year.trim().into(),
            join_code.clone().into(),
        ],
    ))
    .await?;

    Ok(ClassDto {
        id,
        school_id,
        name: req.name.trim().to_string(),
        grade_level: req.grade_level.trim().to_string(),
        academic_year: req.academic_year.trim().to_string(),
        join_code,
        is_active: true,
        students_count: 0,
    })
}

pub async fn list_school_students(
    db: &DatabaseConnection,
    scope: &SchoolScope,
    school_id: Uuid,
) -> AppResult<Vec<SchoolStudentDto>> {
    // Critical Anti-IDOR enforcement: School A cannot inspect School B's members!
    scope.ensure_school_access(school_id)?;

    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT u.id, u.full_name, u.email, sm.member_role, sm.nisn_or_nip, sm.status, sm.joined_at
            FROM school_members sm
            INNER JOIN users u ON u.id = sm.user_id
            WHERE sm.school_id = $1 AND u.deleted_at IS NULL
            ORDER BY sm.joined_at DESC
            "#,
            [school_id.into()],
        ))
        .await?;

    let mut members = Vec::with_capacity(rows.len());
    for row in rows {
        members.push(SchoolStudentDto {
            id: row.try_get("", "id")?,
            full_name: row.try_get("", "full_name")?,
            email: row.try_get("", "email")?,
            member_role: row.try_get("", "member_role")?,
            nisn_or_nip: row.try_get("", "nisn_or_nip")?,
            status: row.try_get("", "status")?,
            joined_at: row.try_get("", "joined_at")?,
        });
    }
    Ok(members)
}

pub async fn join_class_by_code(
    db: &DatabaseConnection,
    user: &AuthUser,
    req: JoinClassRequest,
) -> AppResult<ClassDto> {
    req.validate()
        .map_err(|e| AppError::Validation(format!("Kode kelas tidak valid: {e}")))?;

    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, school_id, name, grade_level, academic_year, join_code, is_active FROM classes WHERE UPPER(join_code) = UPPER($1) AND is_active = TRUE",
            [req.join_code.trim().into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Kode kelas tidak ditemukan atau sudah tidak aktif".to_string()))?;

    let class_id: Uuid = row.try_get("", "id")?;
    let school_id: Uuid = row.try_get("", "school_id")?;

    // Auto-link student to school and class
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO school_members (id, school_id, user_id, member_role, status)
        VALUES ($1, $2, $3, 'student', 'active')
        ON CONFLICT (school_id, user_id) DO NOTHING
        "#,
        [Uuid::now_v7().into(), school_id.into(), user.user_id.into()],
    ))
    .await?;

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO class_members (id, class_id, student_id, status)
        VALUES ($1, $2, $3, 'active')
        ON CONFLICT (class_id, student_id) DO NOTHING
        "#,
        [Uuid::now_v7().into(), class_id.into(), user.user_id.into()],
    ))
    .await?;

    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT COUNT(*)::bigint AS cnt FROM class_members WHERE class_id = $1",
            [class_id.into()],
        ))
        .await?;
    let students_count: i64 = count_row.map(|r| r.try_get("", "cnt").unwrap_or(0)).unwrap_or(0);

    Ok(ClassDto {
        id: class_id,
        school_id,
        name: row.try_get("", "name")?,
        grade_level: row.try_get("", "grade_level")?,
        academic_year: row.try_get("", "academic_year")?,
        join_code: row.try_get("", "join_code")?,
        is_active: row.try_get("", "is_active")?,
        students_count,
    })
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ImportSchoolUsersRequest {
    /// Isi CSV dengan header: full_name,email,member_role,nisn_or_nip,phone
    pub csv_content: String,
    pub class_id: Option<Uuid>,
    pub default_password: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CsvImportErrorRow {
    pub line: usize,
    pub email: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CsvImportReportDto {
    pub total_rows: usize,
    pub imported_count: usize,
    pub linked_existing_count: usize,
    pub failed_rows: Vec<CsvImportErrorRow>,
}

pub async fn import_school_users_csv(
    db: &DatabaseConnection,
    user: &AuthUser,
    scope: &SchoolScope,
    school_id: Uuid,
    req: ImportSchoolUsersRequest,
) -> AppResult<CsvImportReportDto> {
    require_any_role(user, &["super_admin", "admin", "school_admin"])?;
    scope.ensure_school_access(school_id)?;

    if let Some(cid) = req.class_id {
        let class_exists = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM classes WHERE id = $1 AND school_id = $2",
                [cid.into(), school_id.into()],
            ))
            .await?;
        if class_exists.is_none() {
            return Err(AppError::Validation(
                "Kelas target tidak ditemukan pada sekolah ini".to_string(),
            ));
        }
    }

    let raw_password = req
        .default_password
        .as_deref()
        .filter(|s| s.len() >= 8)
        .unwrap_or("Genmatika2026!");
    let default_hash = hash_password(raw_password)?;

    let mut total_rows = 0usize;
    let mut imported_count = 0usize;
    let mut linked_existing_count = 0usize;
    let mut failed_rows = Vec::new();

    for (idx, raw_line) in req.csv_content.lines().enumerate() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        // Skip header row if detected
        if idx == 0 && line.to_lowercase().contains("email") {
            continue;
        }

        total_rows += 1;
        let line_no = idx + 1;
        let cols: Vec<&str> = line.split(',').map(|c| c.trim().trim_matches('"')).collect();
        if cols.len() < 2 {
            failed_rows.push(CsvImportErrorRow {
                line: line_no,
                email: String::new(),
                reason: "Format kolom tidak valid (minimal: full_name,email)".to_string(),
            });
            continue;
        }

        let full_name = cols[0];
        let email = cols[1].to_lowercase();
        let member_role = cols
            .get(2)
            .copied()
            .filter(|s| !s.is_empty())
            .unwrap_or("student")
            .to_lowercase();
        let nisn_or_nip = cols.get(3).copied().filter(|s| !s.is_empty()).map(ToOwned::to_owned);
        let phone = cols.get(4).copied().filter(|s| !s.is_empty()).map(ToOwned::to_owned);

        if full_name.len() < 2 || !email.contains('@') {
            failed_rows.push(CsvImportErrorRow {
                line: line_no,
                email,
                reason: "Nama atau format email tidak valid".to_string(),
            });
            continue;
        }

        if !["student", "mentor", "school_admin"].contains(&member_role.as_str()) {
            failed_rows.push(CsvImportErrorRow {
                line: line_no,
                email,
                reason: format!("member_role '{member_role}' tidak valid (gunakan student/mentor/school_admin)"),
            });
            continue;
        }

        let existing_user = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id FROM users WHERE email = $1",
                [email.clone().into()],
            ))
            .await?;

        let target_user_id = if let Some(row) = existing_user {
            linked_existing_count += 1;
            row.try_get::<Uuid>("", "id")?
        } else {
            let new_uid = Uuid::now_v7();
            db.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                INSERT INTO users (id, full_name, email, password_hash, phone, status)
                VALUES ($1, $2, $3, $4, $5, 'active')
                "#,
                [
                    new_uid.into(),
                    full_name.into(),
                    email.clone().into(),
                    default_hash.clone().into(),
                    phone.into(),
                ],
            ))
            .await?;
            imported_count += 1;
            new_uid
        };

        // Ensure role assignment
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO user_roles (user_id, role_id)
            SELECT $1, id FROM roles WHERE code = $2
            ON CONFLICT DO NOTHING
            "#,
            [target_user_id.into(), member_role.clone().into()],
        ))
        .await?;

        // Ensure school membership
        db.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO school_members (id, school_id, user_id, member_role, nisn_or_nip, status)
            VALUES ($1, $2, $3, $4, $5, 'active')
            ON CONFLICT (school_id, user_id) DO UPDATE
            SET member_role = EXCLUDED.member_role, nisn_or_nip = COALESCE(EXCLUDED.nisn_or_nip, school_members.nisn_or_nip)
            "#,
            [
                Uuid::now_v7().into(),
                school_id.into(),
                target_user_id.into(),
                member_role.clone().into(),
                nisn_or_nip.into(),
            ],
        ))
        .await?;

        // Optional class assignment for students
        if let Some(cid) = req.class_id {
            if member_role == "student" {
                db.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    r#"
                    INSERT INTO class_members (id, class_id, student_id, status)
                    VALUES ($1, $2, $3, 'active')
                    ON CONFLICT (class_id, student_id) DO NOTHING
                    "#,
                    [Uuid::now_v7().into(), cid.into(), target_user_id.into()],
                ))
                .await?;
            }
        }
    }

    // Record audit log
    let _ = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO activity_logs (id, user_id, action, module, entity_type, entity_id)
            VALUES ($1, $2, $3, 'ORGANIZATION', 'school', $4)
            "#,
            [
                Uuid::now_v7().into(),
                user.user_id.into(),
                format!("Import CSV sekolah: {imported_count} akun baru, {linked_existing_count} ditautkan").into(),
                school_id.into(),
            ],
        ))
        .await;

    Ok(CsvImportReportDto {
        total_rows,
        imported_count,
        linked_existing_count,
        failed_rows,
    })
}
