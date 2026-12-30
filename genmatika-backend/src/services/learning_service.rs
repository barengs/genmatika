use chrono::{DateTime, Utc};
use sea_orm::{ConnectionTrait, DatabaseConnection, DbBackend, Statement, TransactionTrait, Value};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

use crate::{
    dto::{PaginationMeta, TableQuery},
    error::{AppError, AppResult},
    middlewares::{AuthUser, require_any_role},
    services::{certificate_service, news_service::slugify},
};

/// Extracts canonical 11-character YouTube Video ID from standard URLs or raw ID.
pub fn extract_youtube_id(input: &str) -> Option<String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return None;
    }
    // Raw 11-char ID
    if trimmed.len() == 11
        && trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Some(trimmed.to_string());
    }
    if let Some(pos) = trimmed.find("v=") {
        let rest = &trimmed[pos + 2..];
        let id: String = rest
            .chars()
            .take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
            .collect();
        if id.len() == 11 {
            return Some(id);
        }
    }
    for prefix in ["youtu.be/", "youtube.com/embed/", "youtube.com/shorts/"] {
        if let Some(pos) = trimmed.find(prefix) {
            let rest = &trimmed[pos + prefix.len()..];
            let id: String = rest
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
                .collect();
            if id.len() == 11 {
                return Some(id);
            }
        }
    }
    None
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CourseCategoryDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CourseListItemDto {
    pub id: Uuid,
    pub title: String,
    pub slug: String,
    pub description: String,
    pub category_id: Option<Uuid>,
    pub category_name: Option<String>,
    pub category_slug: Option<String>,
    pub level: String,
    pub duration_hours: i32,
    pub passing_score: f64,
    pub status: String,
    pub modules_count: i64,
    pub lessons_count: i64,
    pub enrolled_count: i64,
    pub is_enrolled: bool,
    pub progress_percentage: f64,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct LessonDto {
    pub id: Uuid,
    pub module_id: Uuid,
    pub title: String,
    pub lesson_type: String,
    pub content_markdown: Option<String>,
    pub video_provider: Option<String>,
    pub video_external_id: Option<String>,
    pub video_url: Option<String>,
    pub pdf_url: Option<String>,
    pub live_meeting_url: Option<String>,
    pub duration_minutes: i32,
    pub order_index: i32,
    pub is_preview: bool,
    pub progress_status: String,
    pub watched_seconds: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CourseModuleDto {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub order_index: i32,
    pub lessons: Vec<LessonDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct RubricCriterionDto {
    pub id: Uuid,
    pub criterion_name: String,
    pub weight: f64,
    pub max_points: f64,
    pub description: String,
    pub order_index: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct SubmissionDto {
    pub id: Uuid,
    pub assignment_id: Uuid,
    pub user_id: Uuid,
    pub user_name: String,
    pub submission_text: String,
    pub repo_or_demo_url: Option<String>,
    pub score: Option<f64>,
    pub feedback: Option<String>,
    pub status: String,
    pub submitted_at: DateTime<Utc>,
    pub graded_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct AssignmentDto {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub deadline_at: Option<DateTime<Utc>>,
    pub max_score: f64,
    pub rubric_name: Option<String>,
    pub rubric_criteria: Vec<RubricCriterionDto>,
    pub my_submission: Option<SubmissionDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct QuizQuestionPublicDto {
    pub id: Uuid,
    pub question_text: String,
    pub options: Vec<String>,
    pub order_index: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CourseQuizDto {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub passing_score: f64,
    pub time_limit_minutes: i32,
    pub questions: Vec<QuizQuestionPublicDto>,
    pub best_score: Option<f64>,
    pub passed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct DiscussionDto {
    pub id: Uuid,
    pub course_id: Uuid,
    pub lesson_id: Option<Uuid>,
    pub user_id: Uuid,
    pub user_name: String,
    pub user_role: String,
    pub parent_id: Option<Uuid>,
    pub body: String,
    pub is_resolved: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CourseDetailDto {
    pub id: Uuid,
    pub title: String,
    pub slug: String,
    pub description: String,
    pub category_id: Option<Uuid>,
    pub category_name: Option<String>,
    pub level: String,
    pub duration_hours: i32,
    pub passing_score: f64,
    pub status: String,
    pub is_enrolled: bool,
    pub enrollment_id: Option<Uuid>,
    pub progress_percentage: f64,
    pub modules: Vec<CourseModuleDto>,
    pub assignments: Vec<AssignmentDto>,
    pub quizzes: Vec<CourseQuizDto>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateCourseRequest {
    #[validate(length(min = 4, max = 220))]
    pub title: String,
    pub category_id: Option<Uuid>,
    pub description: Option<String>,
    pub level: Option<String>,
    pub duration_hours: Option<i32>,
    pub passing_score: Option<f64>,
    pub status: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpdateCourseRequest {
    #[validate(length(min = 4, max = 220))]
    pub title: String,
    pub slug: Option<String>,
    pub category_id: Option<Uuid>,
    pub description: Option<String>,
    pub level: Option<String>,
    pub duration_hours: Option<i32>,
    pub passing_score: Option<f64>,
    pub status: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateModuleRequest {
    #[validate(length(min = 3, max = 220))]
    pub title: String,
    pub description: Option<String>,
    pub order_index: Option<i32>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpdateModuleRequest {
    #[validate(length(min = 3, max = 220))]
    pub title: String,
    pub description: Option<String>,
    pub order_index: Option<i32>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateLessonRequest {
    #[validate(length(min = 3, max = 220))]
    pub title: String,
    pub lesson_type: String,
    pub content_markdown: Option<String>,
    pub video_url: Option<String>,
    pub pdf_url: Option<String>,
    pub live_meeting_url: Option<String>,
    pub duration_minutes: Option<i32>,
    pub order_index: Option<i32>,
    pub is_preview: Option<bool>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpdateLessonRequest {
    pub module_id: Option<Uuid>,
    #[validate(length(min = 3, max = 220))]
    pub title: String,
    pub lesson_type: String,
    pub content_markdown: Option<String>,
    pub video_url: Option<String>,
    pub pdf_url: Option<String>,
    pub live_meeting_url: Option<String>,
    pub duration_minutes: Option<i32>,
    pub order_index: Option<i32>,
    pub is_preview: Option<bool>,
}

#[derive(Debug, Clone, Deserialize, Serialize, ToSchema)]
pub struct RubricCriterionInput {
    pub criterion_name: String,
    pub weight: f64,
    pub max_points: Option<f64>,
    pub description: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertAssignmentRequest {
    #[validate(length(min = 3, max = 220))]
    pub title: String,
    pub description: Option<String>,
    pub module_id: Option<Uuid>,
    pub deadline_at: Option<DateTime<Utc>>,
    pub max_score: Option<f64>,
    pub rubric_name: Option<String>,
    pub rubric_criteria: Option<Vec<RubricCriterionInput>>,
}

#[derive(Debug, Clone, Deserialize, Serialize, ToSchema)]
pub struct QuizQuestionInput {
    pub question_text: String,
    pub options: Vec<String>,
    pub correct_option_index: i32,
    pub explanation: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertQuizRequest {
    #[validate(length(min = 3, max = 220))]
    pub title: String,
    pub description: Option<String>,
    pub module_id: Option<Uuid>,
    pub passing_score: Option<f64>,
    pub time_limit_minutes: Option<i32>,
    pub questions: Vec<QuizQuestionInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct QuizQuestionManageDto {
    pub id: Uuid,
    pub question_text: String,
    pub options: Vec<String>,
    pub correct_option_index: i32,
    pub explanation: String,
    pub order_index: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct CourseQuizManageDto {
    pub id: Uuid,
    pub course_id: Uuid,
    pub module_id: Option<Uuid>,
    pub title: String,
    pub description: String,
    pub passing_score: f64,
    pub time_limit_minutes: i32,
    pub questions: Vec<QuizQuestionManageDto>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct LessonProgressRequest {
    pub watched_seconds: i32,
    pub completed: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct LessonProgressResultDto {
    pub lesson_id: Uuid,
    pub status: String,
    pub watched_seconds: i32,
    pub course_progress_percentage: f64,
    pub enrollment_status: String,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateDiscussionRequest {
    #[validate(length(min = 3, max = 3000))]
    pub body: String,
    pub lesson_id: Option<Uuid>,
    pub parent_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct SubmitAssignmentRequest {
    #[validate(length(min = 5, max = 5000))]
    pub submission_text: String,
    pub repo_or_demo_url: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CriterionGradeInput {
    pub criterion_id: Uuid,
    pub score: f64,
    pub feedback: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct GradeSubmissionRequest {
    pub criteria_scores: Vec<CriterionGradeInput>,
    pub feedback: Option<String>,
    pub status: Option<String>, // "graded" | "revision_needed"
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct QuizAnswerInput {
    pub question_id: Uuid,
    pub selected_index: i32,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct SubmitQuizRequest {
    pub answers: Vec<QuizAnswerInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct QuizQuestionReviewDto {
    pub question_id: Uuid,
    pub is_correct: bool,
    pub correct_option_index: i32,
    pub explanation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct QuizAttemptResultDto {
    pub attempt_id: Uuid,
    pub score: f64,
    pub passing_score: f64,
    pub passed: bool,
    pub correct_count: usize,
    pub total_questions: usize,
    pub reviews: Vec<QuizQuestionReviewDto>,
}

pub async fn list_course_categories(db: &DatabaseConnection) -> AppResult<Vec<CourseCategoryDto>> {
    let rows = db
        .query_all_raw(Statement::from_string(
            DbBackend::Postgres,
            "SELECT id, name, slug FROM course_categories ORDER BY name ASC".to_string(),
        ))
        .await?;
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(CourseCategoryDto {
            id: row.try_get("", "id")?,
            name: row.try_get("", "name")?,
            slug: row.try_get("", "slug")?,
        });
    }
    Ok(items)
}

fn is_course_manager(viewer: Option<&AuthUser>) -> bool {
    viewer
        .map(|u| {
            u.roles
                .iter()
                .any(|r| matches!(r.as_str(), "super_admin" | "admin" | "course_manager"))
        })
        .unwrap_or(false)
}

pub async fn list_courses(
    db: &DatabaseConnection,
    viewer: Option<&AuthUser>,
    query: &TableQuery,
    level_filter: Option<&str>,
    category_slug: Option<&str>,
    status_filter: Option<&str>,
) -> AppResult<(Vec<CourseListItemDto>, PaginationMeta)> {
    let is_manager = is_course_manager(viewer);
    let mut where_clauses = Vec::new();
    let mut params: Vec<Value> = Vec::new();

    if is_manager {
        if let Some(status) = status_filter {
            let trimmed = status.trim().to_lowercase();
            if ["draft", "published", "archived"].contains(&trimmed.as_str()) {
                params.push(trimmed.into());
                where_clauses.push(format!("c.status = ${}", params.len()));
            } else {
                where_clauses.push("c.status != 'archived'".to_string());
            }
        } else {
            where_clauses.push("c.status != 'archived'".to_string());
        }
    } else {
        where_clauses.push("c.status = 'published'".to_string());
    }

    if let Some(ref search) = query.search {
        let trimmed = search.trim();
        if !trimmed.is_empty() {
            params.push(format!("%{trimmed}%").into());
            let idx = params.len();
            where_clauses.push(format!("(c.title ILIKE ${idx} OR c.description ILIKE ${idx})"));
        }
    }

    if let Some(level) = level_filter {
        let trimmed = level.trim();
        if !trimmed.is_empty() && trimmed != "all" {
            params.push(trimmed.to_string().into());
            where_clauses.push(format!("c.level = ${}", params.len()));
        }
    }

    if let Some(cat) = category_slug {
        let trimmed = cat.trim();
        if !trimmed.is_empty() && trimmed != "all" {
            params.push(trimmed.to_string().into());
            where_clauses.push(format!("cc.slug = ${}", params.len()));
        }
    }

    let where_sql = where_clauses.join(" AND ");
    let count_sql = format!(
        "SELECT COUNT(*)::bigint AS total FROM courses c LEFT JOIN course_categories cc ON cc.id = c.category_id WHERE {where_sql}"
    );
    let count_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            count_sql,
            params.clone(),
        ))
        .await?;
    let total: i64 = count_row.map(|r| r.try_get("", "total").unwrap_or(0)).unwrap_or(0);

    let viewer_id = viewer.map(|u| u.user_id);
    params.push(viewer_id.into());
    let viewer_idx = params.len();
    params.push((query.normalized_per_page() as i64).into());
    let limit_idx = params.len();
    params.push((query.offset() as i64).into());
    let offset_idx = params.len();

    let data_sql = format!(
        r#"
        SELECT
            c.id, c.title, c.slug, c.description, c.category_id, c.level, c.duration_hours,
            c.passing_score::float8 AS passing_score, c.status, c.created_at,
            cc.name AS category_name, cc.slug AS category_slug,
            (SELECT COUNT(*)::bigint FROM course_modules cm WHERE cm.course_id = c.id) AS modules_count,
            (SELECT COUNT(*)::bigint FROM lessons l INNER JOIN course_modules cm ON cm.id = l.module_id WHERE cm.course_id = c.id) AS lessons_count,
            (SELECT COUNT(*)::bigint FROM enrollments e WHERE e.course_id = c.id) AS enrolled_count,
            EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.user_id = ${viewer_idx}) AS is_enrolled,
            COALESCE((SELECT e.progress_percentage::float8 FROM enrollments e WHERE e.course_id = c.id AND e.user_id = ${viewer_idx} LIMIT 1), 0.0) AS progress_percentage
        FROM courses c
        LEFT JOIN course_categories cc ON cc.id = c.category_id
        WHERE {where_sql}
        ORDER BY c.created_at DESC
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
        items.push(CourseListItemDto {
            id: row.try_get("", "id")?,
            title: row.try_get("", "title")?,
            slug: row.try_get("", "slug")?,
            description: row.try_get("", "description")?,
            category_id: row.try_get("", "category_id")?,
            category_name: row.try_get("", "category_name")?,
            category_slug: row.try_get("", "category_slug")?,
            level: row.try_get("", "level")?,
            duration_hours: row.try_get("", "duration_hours")?,
            passing_score: row.try_get("", "passing_score")?,
            status: row.try_get("", "status")?,
            modules_count: row.try_get("", "modules_count")?,
            lessons_count: row.try_get("", "lessons_count")?,
            enrolled_count: row.try_get("", "enrolled_count")?,
            is_enrolled: row.try_get("", "is_enrolled")?,
            progress_percentage: row.try_get("", "progress_percentage")?,
            created_at: row.try_get("", "created_at")?,
        });
    }

    let meta = PaginationMeta::new(query.normalized_page(), query.normalized_per_page(), total as u64);
    Ok((items, meta))
}

pub async fn create_course(
    db: &DatabaseConnection,
    user: &AuthUser,
    req: CreateCourseRequest,
) -> AppResult<CourseDetailDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data course tidak valid: {e}")))?;

    let level = req.level.unwrap_or_else(|| "beginner".to_string()).to_lowercase();
    if !["beginner", "intermediate", "advanced"].contains(&level.as_str()) {
        return Err(AppError::Validation("Level harus beginner, intermediate, atau advanced".to_string()));
    }
    let status = req
        .status
        .unwrap_or_else(|| "published".to_string())
        .trim()
        .to_lowercase();
    if !["draft", "published"].contains(&status.as_str()) {
        return Err(AppError::Validation(
            "Status course harus draft atau published".to_string(),
        ));
    }
    let duration_hours = req.duration_hours.unwrap_or(8);
    if duration_hours < 1 {
        return Err(AppError::Validation("Durasi course minimal 1 jam".to_string()));
    }
    let passing_score = req.passing_score.unwrap_or(75.0);
    if !(0.0..=100.0).contains(&passing_score) {
        return Err(AppError::Validation(
            "Passing score harus antara 0 dan 100".to_string(),
        ));
    }

    let id = Uuid::now_v7();
    let id_simple = id.simple().to_string();
    let base_slug = slugify(&req.title);
    let slug = format!("{base_slug}-{}", &id_simple[id_simple.len() - 6..]);

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO courses (id, category_id, created_by, title, slug, description, level, duration_hours, passing_score, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        "#,
        [
            id.into(),
            req.category_id.into(),
            user.user_id.into(),
            req.title.trim().into(),
            slug.clone().into(),
            req.description.unwrap_or_default().into(),
            level.into(),
            duration_hours.into(),
            passing_score.into(),
            status.into(),
        ],
    ))
    .await?;

    get_course_detail(db, Some(user), &slug).await
}

pub async fn update_course(
    db: &DatabaseConnection,
    user: &AuthUser,
    course_id: Uuid,
    req: UpdateCourseRequest,
) -> AppResult<CourseDetailDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data course tidak valid: {e}")))?;

    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT slug, description, level, duration_hours,
                   passing_score::float8 AS passing_score, status
            FROM courses
            WHERE id = $1
            "#,
            [course_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Course tidak ditemukan".to_string()))?;

    let existing_slug: String = existing.try_get("", "slug")?;
    let existing_desc: String = existing.try_get("", "description")?;
    let existing_level: String = existing.try_get("", "level")?;
    let existing_duration: i32 = existing.try_get("", "duration_hours")?;
    let existing_passing: f64 = existing.try_get("", "passing_score")?;
    let existing_status: String = existing.try_get("", "status")?;

    let level = req.level.unwrap_or(existing_level).trim().to_lowercase();
    if !["beginner", "intermediate", "advanced"].contains(&level.as_str()) {
        return Err(AppError::Validation(
            "Level harus beginner, intermediate, atau advanced".to_string(),
        ));
    }

    let status = req.status.unwrap_or(existing_status).trim().to_lowercase();
    if !["draft", "published", "archived"].contains(&status.as_str()) {
        return Err(AppError::Validation(
            "Status course harus draft, published, atau archived".to_string(),
        ));
    }

    let duration_hours = req.duration_hours.unwrap_or(existing_duration);
    if duration_hours < 1 {
        return Err(AppError::Validation("Durasi course minimal 1 jam".to_string()));
    }

    let passing_score = req.passing_score.unwrap_or(existing_passing);
    if !(0.0..=100.0).contains(&passing_score) {
        return Err(AppError::Validation(
            "Passing score harus antara 0 dan 100".to_string(),
        ));
    }

    let final_slug = match req.slug.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw_slug) => {
            let cleaned = slugify(raw_slug);
            if cleaned.is_empty() {
                return Err(AppError::Validation("Slug course tidak valid".to_string()));
            }
            let conflict = db
                .query_one_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "SELECT id FROM courses WHERE slug = $1 AND id != $2",
                    [cleaned.clone().into(), course_id.into()],
                ))
                .await?;
            if conflict.is_some() {
                return Err(AppError::Conflict(format!(
                    "Slug '{cleaned}' sudah digunakan oleh course lain"
                )));
            }
            cleaned
        }
        None => existing_slug,
    };

    let description = req.description.unwrap_or(existing_desc);

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE courses
        SET title = $1, slug = $2, category_id = $3, description = $4,
            level = $5, duration_hours = $6, passing_score = $7, status = $8,
            updated_at = NOW()
        WHERE id = $9
        "#,
        [
            req.title.trim().into(),
            final_slug.clone().into(),
            req.category_id.into(),
            description.into(),
            level.into(),
            duration_hours.into(),
            passing_score.into(),
            status.into(),
            course_id.into(),
        ],
    ))
    .await?;

    get_course_detail(db, Some(user), &final_slug).await
}

pub async fn delete_course(
    db: &DatabaseConnection,
    user: &AuthUser,
    course_id: Uuid,
) -> AppResult<()> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "UPDATE courses SET status = 'archived', updated_at = NOW() WHERE id = $1 AND status != 'archived'",
            [course_id.into()],
        ))
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Course tidak ditemukan".to_string()));
    }
    Ok(())
}

pub async fn get_course_detail(
    db: &DatabaseConnection,
    viewer: Option<&AuthUser>,
    slug: &str,
) -> AppResult<CourseDetailDto> {
    let crow = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT c.id, c.title, c.slug, c.description, c.category_id, c.level, c.duration_hours,
                   c.passing_score::float8 AS passing_score, c.status,
                   cc.name AS category_name
            FROM courses c
            LEFT JOIN course_categories cc ON cc.id = c.category_id
            WHERE c.slug = $1 AND c.status != 'archived'
            "#,
            [slug.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Course tidak ditemukan".to_string()))?;

    let course_status: String = crow.try_get("", "status")?;
    if course_status == "draft" && !is_course_manager(viewer) {
        return Err(AppError::NotFound("Course tidak ditemukan".to_string()));
    }

    let course_id: Uuid = crow.try_get("", "id")?;

    // Check enrollment
    let (mut is_enrolled, mut enrollment_id, mut progress_percentage) = (false, None, 0.0);
    if let Some(u) = viewer {
        if let Some(erow) = db
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id, progress_percentage::float8 AS progress_percentage FROM enrollments WHERE user_id = $1 AND course_id = $2",
                [u.user_id.into(), course_id.into()],
            ))
            .await?
        {
            is_enrolled = true;
            enrollment_id = Some(erow.try_get("", "id")?);
            progress_percentage = erow.try_get("", "progress_percentage")?;
        }
    }

    // Load modules & lessons
    let mod_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, title, description, order_index FROM course_modules WHERE course_id = $1 ORDER BY order_index ASC, created_at ASC",
            [course_id.into()],
        ))
        .await?;

    let mut modules = Vec::with_capacity(mod_rows.len());
    for mr in mod_rows {
        let mod_id: Uuid = mr.try_get("", "id")?;
        let lesson_rows = db
            .query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                r#"
                SELECT
                    l.id, l.module_id, l.title, l.lesson_type, l.content_markdown,
                    l.video_provider, l.video_external_id, l.video_url, l.pdf_url, l.live_meeting_url,
                    l.duration_minutes, l.order_index, l.is_preview,
                    COALESCE(lp.status, 'not_started') AS progress_status,
                    COALESCE(lp.watched_seconds, 0) AS watched_seconds
                FROM lessons l
                LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.enrollment_id = $2
                WHERE l.module_id = $1
                ORDER BY l.order_index ASC, l.created_at ASC
                "#,
                [mod_id.into(), enrollment_id.into()],
            ))
            .await?;

        let mut lessons = Vec::with_capacity(lesson_rows.len());
        for lr in lesson_rows {
            lessons.push(LessonDto {
                id: lr.try_get("", "id")?,
                module_id: lr.try_get("", "module_id")?,
                title: lr.try_get("", "title")?,
                lesson_type: lr.try_get("", "lesson_type")?,
                content_markdown: lr.try_get("", "content_markdown")?,
                video_provider: lr.try_get("", "video_provider")?,
                video_external_id: lr.try_get("", "video_external_id")?,
                video_url: lr.try_get("", "video_url")?,
                pdf_url: lr.try_get("", "pdf_url")?,
                live_meeting_url: lr.try_get("", "live_meeting_url")?,
                duration_minutes: lr.try_get("", "duration_minutes")?,
                order_index: lr.try_get("", "order_index")?,
                is_preview: lr.try_get("", "is_preview")?,
                progress_status: lr.try_get("", "progress_status")?,
                watched_seconds: lr.try_get("", "watched_seconds")?,
            });
        }

        modules.push(CourseModuleDto {
            id: mod_id,
            title: mr.try_get("", "title")?,
            description: mr.try_get("", "description")?,
            order_index: mr.try_get("", "order_index")?,
            lessons,
        });
    }

    // Load Assignments + Rubric Criteria + Viewer Submission
    let assign_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT a.id, a.title, a.description, a.deadline_at, a.max_score::float8 AS max_score,
                   a.rubric_id, r.name AS rubric_name
            FROM assignments a
            LEFT JOIN rubrics r ON r.id = a.rubric_id
            WHERE a.course_id = $1
            ORDER BY a.created_at ASC
            "#,
            [course_id.into()],
        ))
        .await?;

    let mut assignments = Vec::with_capacity(assign_rows.len());
    for ar in assign_rows {
        let aid: Uuid = ar.try_get("", "id")?;
        let rubric_id: Option<Uuid> = ar.try_get("", "rubric_id")?;
        let mut rubric_criteria = Vec::new();

        if let Some(rid) = rubric_id {
            let crit_rows = db
                .query_all_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "SELECT id, criterion_name, weight::float8 AS weight, max_points::float8 AS max_points, description, order_index FROM rubric_criteria WHERE rubric_id = $1 ORDER BY order_index ASC",
                    [rid.into()],
                ))
                .await?;
            for cr in crit_rows {
                rubric_criteria.push(RubricCriterionDto {
                    id: cr.try_get("", "id")?,
                    criterion_name: cr.try_get("", "criterion_name")?,
                    weight: cr.try_get("", "weight")?,
                    max_points: cr.try_get("", "max_points")?,
                    description: cr.try_get("", "description")?,
                    order_index: cr.try_get("", "order_index")?,
                });
            }
        }

        let mut my_submission = None;
        if let Some(u) = viewer {
            if let Some(srow) = db
                .query_one_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    r#"
                    SELECT s.id, s.assignment_id, s.user_id, u.full_name AS user_name,
                           s.submission_text, s.repo_or_demo_url, s.score::float8 AS score,
                           s.feedback, s.status, s.submitted_at, s.graded_at
                    FROM submissions s
                    INNER JOIN users u ON u.id = s.user_id
                    WHERE s.assignment_id = $1 AND s.user_id = $2
                    "#,
                    [aid.into(), u.user_id.into()],
                ))
                .await?
            {
                my_submission = Some(SubmissionDto {
                    id: srow.try_get("", "id")?,
                    assignment_id: srow.try_get("", "assignment_id")?,
                    user_id: srow.try_get("", "user_id")?,
                    user_name: srow.try_get("", "user_name")?,
                    submission_text: srow.try_get("", "submission_text")?,
                    repo_or_demo_url: srow.try_get("", "repo_or_demo_url")?,
                    score: srow.try_get("", "score")?,
                    feedback: srow.try_get("", "feedback")?,
                    status: srow.try_get("", "status")?,
                    submitted_at: srow.try_get("", "submitted_at")?,
                    graded_at: srow.try_get("", "graded_at")?,
                });
            }
        }

        assignments.push(AssignmentDto {
            id: aid,
            title: ar.try_get("", "title")?,
            description: ar.try_get("", "description")?,
            deadline_at: ar.try_get("", "deadline_at")?,
            max_score: ar.try_get("", "max_score")?,
            rubric_name: ar.try_get("", "rubric_name")?,
            rubric_criteria,
            my_submission,
        });
    }

    // Load Basic Quizzes (NEVER leak correct_option_index to client!)
    let quiz_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, title, description, passing_score::float8 AS passing_score, time_limit_minutes FROM lms_quizzes WHERE course_id = $1 ORDER BY created_at ASC",
            [course_id.into()],
        ))
        .await?;

    let mut quizzes = Vec::with_capacity(quiz_rows.len());
    for qr in quiz_rows {
        let qid: Uuid = qr.try_get("", "id")?;
        let question_rows = db
            .query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id, question_text, options_json, order_index FROM lms_quiz_questions WHERE quiz_id = $1 ORDER BY order_index ASC",
                [qid.into()],
            ))
            .await?;

        let mut questions = Vec::with_capacity(question_rows.len());
        for qrow in question_rows {
            let opts_val: serde_json::Value = qrow.try_get("", "options_json")?;
            let options: Vec<String> = serde_json::from_value(opts_val).unwrap_or_default();
            questions.push(QuizQuestionPublicDto {
                id: qrow.try_get("", "id")?,
                question_text: qrow.try_get("", "question_text")?,
                options,
                order_index: qrow.try_get("", "order_index")?,
            });
        }

        let (mut best_score, mut passed) = (None, false);
        if let Some(u) = viewer {
            if let Some(arow) = db
                .query_one_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "SELECT MAX(score)::float8 AS best_score, BOOL_OR(passed) AS passed FROM lms_quiz_attempts WHERE quiz_id = $1 AND user_id = $2",
                    [qid.into(), u.user_id.into()],
                ))
                .await?
            {
                best_score = arow.try_get("", "best_score").ok();
                passed = arow.try_get::<Option<bool>>("", "passed").ok().flatten().unwrap_or(false);
            }
        }

        quizzes.push(CourseQuizDto {
            id: qid,
            title: qr.try_get("", "title")?,
            description: qr.try_get("", "description")?,
            passing_score: qr.try_get("", "passing_score")?,
            time_limit_minutes: qr.try_get("", "time_limit_minutes")?,
            questions,
            best_score,
            passed,
        });
    }

    Ok(CourseDetailDto {
        id: course_id,
        title: crow.try_get("", "title")?,
        slug: crow.try_get("", "slug")?,
        description: crow.try_get("", "description")?,
        category_id: crow.try_get("", "category_id")?,
        category_name: crow.try_get("", "category_name")?,
        level: crow.try_get("", "level")?,
        duration_hours: crow.try_get("", "duration_hours")?,
        passing_score: crow.try_get("", "passing_score")?,
        status: course_status,
        is_enrolled,
        enrollment_id,
        progress_percentage,
        modules,
        assignments,
        quizzes,
    })
}

pub async fn create_module(
    db: &DatabaseConnection,
    user: &AuthUser,
    course_id: Uuid,
    req: CreateModuleRequest,
) -> AppResult<CourseModuleDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data modul tidak valid: {e}")))?;

    let id = Uuid::now_v7();
    let desc = req.description.unwrap_or_default();
    let order_index = req.order_index.unwrap_or(1);

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO course_modules (id, course_id, title, description, order_index) VALUES ($1, $2, $3, $4, $5)",
        [id.into(), course_id.into(), req.title.trim().into(), desc.clone().into(), order_index.into()],
    ))
    .await?;

    Ok(CourseModuleDto {
        id,
        title: req.title.trim().to_string(),
        description: desc,
        order_index,
        lessons: vec![],
    })
}

pub async fn update_module(
    db: &DatabaseConnection,
    user: &AuthUser,
    module_id: Uuid,
    req: UpdateModuleRequest,
) -> AppResult<CourseModuleDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data modul tidak valid: {e}")))?;

    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT description, order_index FROM course_modules WHERE id = $1",
            [module_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Modul tidak ditemukan".to_string()))?;

    let existing_desc: String = existing.try_get("", "description")?;
    let existing_order: i32 = existing.try_get("", "order_index")?;
    let desc = req.description.unwrap_or(existing_desc);
    let order_index = req.order_index.unwrap_or(existing_order).max(1);

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "UPDATE course_modules SET title = $1, description = $2, order_index = $3 WHERE id = $4",
        [
            req.title.trim().into(),
            desc.clone().into(),
            order_index.into(),
            module_id.into(),
        ],
    ))
    .await?;

    let lesson_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT id, module_id, title, lesson_type, content_markdown,
                   video_provider, video_external_id, video_url, pdf_url, live_meeting_url,
                   duration_minutes, order_index, is_preview
            FROM lessons
            WHERE module_id = $1
            ORDER BY order_index ASC, created_at ASC
            "#,
            [module_id.into()],
        ))
        .await?;

    let mut lessons = Vec::with_capacity(lesson_rows.len());
    for lr in lesson_rows {
        lessons.push(LessonDto {
            id: lr.try_get("", "id")?,
            module_id: lr.try_get("", "module_id")?,
            title: lr.try_get("", "title")?,
            lesson_type: lr.try_get("", "lesson_type")?,
            content_markdown: lr.try_get("", "content_markdown")?,
            video_provider: lr.try_get("", "video_provider")?,
            video_external_id: lr.try_get("", "video_external_id")?,
            video_url: lr.try_get("", "video_url")?,
            pdf_url: lr.try_get("", "pdf_url")?,
            live_meeting_url: lr.try_get("", "live_meeting_url")?,
            duration_minutes: lr.try_get("", "duration_minutes")?,
            order_index: lr.try_get("", "order_index")?,
            is_preview: lr.try_get("", "is_preview")?,
            progress_status: "not_started".to_string(),
            watched_seconds: 0,
        });
    }

    Ok(CourseModuleDto {
        id: module_id,
        title: req.title.trim().to_string(),
        description: desc,
        order_index,
        lessons,
    })
}

pub async fn delete_module(
    db: &DatabaseConnection,
    user: &AuthUser,
    module_id: Uuid,
) -> AppResult<()> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM course_modules WHERE id = $1",
            [module_id.into()],
        ))
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Modul tidak ditemukan".to_string()));
    }
    Ok(())
}

pub async fn create_lesson(
    db: &DatabaseConnection,
    user: &AuthUser,
    module_id: Uuid,
    req: CreateLessonRequest,
) -> AppResult<LessonDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data lesson tidak valid: {e}")))?;

    if !["youtube_video", "pdf", "article", "live_link"].contains(&req.lesson_type.as_str()) {
        return Err(AppError::Validation("lesson_type harus youtube_video, pdf, article, atau live_link".to_string()));
    }

    let (video_provider, video_external_id) = if req.lesson_type == "youtube_video" {
        let url = req
            .video_url
            .as_deref()
            .ok_or_else(|| AppError::Validation("video_url YouTube wajib diisi untuk tipe youtube_video".to_string()))?;
        let yt_id = extract_youtube_id(url)
            .ok_or_else(|| AppError::Validation("URL/ID YouTube tidak valid (gunakan youtube.com/watch?v=... atau youtu.be/...)".to_string()))?;
        (Some("youtube".to_string()), Some(yt_id))
    } else {
        (None, None)
    };

    let id = Uuid::now_v7();
    let duration_minutes = req.duration_minutes.unwrap_or(10);
    let order_index = req.order_index.unwrap_or(1);
    let is_preview = req.is_preview.unwrap_or(false);

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO lessons (id, module_id, title, lesson_type, content_markdown, video_provider, video_external_id, video_url, pdf_url, live_meeting_url, duration_minutes, order_index, is_preview)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        "#,
        [
            id.into(),
            module_id.into(),
            req.title.trim().into(),
            req.lesson_type.clone().into(),
            req.content_markdown.clone().into(),
            video_provider.clone().into(),
            video_external_id.clone().into(),
            req.video_url.clone().into(),
            req.pdf_url.clone().into(),
            req.live_meeting_url.clone().into(),
            duration_minutes.into(),
            order_index.into(),
            is_preview.into(),
        ],
    ))
    .await?;

    Ok(LessonDto {
        id,
        module_id,
        title: req.title.trim().to_string(),
        lesson_type: req.lesson_type,
        content_markdown: req.content_markdown,
        video_provider,
        video_external_id,
        video_url: req.video_url,
        pdf_url: req.pdf_url,
        live_meeting_url: req.live_meeting_url,
        duration_minutes,
        order_index,
        is_preview,
        progress_status: "not_started".to_string(),
        watched_seconds: 0,
    })
}

pub async fn update_lesson(
    db: &DatabaseConnection,
    user: &AuthUser,
    lesson_id: Uuid,
    req: UpdateLessonRequest,
) -> AppResult<LessonDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data lesson tidak valid: {e}")))?;

    if !["youtube_video", "pdf", "article", "live_link"].contains(&req.lesson_type.as_str()) {
        return Err(AppError::Validation(
            "lesson_type harus youtube_video, pdf, article, atau live_link".to_string(),
        ));
    }

    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT l.module_id, l.duration_minutes, l.order_index, l.is_preview, cm.course_id
            FROM lessons l
            INNER JOIN course_modules cm ON cm.id = l.module_id
            WHERE l.id = $1
            "#,
            [lesson_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Lesson tidak ditemukan".to_string()))?;

    let existing_module_id: Uuid = existing.try_get("", "module_id")?;
    let existing_course_id: Uuid = existing.try_get("", "course_id")?;
    let existing_duration: i32 = existing.try_get("", "duration_minutes")?;
    let existing_order: i32 = existing.try_get("", "order_index")?;
    let existing_preview: bool = existing.try_get("", "is_preview")?;

    let target_module_id = match req.module_id {
        Some(mid) if mid != existing_module_id => {
            let mrow = db
                .query_one_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "SELECT course_id FROM course_modules WHERE id = $1",
                    [mid.into()],
                ))
                .await?
                .ok_or_else(|| AppError::NotFound("Modul tujuan tidak ditemukan".to_string()))?;
            let target_course_id: Uuid = mrow.try_get("", "course_id")?;
            if target_course_id != existing_course_id {
                return Err(AppError::Validation(
                    "Modul tujuan harus berada pada course yang sama".to_string(),
                ));
            }
            mid
        }
        _ => existing_module_id,
    };

    let (video_provider, video_external_id, video_url) = if req.lesson_type == "youtube_video" {
        let url = req
            .video_url
            .as_deref()
            .ok_or_else(|| AppError::Validation("video_url YouTube wajib diisi untuk tipe youtube_video".to_string()))?;
        let yt_id = extract_youtube_id(url)
            .ok_or_else(|| AppError::Validation("URL/ID YouTube tidak valid (gunakan youtube.com/watch?v=... atau youtu.be/...)".to_string()))?;
        (
            Some("youtube".to_string()),
            Some(yt_id),
            Some(url.trim().to_string()),
        )
    } else {
        (None, None, None)
    };

    let pdf_url = if req.lesson_type == "pdf" {
        req.pdf_url.filter(|s| !s.trim().is_empty())
    } else {
        None
    };
    let live_meeting_url = if req.lesson_type == "live_link" {
        req.live_meeting_url.filter(|s| !s.trim().is_empty())
    } else {
        None
    };

    let duration_minutes = req.duration_minutes.unwrap_or(existing_duration).max(1);
    let order_index = req.order_index.unwrap_or(existing_order).max(1);
    let is_preview = req.is_preview.unwrap_or(existing_preview);

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE lessons
        SET module_id = $1, title = $2, lesson_type = $3, content_markdown = $4,
            video_provider = $5, video_external_id = $6, video_url = $7,
            pdf_url = $8, live_meeting_url = $9, duration_minutes = $10,
            order_index = $11, is_preview = $12
        WHERE id = $13
        "#,
        [
            target_module_id.into(),
            req.title.trim().into(),
            req.lesson_type.clone().into(),
            req.content_markdown.clone().into(),
            video_provider.clone().into(),
            video_external_id.clone().into(),
            video_url.clone().into(),
            pdf_url.clone().into(),
            live_meeting_url.clone().into(),
            duration_minutes.into(),
            order_index.into(),
            is_preview.into(),
            lesson_id.into(),
        ],
    ))
    .await?;

    Ok(LessonDto {
        id: lesson_id,
        module_id: target_module_id,
        title: req.title.trim().to_string(),
        lesson_type: req.lesson_type,
        content_markdown: req.content_markdown,
        video_provider,
        video_external_id,
        video_url,
        pdf_url,
        live_meeting_url,
        duration_minutes,
        order_index,
        is_preview,
        progress_status: "not_started".to_string(),
        watched_seconds: 0,
    })
}

pub async fn delete_lesson(
    db: &DatabaseConnection,
    user: &AuthUser,
    lesson_id: Uuid,
) -> AppResult<()> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM lessons WHERE id = $1",
            [lesson_id.into()],
        ))
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Lesson tidak ditemukan".to_string()));
    }
    Ok(())
}

pub async fn enroll_course(
    db: &DatabaseConnection,
    user: &AuthUser,
    course_id: Uuid,
) -> AppResult<serde_json::Value> {
    let exists = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, title FROM courses WHERE id = $1",
            [course_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Course tidak ditemukan".to_string()))?;
    let course_title: String = exists.try_get("", "title")?;

    let eid = Uuid::now_v7();
    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO enrollments (id, user_id, course_id, progress_percentage, status)
        VALUES ($1, $2, $3, 0.0, 'active')
        ON CONFLICT (user_id, course_id) DO NOTHING
        "#,
        [eid.into(), user.user_id.into(), course_id.into()],
    ))
    .await?;

    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, progress_percentage::float8 AS progress_percentage, status FROM enrollments WHERE user_id = $1 AND course_id = $2",
            [user.user_id.into(), course_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal memuat enrollment".to_string()))?;

    let _ = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO activity_logs (id, user_id, action, module, entity_type, entity_id) VALUES ($1, $2, $3, 'GM-LEARN', 'enrollment', $4)",
            [
                Uuid::now_v7().into(),
                user.user_id.into(),
                format!("Mendaftar pada course: {course_title}").into(),
                course_id.into(),
            ],
        ))
        .await;

    Ok(serde_json::json!({
        "enrollment_id": row.try_get::<Uuid>("", "id")?,
        "course_id": course_id,
        "progress_percentage": row.try_get::<f64>("", "progress_percentage")?,
        "status": row.try_get::<String>("", "status")?,
    }))
}

pub async fn update_lesson_progress(
    db: &DatabaseConnection,
    user: &AuthUser,
    lesson_id: Uuid,
    req: LessonProgressRequest,
) -> AppResult<LessonProgressResultDto> {
    let lesson_row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT l.id, l.duration_minutes, cm.course_id
            FROM lessons l
            INNER JOIN course_modules cm ON cm.id = l.module_id
            WHERE l.id = $1
            "#,
            [lesson_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Lesson tidak ditemukan".to_string()))?;

    let course_id: Uuid = lesson_row.try_get("", "course_id")?;
    let duration_minutes: i32 = lesson_row.try_get("", "duration_minutes")?;

    let txn = db.begin().await?;

    // Ensure enrolled (auto-enroll if needed for smooth UX)
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "INSERT INTO enrollments (id, user_id, course_id, progress_percentage, status) VALUES ($1, $2, $3, 0.0, 'active') ON CONFLICT (user_id, course_id) DO NOTHING",
        [Uuid::now_v7().into(), user.user_id.into(), course_id.into()],
    ))
    .await?;

    let erow = txn
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM enrollments WHERE user_id = $1 AND course_id = $2",
            [user.user_id.into(), course_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Enrollment tidak ditemukan".to_string()))?;
    let enrollment_id: Uuid = erow.try_get("", "id")?;

    let threshold_seconds = ((duration_minutes.max(1) as f64) * 60.0 * 0.85) as i32;
    let is_completed = req.completed.unwrap_or(false) || req.watched_seconds >= threshold_seconds;
    let next_status = if is_completed {
        "completed"
    } else if req.watched_seconds > 0 {
        "in_progress"
    } else {
        "not_started"
    };

    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO lesson_progress (id, enrollment_id, lesson_id, status, watched_seconds, completed_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, CASE WHEN $4 = 'completed' THEN NOW() ELSE NULL END, NOW())
        ON CONFLICT (enrollment_id, lesson_id) DO UPDATE
        SET
            watched_seconds = GREATEST(lesson_progress.watched_seconds, EXCLUDED.watched_seconds),
            status = CASE WHEN lesson_progress.status = 'completed' OR EXCLUDED.status = 'completed' THEN 'completed' ELSE EXCLUDED.status END,
            completed_at = COALESCE(lesson_progress.completed_at, EXCLUDED.completed_at),
            updated_at = NOW()
        "#,
        [
            Uuid::now_v7().into(),
            enrollment_id.into(),
            lesson_id.into(),
            next_status.into(),
            req.watched_seconds.max(0).into(),
        ],
    ))
    .await?;

    // Recalculate course enrollment progress percentage transactionally
    let stats_row = txn
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT
                (SELECT COUNT(*)::bigint FROM lessons l INNER JOIN course_modules cm ON cm.id = l.module_id WHERE cm.course_id = $1) AS total_lessons,
                (SELECT COUNT(*)::bigint FROM lesson_progress lp WHERE lp.enrollment_id = $2 AND lp.status = 'completed') AS completed_lessons
            "#,
            [course_id.into(), enrollment_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal menghitung progres".to_string()))?;

    let total_lessons: i64 = stats_row.try_get("", "total_lessons")?;
    let completed_lessons: i64 = stats_row.try_get("", "completed_lessons")?;
    let pct = if total_lessons > 0 {
        ((completed_lessons as f64 / total_lessons as f64) * 100.0 * 100.0).round() / 100.0
    } else {
        0.0
    };
    let enroll_status = if pct >= 100.0 { "completed" } else { "active" };

    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE enrollments
        SET progress_percentage = $1,
            status = $2,
            completed_at = CASE WHEN $2 = 'completed' THEN COALESCE(completed_at, NOW()) ELSE completed_at END
        WHERE id = $3
        "#,
        [pct.into(), enroll_status.into(), enrollment_id.into()],
    ))
    .await?;

    txn.commit().await?;

    // Auto-issue E-Sertifikat when the course reaches 100% completion.
    if enroll_status == "completed" {
        let _ = certificate_service::issue_for_course(db, user.user_id, course_id).await;
    }

    Ok(LessonProgressResultDto {
        lesson_id,
        status: next_status.to_string(),
        watched_seconds: req.watched_seconds.max(0),
        course_progress_percentage: pct,
        enrollment_status: enroll_status.to_string(),
    })
}

pub async fn list_discussions(db: &DatabaseConnection, course_id: Uuid) -> AppResult<Vec<DiscussionDto>> {
    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT
                cd.id, cd.course_id, cd.lesson_id, cd.user_id, u.full_name AS user_name,
                COALESCE((SELECT r.code FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id LIMIT 1), 'student') AS user_role,
                cd.parent_id, cd.body, cd.is_resolved, cd.created_at
            FROM course_discussions cd
            INNER JOIN users u ON u.id = cd.user_id
            WHERE cd.course_id = $1
            ORDER BY cd.created_at ASC
            "#,
            [course_id.into()],
        ))
        .await?;

    let mut items = Vec::with_capacity(rows.len());
    for r in rows {
        items.push(DiscussionDto {
            id: r.try_get("", "id")?,
            course_id: r.try_get("", "course_id")?,
            lesson_id: r.try_get("", "lesson_id")?,
            user_id: r.try_get("", "user_id")?,
            user_name: r.try_get("", "user_name")?,
            user_role: r.try_get("", "user_role")?,
            parent_id: r.try_get("", "parent_id")?,
            body: r.try_get("", "body")?,
            is_resolved: r.try_get("", "is_resolved")?,
            created_at: r.try_get("", "created_at")?,
        });
    }
    Ok(items)
}

pub async fn create_discussion(
    db: &DatabaseConnection,
    user: &AuthUser,
    course_id: Uuid,
    req: CreateDiscussionRequest,
) -> AppResult<DiscussionDto> {
    req.validate()
        .map_err(|e| AppError::Validation(format!("Pesan diskusi tidak valid: {e}")))?;

    let id = Uuid::now_v7();
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO course_discussions (id, course_id, lesson_id, user_id, parent_id, body, is_resolved)
            VALUES ($1, $2, $3, $4, $5, $6, FALSE)
            RETURNING id, course_id, lesson_id, user_id, parent_id, body, is_resolved, created_at
            "#,
            [
                id.into(),
                course_id.into(),
                req.lesson_id.into(),
                user.user_id.into(),
                req.parent_id.into(),
                req.body.trim().into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal mengirim diskusi".to_string()))?;

    Ok(DiscussionDto {
        id: row.try_get("", "id")?,
        course_id: row.try_get("", "course_id")?,
        lesson_id: row.try_get("", "lesson_id")?,
        user_id: row.try_get("", "user_id")?,
        user_name: user.full_name.clone(),
        user_role: user.roles.first().cloned().unwrap_or_else(|| "student".to_string()),
        parent_id: row.try_get("", "parent_id")?,
        body: row.try_get("", "body")?,
        is_resolved: row.try_get("", "is_resolved")?,
        created_at: row.try_get("", "created_at")?,
    })
}

pub async fn submit_assignment(
    db: &DatabaseConnection,
    user: &AuthUser,
    assignment_id: Uuid,
    req: SubmitAssignmentRequest,
) -> AppResult<SubmissionDto> {
    req.validate()
        .map_err(|e| AppError::Validation(format!("Isi pengumpulan tugas tidak valid: {e}")))?;

    let id = Uuid::now_v7();
    let row = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO submissions (id, assignment_id, user_id, submission_text, repo_or_demo_url, status, submitted_at)
            VALUES ($1, $2, $3, $4, $5, 'submitted', NOW())
            ON CONFLICT (assignment_id, user_id) DO UPDATE
            SET submission_text = EXCLUDED.submission_text,
                repo_or_demo_url = EXCLUDED.repo_or_demo_url,
                status = 'submitted',
                submitted_at = NOW()
            RETURNING id, assignment_id, user_id, submission_text, repo_or_demo_url, score::float8 AS score, feedback, status, submitted_at, graded_at
            "#,
            [
                id.into(),
                assignment_id.into(),
                user.user_id.into(),
                req.submission_text.trim().into(),
                req.repo_or_demo_url.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::Internal("Gagal mengumpulkan tugas".to_string()))?;

    Ok(SubmissionDto {
        id: row.try_get("", "id")?,
        assignment_id: row.try_get("", "assignment_id")?,
        user_id: row.try_get("", "user_id")?,
        user_name: user.full_name.clone(),
        submission_text: row.try_get("", "submission_text")?,
        repo_or_demo_url: row.try_get("", "repo_or_demo_url")?,
        score: row.try_get("", "score")?,
        feedback: row.try_get("", "feedback")?,
        status: row.try_get("", "status")?,
        submitted_at: row.try_get("", "submitted_at")?,
        graded_at: row.try_get("", "graded_at")?,
    })
}

pub async fn list_assignment_submissions(
    db: &DatabaseConnection,
    user: &AuthUser,
    assignment_id: Uuid,
) -> AppResult<Vec<SubmissionDto>> {
    require_any_role(user, &["super_admin", "admin", "course_manager", "mentor", "school_admin"])?;

    let rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT s.id, s.assignment_id, s.user_id, u.full_name AS user_name,
                   s.submission_text, s.repo_or_demo_url, s.score::float8 AS score,
                   s.feedback, s.status, s.submitted_at, s.graded_at
            FROM submissions s
            INNER JOIN users u ON u.id = s.user_id
            WHERE s.assignment_id = $1
            ORDER BY s.submitted_at DESC
            "#,
            [assignment_id.into()],
        ))
        .await?;

    let mut items = Vec::with_capacity(rows.len());
    for r in rows {
        items.push(SubmissionDto {
            id: r.try_get("", "id")?,
            assignment_id: r.try_get("", "assignment_id")?,
            user_id: r.try_get("", "user_id")?,
            user_name: r.try_get("", "user_name")?,
            submission_text: r.try_get("", "submission_text")?,
            repo_or_demo_url: r.try_get("", "repo_or_demo_url")?,
            score: r.try_get("", "score")?,
            feedback: r.try_get("", "feedback")?,
            status: r.try_get("", "status")?,
            submitted_at: r.try_get("", "submitted_at")?,
            graded_at: r.try_get("", "graded_at")?,
        });
    }
    Ok(items)
}

pub async fn grade_submission(
    db: &DatabaseConnection,
    user: &AuthUser,
    submission_id: Uuid,
    req: GradeSubmissionRequest,
) -> AppResult<SubmissionDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager", "mentor"])?;
    if req.criteria_scores.is_empty() {
        return Err(AppError::Validation("Minimal satu kriteria rubrik wajib dinilai".to_string()));
    }

    let txn = db.begin().await?;
    let mut weighted_sum = 0.0f64;
    let mut total_weight = 0.0f64;

    for cs in &req.criteria_scores {
        let crow = txn
            .query_one_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT weight::float8 AS weight, max_points::float8 AS max_points FROM rubric_criteria WHERE id = $1",
                [cs.criterion_id.into()],
            ))
            .await?
            .ok_or_else(|| AppError::NotFound("Kriteria rubrik tidak ditemukan".to_string()))?;

        let weight: f64 = crow.try_get("", "weight")?;
        let max_points: f64 = crow.try_get("", "max_points")?;
        let clamped_score = cs.score.clamp(0.0, max_points);
        let normalized_100 = if max_points > 0.0 {
            (clamped_score / max_points) * 100.0
        } else {
            0.0
        };
        weighted_sum += normalized_100 * weight;
        total_weight += weight;

        txn.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO rubric_scores (id, submission_id, criterion_id, score, feedback)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (submission_id, criterion_id) DO UPDATE
            SET score = EXCLUDED.score, feedback = EXCLUDED.feedback
            "#,
            [
                Uuid::now_v7().into(),
                submission_id.into(),
                cs.criterion_id.into(),
                clamped_score.into(),
                cs.feedback.clone().unwrap_or_default().into(),
            ],
        ))
        .await?;
    }

    let final_score = if total_weight > 0.0 {
        ((weighted_sum / total_weight) * 100.0).round() / 100.0
    } else {
        0.0
    };
    let next_status = match req.status.as_deref() {
        Some("revision_needed") => "revision_needed",
        _ => "graded",
    };

    let row = txn
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            UPDATE submissions s
            SET score = $1, feedback = $2, graded_by = $3, status = $4, graded_at = NOW()
            FROM users u
            WHERE s.id = $5 AND u.id = s.user_id
            RETURNING s.id, s.assignment_id, s.user_id, u.full_name AS user_name,
                      s.submission_text, s.repo_or_demo_url, s.score::float8 AS score,
                      s.feedback, s.status, s.submitted_at, s.graded_at
            "#,
            [
                final_score.into(),
                req.feedback.into(),
                user.user_id.into(),
                next_status.into(),
                submission_id.into(),
            ],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Submission tidak ditemukan".to_string()))?;

    txn.commit().await?;

    Ok(SubmissionDto {
        id: row.try_get("", "id")?,
        assignment_id: row.try_get("", "assignment_id")?,
        user_id: row.try_get("", "user_id")?,
        user_name: row.try_get("", "user_name")?,
        submission_text: row.try_get("", "submission_text")?,
        repo_or_demo_url: row.try_get("", "repo_or_demo_url")?,
        score: row.try_get("", "score")?,
        feedback: row.try_get("", "feedback")?,
        status: row.try_get("", "status")?,
        submitted_at: row.try_get("", "submitted_at")?,
        graded_at: row.try_get("", "graded_at")?,
    })
}

pub async fn submit_quiz(
    db: &DatabaseConnection,
    user: &AuthUser,
    quiz_id: Uuid,
    req: SubmitQuizRequest,
) -> AppResult<QuizAttemptResultDto> {
    let qrow = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, passing_score::float8 AS passing_score FROM lms_quizzes WHERE id = $1",
            [quiz_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Kuis tidak ditemukan".to_string()))?;
    let passing_score: f64 = qrow.try_get("", "passing_score")?;

    let question_rows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id, correct_option_index, explanation FROM lms_quiz_questions WHERE quiz_id = $1 ORDER BY order_index ASC",
            [quiz_id.into()],
        ))
        .await?;

    let total_questions = question_rows.len();
    if total_questions == 0 {
        return Err(AppError::BadRequest("Kuis belum memiliki soal".to_string()));
    }

    let mut correct_count = 0usize;
    let mut reviews = Vec::with_capacity(total_questions);

    for qr in question_rows {
        let qid: Uuid = qr.try_get("", "id")?;
        let correct_idx: i32 = qr.try_get("", "correct_option_index")?;
        let explanation: String = qr.try_get("", "explanation")?;

        let selected = req
            .answers
            .iter()
            .find(|a| a.question_id == qid)
            .map(|a| a.selected_index);
        let is_correct = selected == Some(correct_idx);
        if is_correct {
            correct_count += 1;
        }
        reviews.push(QuizQuestionReviewDto {
            question_id: qid,
            is_correct,
            correct_option_index: correct_idx,
            explanation,
        });
    }

    let score = ((correct_count as f64 / total_questions as f64) * 100.0 * 100.0).round() / 100.0;
    let passed = score >= passing_score;
    let attempt_id = Uuid::now_v7();
    let answers_json = serde_json::to_string(&req.answers).unwrap_or_else(|_| "[]".to_string());

    db.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO lms_quiz_attempts (id, quiz_id, user_id, answers_json, score, passed)
        VALUES ($1, $2, $3, $4::jsonb, $5, $6)
        "#,
        [
            attempt_id.into(),
            quiz_id.into(),
            user.user_id.into(),
            answers_json.into(),
            score.into(),
            passed.into(),
        ],
    ))
    .await?;

    Ok(QuizAttemptResultDto {
        attempt_id,
        score,
        passing_score,
        passed,
        correct_count,
        total_questions,
        reviews,
    })
}

fn validate_rubric_criteria(criteria: &[RubricCriterionInput]) -> AppResult<()> {
    for c in criteria {
        if c.criterion_name.trim().is_empty() {
            return Err(AppError::Validation(
                "Nama kriteria rubrik tidak boleh kosong".to_string(),
            ));
        }
        if !c.weight.is_finite() || c.weight <= 0.0 {
            return Err(AppError::Validation(
                "Bobot kriteria rubrik harus lebih dari 0".to_string(),
            ));
        }
        if let Some(max_pts) = c.max_points {
            if !max_pts.is_finite() || max_pts <= 0.0 {
                return Err(AppError::Validation(
                    "Poin maksimal kriteria rubrik harus lebih dari 0".to_string(),
                ));
            }
        }
    }
    Ok(())
}

async fn load_assignment_dto(
    db: &DatabaseConnection,
    assignment_id: Uuid,
) -> AppResult<AssignmentDto> {
    let ar = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT a.id, a.title, a.description, a.deadline_at, a.max_score::float8 AS max_score,
                   a.rubric_id, r.name AS rubric_name
            FROM assignments a
            LEFT JOIN rubrics r ON r.id = a.rubric_id
            WHERE a.id = $1
            "#,
            [assignment_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Tugas tidak ditemukan".to_string()))?;

    let rubric_id: Option<Uuid> = ar.try_get("", "rubric_id")?;
    let mut rubric_criteria = Vec::new();
    if let Some(rid) = rubric_id {
        let crit_rows = db
            .query_all_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "SELECT id, criterion_name, weight::float8 AS weight, max_points::float8 AS max_points, description, order_index FROM rubric_criteria WHERE rubric_id = $1 ORDER BY order_index ASC",
                [rid.into()],
            ))
            .await?;
        for cr in crit_rows {
            rubric_criteria.push(RubricCriterionDto {
                id: cr.try_get("", "id")?,
                criterion_name: cr.try_get("", "criterion_name")?,
                weight: cr.try_get("", "weight")?,
                max_points: cr.try_get("", "max_points")?,
                description: cr.try_get("", "description")?,
                order_index: cr.try_get("", "order_index")?,
            });
        }
    }

    Ok(AssignmentDto {
        id: assignment_id,
        title: ar.try_get("", "title")?,
        description: ar.try_get("", "description")?,
        deadline_at: ar.try_get("", "deadline_at")?,
        max_score: ar.try_get("", "max_score")?,
        rubric_name: ar.try_get("", "rubric_name")?,
        rubric_criteria,
        my_submission: None,
    })
}

pub async fn create_assignment(
    db: &DatabaseConnection,
    user: &AuthUser,
    course_id: Uuid,
    req: UpsertAssignmentRequest,
) -> AppResult<AssignmentDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data tugas tidak valid: {e}")))?;

    let exists = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM courses WHERE id = $1 AND status != 'archived'",
            [course_id.into()],
        ))
        .await?;
    if exists.is_none() {
        return Err(AppError::NotFound("Course tidak ditemukan".to_string()));
    }

    let max_score = req.max_score.unwrap_or(100.0);
    if !max_score.is_finite() || max_score <= 0.0 {
        return Err(AppError::Validation("Skor maksimal tugas harus lebih dari 0".to_string()));
    }

    let criteria = req.rubric_criteria.unwrap_or_default();
    if !criteria.is_empty() {
        validate_rubric_criteria(&criteria)?;
    }

    let txn = db.begin().await?;
    let rubric_id = if !criteria.is_empty() {
        let rid = Uuid::now_v7();
        let rname = req
            .rubric_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("Rubrik Penilaian Berbobot")
            .to_string();
        txn.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "INSERT INTO rubrics (id, name, description, version, created_by) VALUES ($1, $2, '', 1, $3)",
            [rid.into(), rname.into(), user.user_id.into()],
        ))
        .await?;
        for (idx, c) in criteria.iter().enumerate() {
            txn.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO rubric_criteria (id, rubric_id, criterion_name, weight, max_points, description, order_index) VALUES ($1, $2, $3, $4, $5, $6, $7)",
                [
                    Uuid::now_v7().into(),
                    rid.into(),
                    c.criterion_name.trim().into(),
                    c.weight.into(),
                    c.max_points.unwrap_or(100.0).into(),
                    c.description.clone().unwrap_or_default().into(),
                    ((idx + 1) as i32).into(),
                ],
            ))
            .await?;
        }
        Some(rid)
    } else {
        None
    };

    let assignment_id = Uuid::now_v7();
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO assignments (id, course_id, module_id, rubric_id, title, description, deadline_at, max_score)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        "#,
        [
            assignment_id.into(),
            course_id.into(),
            req.module_id.into(),
            rubric_id.into(),
            req.title.trim().into(),
            req.description.unwrap_or_default().into(),
            req.deadline_at.into(),
            max_score.into(),
        ],
    ))
    .await?;

    txn.commit().await?;
    load_assignment_dto(db, assignment_id).await
}

pub async fn update_assignment(
    db: &DatabaseConnection,
    user: &AuthUser,
    assignment_id: Uuid,
    req: UpsertAssignmentRequest,
) -> AppResult<AssignmentDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data tugas tidak valid: {e}")))?;

    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT rubric_id, description, module_id, deadline_at, max_score::float8 AS max_score FROM assignments WHERE id = $1",
            [assignment_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Tugas tidak ditemukan".to_string()))?;

    let existing_rubric_id: Option<Uuid> = existing.try_get("", "rubric_id")?;
    let existing_desc: String = existing.try_get("", "description")?;
    let existing_module_id: Option<Uuid> = existing.try_get("", "module_id")?;
    let existing_max_score: f64 = existing.try_get("", "max_score")?;

    let max_score = req.max_score.unwrap_or(existing_max_score);
    if !max_score.is_finite() || max_score <= 0.0 {
        return Err(AppError::Validation("Skor maksimal tugas harus lebih dari 0".to_string()));
    }

    let txn = db.begin().await?;
    let next_rubric_id = match req.rubric_criteria {
        Some(criteria) if !criteria.is_empty() => {
            validate_rubric_criteria(&criteria)?;
            let next_version = if let Some(prev_rid) = existing_rubric_id {
                let vrow = txn
                    .query_one_raw(Statement::from_sql_and_values(
                        DbBackend::Postgres,
                        "SELECT version FROM rubrics WHERE id = $1",
                        [prev_rid.into()],
                    ))
                    .await?;
                vrow.and_then(|r| r.try_get::<i32>("", "version").ok())
                    .unwrap_or(1)
                    + 1
            } else {
                1
            };
            let new_rid = Uuid::now_v7();
            let rname = req
                .rubric_name
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("Rubrik Penilaian Berbobot")
                .to_string();
            txn.execute_raw(Statement::from_sql_and_values(
                DbBackend::Postgres,
                "INSERT INTO rubrics (id, name, description, version, created_by) VALUES ($1, $2, '', $3, $4)",
                [new_rid.into(), rname.into(), next_version.into(), user.user_id.into()],
            ))
            .await?;
            for (idx, c) in criteria.iter().enumerate() {
                txn.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "INSERT INTO rubric_criteria (id, rubric_id, criterion_name, weight, max_points, description, order_index) VALUES ($1, $2, $3, $4, $5, $6, $7)",
                    [
                        Uuid::now_v7().into(),
                        new_rid.into(),
                        c.criterion_name.trim().into(),
                        c.weight.into(),
                        c.max_points.unwrap_or(100.0).into(),
                        c.description.clone().unwrap_or_default().into(),
                        ((idx + 1) as i32).into(),
                    ],
                ))
                .await?;
            }
            Some(new_rid)
        }
        Some(_) => None,
        None => {
            if let (Some(prev_rid), Some(rname)) = (
                existing_rubric_id,
                req.rubric_name.as_deref().map(str::trim).filter(|s| !s.is_empty()),
            ) {
                txn.execute_raw(Statement::from_sql_and_values(
                    DbBackend::Postgres,
                    "UPDATE rubrics SET name = $1 WHERE id = $2",
                    [rname.into(), prev_rid.into()],
                ))
                .await?;
            }
            existing_rubric_id
        }
    };

    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE assignments
        SET title = $1, description = $2, module_id = $3, rubric_id = $4,
            deadline_at = $5, max_score = $6
        WHERE id = $7
        "#,
        [
            req.title.trim().into(),
            req.description.unwrap_or(existing_desc).into(),
            req.module_id.or(existing_module_id).into(),
            next_rubric_id.into(),
            req.deadline_at.into(),
            max_score.into(),
            assignment_id.into(),
        ],
    ))
    .await?;

    txn.commit().await?;
    load_assignment_dto(db, assignment_id).await
}

pub async fn delete_assignment(
    db: &DatabaseConnection,
    user: &AuthUser,
    assignment_id: Uuid,
) -> AppResult<()> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM assignments WHERE id = $1",
            [assignment_id.into()],
        ))
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Tugas tidak ditemukan".to_string()));
    }
    Ok(())
}

fn validate_quiz_questions(questions: &[QuizQuestionInput]) -> AppResult<()> {
    if questions.is_empty() {
        return Err(AppError::Validation(
            "Kuis wajib memiliki minimal 1 pertanyaan".to_string(),
        ));
    }
    for (i, q) in questions.iter().enumerate() {
        if q.question_text.trim().is_empty() {
            return Err(AppError::Validation(format!(
                "Teks pertanyaan ke-{} tidak boleh kosong",
                i + 1
            )));
        }
        if q.options.len() < 2 {
            return Err(AppError::Validation(format!(
                "Pertanyaan ke-{} minimal memiliki 2 pilihan jawaban",
                i + 1
            )));
        }
        if q.options.iter().any(|o| o.trim().is_empty()) {
            return Err(AppError::Validation(format!(
                "Semua pilihan jawaban pada pertanyaan ke-{} wajib diisi",
                i + 1
            )));
        }
        if q.correct_option_index < 0 || q.correct_option_index as usize >= q.options.len() {
            return Err(AppError::Validation(format!(
                "Kunci jawaban pada pertanyaan ke-{} tidak valid",
                i + 1
            )));
        }
    }
    Ok(())
}

pub async fn get_quiz_manage(
    db: &DatabaseConnection,
    user: &AuthUser,
    quiz_id: Uuid,
) -> AppResult<CourseQuizManageDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    let qr = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT id, course_id, module_id, title, description,
                   passing_score::float8 AS passing_score, time_limit_minutes
            FROM lms_quizzes
            WHERE id = $1
            "#,
            [quiz_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Kuis tidak ditemukan".to_string()))?;

    let qrows = db
        .query_all_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            SELECT id, question_text, options_json, correct_option_index, explanation, order_index
            FROM lms_quiz_questions
            WHERE quiz_id = $1
            ORDER BY order_index ASC
            "#,
            [quiz_id.into()],
        ))
        .await?;

    let mut questions = Vec::with_capacity(qrows.len());
    for row in qrows {
        let opts_val: serde_json::Value = row.try_get("", "options_json")?;
        let options: Vec<String> = serde_json::from_value(opts_val).unwrap_or_default();
        questions.push(QuizQuestionManageDto {
            id: row.try_get("", "id")?,
            question_text: row.try_get("", "question_text")?,
            options,
            correct_option_index: row.try_get("", "correct_option_index")?,
            explanation: row.try_get("", "explanation")?,
            order_index: row.try_get("", "order_index")?,
        });
    }

    Ok(CourseQuizManageDto {
        id: qr.try_get("", "id")?,
        course_id: qr.try_get("", "course_id")?,
        module_id: qr.try_get("", "module_id")?,
        title: qr.try_get("", "title")?,
        description: qr.try_get("", "description")?,
        passing_score: qr.try_get("", "passing_score")?,
        time_limit_minutes: qr.try_get("", "time_limit_minutes")?,
        questions,
    })
}

pub async fn create_quiz(
    db: &DatabaseConnection,
    user: &AuthUser,
    course_id: Uuid,
    req: UpsertQuizRequest,
) -> AppResult<CourseQuizManageDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data kuis tidak valid: {e}")))?;
    validate_quiz_questions(&req.questions)?;

    let exists = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT id FROM courses WHERE id = $1 AND status != 'archived'",
            [course_id.into()],
        ))
        .await?;
    if exists.is_none() {
        return Err(AppError::NotFound("Course tidak ditemukan".to_string()));
    }

    let passing_score = req.passing_score.unwrap_or(75.0);
    if !(0.0..=100.0).contains(&passing_score) {
        return Err(AppError::Validation(
            "KKM kuis harus antara 0 dan 100".to_string(),
        ));
    }
    let time_limit_minutes = req.time_limit_minutes.unwrap_or(15).max(1);

    let txn = db.begin().await?;
    let quiz_id = Uuid::now_v7();
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        INSERT INTO lms_quizzes (id, course_id, module_id, title, description, passing_score, time_limit_minutes)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        "#,
        [
            quiz_id.into(),
            course_id.into(),
            req.module_id.into(),
            req.title.trim().into(),
            req.description.unwrap_or_default().into(),
            passing_score.into(),
            time_limit_minutes.into(),
        ],
    ))
    .await?;

    for (idx, q) in req.questions.iter().enumerate() {
        let trimmed_opts: Vec<String> = q.options.iter().map(|o| o.trim().to_string()).collect();
        let options_json = serde_json::to_string(&trimmed_opts).unwrap_or_else(|_| "[]".to_string());
        txn.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO lms_quiz_questions (id, quiz_id, question_text, options_json, correct_option_index, explanation, order_index)
            VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)
            "#,
            [
                Uuid::now_v7().into(),
                quiz_id.into(),
                q.question_text.trim().into(),
                options_json.into(),
                q.correct_option_index.into(),
                q.explanation.clone().unwrap_or_default().into(),
                ((idx + 1) as i32).into(),
            ],
        ))
        .await?;
    }

    txn.commit().await?;
    get_quiz_manage(db, user, quiz_id).await
}

pub async fn update_quiz(
    db: &DatabaseConnection,
    user: &AuthUser,
    quiz_id: Uuid,
    req: UpsertQuizRequest,
) -> AppResult<CourseQuizManageDto> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    req.validate()
        .map_err(|e| AppError::Validation(format!("Data kuis tidak valid: {e}")))?;
    validate_quiz_questions(&req.questions)?;

    let existing = db
        .query_one_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "SELECT module_id, description, passing_score::float8 AS passing_score, time_limit_minutes FROM lms_quizzes WHERE id = $1",
            [quiz_id.into()],
        ))
        .await?
        .ok_or_else(|| AppError::NotFound("Kuis tidak ditemukan".to_string()))?;

    let existing_module_id: Option<Uuid> = existing.try_get("", "module_id")?;
    let existing_desc: String = existing.try_get("", "description")?;
    let existing_passing: f64 = existing.try_get("", "passing_score")?;
    let existing_time: i32 = existing.try_get("", "time_limit_minutes")?;

    let passing_score = req.passing_score.unwrap_or(existing_passing);
    if !(0.0..=100.0).contains(&passing_score) {
        return Err(AppError::Validation(
            "KKM kuis harus antara 0 dan 100".to_string(),
        ));
    }
    let time_limit_minutes = req.time_limit_minutes.unwrap_or(existing_time).max(1);

    let txn = db.begin().await?;
    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        r#"
        UPDATE lms_quizzes
        SET title = $1, description = $2, module_id = $3, passing_score = $4, time_limit_minutes = $5
        WHERE id = $6
        "#,
        [
            req.title.trim().into(),
            req.description.unwrap_or(existing_desc).into(),
            req.module_id.or(existing_module_id).into(),
            passing_score.into(),
            time_limit_minutes.into(),
            quiz_id.into(),
        ],
    ))
    .await?;

    txn.execute_raw(Statement::from_sql_and_values(
        DbBackend::Postgres,
        "DELETE FROM lms_quiz_questions WHERE quiz_id = $1",
        [quiz_id.into()],
    ))
    .await?;

    for (idx, q) in req.questions.iter().enumerate() {
        let trimmed_opts: Vec<String> = q.options.iter().map(|o| o.trim().to_string()).collect();
        let options_json = serde_json::to_string(&trimmed_opts).unwrap_or_else(|_| "[]".to_string());
        txn.execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            r#"
            INSERT INTO lms_quiz_questions (id, quiz_id, question_text, options_json, correct_option_index, explanation, order_index)
            VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)
            "#,
            [
                Uuid::now_v7().into(),
                quiz_id.into(),
                q.question_text.trim().into(),
                options_json.into(),
                q.correct_option_index.into(),
                q.explanation.clone().unwrap_or_default().into(),
                ((idx + 1) as i32).into(),
            ],
        ))
        .await?;
    }

    txn.commit().await?;
    get_quiz_manage(db, user, quiz_id).await
}

pub async fn delete_quiz(
    db: &DatabaseConnection,
    user: &AuthUser,
    quiz_id: Uuid,
) -> AppResult<()> {
    require_any_role(user, &["super_admin", "admin", "course_manager"])?;
    let res = db
        .execute_raw(Statement::from_sql_and_values(
            DbBackend::Postgres,
            "DELETE FROM lms_quizzes WHERE id = $1",
            [quiz_id.into()],
        ))
        .await?;
    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Kuis tidak ditemukan".to_string()));
    }
    Ok(())
}
