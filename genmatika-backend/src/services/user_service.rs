use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, Value};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    dto::{PaginationMeta, TableQuery},
    error::AppResult,
    middlewares::SchoolScope,
};

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct UserListItemDto {
    pub id: Uuid,
    pub full_name: String,
    pub email: String,
    pub status: String,
    pub roles: Vec<String>,
    pub school_name: Option<String>,
    pub created_at: DateTime<Utc>,
}

pub async fn list_users(
    db: &DatabaseConnection,
    scope: &SchoolScope,
    query: &TableQuery,
    role_filter: Option<&str>,
) -> AppResult<(Vec<UserListItemDto>, PaginationMeta)> {
    let mut where_clauses = vec!["u.deleted_at IS NULL".to_string()];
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
        where_clauses.push(format!(
            "EXISTS (SELECT 1 FROM school_members sm WHERE sm.user_id = u.id AND sm.school_id IN ({}))",
            placeholders.join(", ")
        ));
    }

    if let Some(ref search) = query.search {
        let trimmed = search.trim();
        if !trimmed.is_empty() {
            params.push(format!("%{trimmed}%").into());
            let idx = params.len();
            where_clauses.push(format!("(u.full_name ILIKE ${idx} OR u.email ILIKE ${idx})"));
        }
    }

    if let Some(ref status) = query.status {
        let trimmed = status.trim();
        if !trimmed.is_empty() && trimmed != "all" {
            params.push(trimmed.to_string().into());
            where_clauses.push(format!("u.status = ${}", params.len()));
        }
    }

    if let Some(role) = role_filter {
        let trimmed = role.trim();
        if !trimmed.is_empty() && trimmed != "all" {
            params.push(trimmed.to_string().into());
            let idx = params.len();
            where_clauses.push(format!(
                "EXISTS (SELECT 1 FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = ${idx})"
            ));
        }
    }

    let where_sql = where_clauses.join(" AND ");
    let count_sql = format!("SELECT COUNT(*)::bigint AS total FROM users u WHERE {where_sql}");
    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            count_sql,
            params.clone(),
        ))
        .await?;
    let total: i64 = count_row.map(|r| r.try_get("", "total").unwrap_or(0)).unwrap_or(0);

    let sort_col = match query.sort_by.as_deref() {
        Some("full_name") => "u.full_name",
        Some("email") => "u.email",
        Some("status") => "u.status",
        _ => "u.created_at",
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
            u.id,
            u.full_name,
            u.email,
            u.status,
            u.created_at,
            COALESCE(
                (SELECT string_agg(r.code, ',' ORDER BY r.code)
                 FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id
                 WHERE ur.user_id = u.id),
                ''
            ) AS roles_csv,
            (SELECT s.name FROM school_members sm INNER JOIN schools s ON s.id = sm.school_id
             WHERE sm.user_id = u.id LIMIT 1) AS school_name
        FROM users u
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
        let roles_csv: String = row.try_get("", "roles_csv")?;
        let roles = roles_csv
            .split(',')
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned)
            .collect();
        items.push(UserListItemDto {
            id: row.try_get("", "id")?,
            full_name: row.try_get("", "full_name")?,
            email: row.try_get("", "email")?,
            status: row.try_get("", "status")?,
            roles,
            school_name: row.try_get("", "school_name")?,
            created_at: row.try_get("", "created_at")?,
        });
    }

    let meta = PaginationMeta::new(query.normalized_page(), query.normalized_per_page(), total as u64);
    Ok((items, meta))
}
