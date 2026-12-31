export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  error_code: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  status: string;
  roles: string[];
  permissions: string[];
  school_ids: string[];
}

export interface AuthPayload {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: UserProfile;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  password: string;
  phone?: string;
  role?: "student" | "alumni";
  accept_privacy_policy: boolean;
  guardian_name?: string;
  guardian_contact?: string;
}

export interface SchoolItem {
  id: string;
  name: string;
  npsn: string;
  level: "sma" | "smk" | "ma" | "other";
  province: string;
  city: string;
  email?: string | null;
  phone?: string | null;
  status: "active" | "pending" | "inactive";
  classes_count: number;
  students_count: number;
  created_at: string;
}

export interface CreateSchoolRequest {
  name: string;
  npsn: string;
  level: "sma" | "smk" | "ma" | "other";
  address?: string;
  province: string;
  city: string;
  email?: string;
  phone?: string;
}

export interface ClassItem {
  id: string;
  school_id: string;
  name: string;
  grade_level: string;
  academic_year: string;
  join_code: string;
  is_active: boolean;
  students_count: number;
}

export interface UserListItem {
  id: string;
  full_name: string;
  email: string;
  status: "active" | "inactive" | "suspended";
  roles: string[];
  school_name?: string | null;
  created_at: string;
}

export interface KpiCard {
  key: string;
  label: string;
  value: number;
  delta_percent: number;
  sparkline: number[];
  link_label: string;
  link_href: string;
}

export interface MonthlyTrendPoint {
  month: string;
  enrollments: number;
  completions: number;
  exam_pass_rate: number;
}

export interface ProvinceDistributionItem {
  province: string;
  schools_count: number;
  percentage: number;
}

export interface PopularCourseItem {
  id: string;
  title: string;
  level: string;
  enrolled_count: number;
  completion_rate: number;
  status: string;
}

export interface TopSchoolItem {
  id: string;
  name: string;
  province: string;
  students_count: number;
  classes_count: number;
  completion_rate: number;
}

export interface ParticipantSegmentItem {
  segment: string;
  count: number;
  percentage: number;
}

export interface DashboardSummary {
  kpis: KpiCard[];
  monthly_trends: MonthlyTrendPoint[];
  province_distribution: ProvinceDistributionItem[];
  popular_courses: PopularCourseItem[];
  top_schools: TopSchoolItem[];
  participant_composition: ParticipantSegmentItem[];
}

export interface RecentActivityItem {
  id: string;
  reference_code: string;
  user_name: string;
  module: string;
  action: string;
  status: string;
  score?: number | null;
  created_at: string;
}

export interface TableQueryParams {
  page?: number;
  per_page?: number;
  search?: string;
  status?: string;
  role?: string;
  category?: string;
  level?: string;
  tag?: string;
  sort_by?: string;
  sort_dir?: "asc" | "desc";
  question_type?: string;
  difficulty?: string;
  category_code?: string;
  competency_tag?: string;
  exam_type?: string;
  // GM-CAREER / GM-INSPIRE filters
  ref_type?: string;
  review_status?: string;
  user_id?: string;
  skill?: string;
  city?: string;
  batch?: number;
  open_to_work?: boolean;
  certificate?: string;
  job_type?: string;
  work_mode?: string;
  location?: string;
  mine?: boolean;
  job_posting_id?: string;
  theme?: string;
  challenge_id?: string;
  all?: boolean;
}

export interface SchoolStudentItem {
  id: string;
  full_name: string;
  email: string;
  member_role: string;
  nisn_or_nip?: string | null;
  status: string;
  joined_at: string;
}

export interface CreateClassRequest {
  name: string;
  grade_level: string;
  academic_year: string;
  join_code?: string;
}

export interface CsvImportReport {
  total_rows: number;
  imported_count: number;
  linked_existing_count: number;
  failed_rows: { line: number; email: string; reason: string }[];
}

// GM-NEWS Types
export interface NewsCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  article_count?: number;
}

export interface NewsTag {
  id: string;
  name: string;
  slug: string;
  article_count: number;
}

export interface UploadedImage {
  url: string;
  filename: string;
  width: number;
  height: number;
  size_bytes: number;
  format: string;
}

export interface UpsertNewsCategoryRequest {
  name: string;
  slug?: string;
  description?: string;
}

export interface CmsCommentItem {
  id: string;
  article_id: string;
  article_title: string;
  article_slug: string;
  user_id: string;
  user_name: string;
  body: string;
  status: "visible" | "hidden" | "flagged" | string;
  created_at: string;
}

export interface ModerateCommentRequest {
  status: "visible" | "hidden" | "flagged";
}

export interface ArticleListItem {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  category_id?: string | null;
  category_name?: string | null;
  category_slug?: string | null;
  author_name: string;
  thumbnail_url?: string | null;
  video_embed_url?: string | null;
  status: string;
  views_count: number;
  likes_count: number;
  comments_count: number;
  tags: string[];
  published_at?: string | null;
  created_at: string;
}

export interface ArticleComment {
  id: string;
  user_id: string;
  user_name: string;
  parent_id?: string | null;
  body: string;
  status: string;
  created_at: string;
}

export interface ArticleDetail {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category_id?: string | null;
  category_name?: string | null;
  category_slug?: string | null;
  author_name: string;
  thumbnail_url?: string | null;
  video_embed_url?: string | null;
  status: string;
  views_count: number;
  likes_count: number;
  bookmarks_count: number;
  is_liked: boolean;
  is_bookmarked: boolean;
  tags: string[];
  comments: ArticleComment[];
  published_at?: string | null;
  created_at: string;
}

export interface UpsertArticleRequest {
  title: string;
  slug?: string;
  category_id?: string;
  excerpt?: string;
  content: string;
  thumbnail_url?: string;
  video_embed_url?: string;
  status?: string;
  tags?: string[];
}

export interface EventItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  banner_url?: string | null;
  event_type: "webinar" | "workshop" | "competition" | "bootcamp";
  start_at: string;
  end_at: string;
  registration_url?: string | null;
  status: string;
}

export interface CreateEventRequest {
  title: string;
  description?: string;
  event_type: "webinar" | "workshop" | "competition" | "bootcamp";
  start_at: string;
  end_at: string;
  registration_url?: string;
}

// GM-LEARN Types
export interface CourseCategory {
  id: string;
  name: string;
  slug: string;
}

export interface CourseListItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  category_id?: string | null;
  category_name?: string | null;
  category_slug?: string | null;
  level: "beginner" | "intermediate" | "advanced";
  duration_hours: number;
  passing_score: number;
  status: string;
  modules_count: number;
  lessons_count: number;
  enrolled_count: number;
  is_enrolled: boolean;
  progress_percentage: number;
  created_at: string;
}

export interface LessonItem {
  id: string;
  module_id: string;
  title: string;
  lesson_type: "youtube_video" | "pdf" | "article" | "live_link";
  content_markdown?: string | null;
  video_provider?: string | null;
  video_external_id?: string | null;
  video_url?: string | null;
  pdf_url?: string | null;
  live_meeting_url?: string | null;
  duration_minutes: number;
  order_index: number;
  is_preview: boolean;
  progress_status: "not_started" | "in_progress" | "completed";
  watched_seconds: number;
}

export interface CourseModuleItem {
  id: string;
  title: string;
  description: string;
  order_index: number;
  lessons: LessonItem[];
}

export interface RubricCriterionItem {
  id: string;
  criterion_name: string;
  weight: number;
  max_points: number;
  description: string;
  order_index: number;
}

export interface SubmissionItem {
  id: string;
  assignment_id: string;
  user_id: string;
  user_name: string;
  submission_text: string;
  repo_or_demo_url?: string | null;
  score?: number | null;
  feedback?: string | null;
  status: string;
  submitted_at: string;
  graded_at?: string | null;
}

export interface AssignmentItem {
  id: string;
  title: string;
  description: string;
  deadline_at?: string | null;
  max_score: number;
  rubric_name?: string | null;
  rubric_criteria: RubricCriterionItem[];
  my_submission?: SubmissionItem | null;
}

export interface QuizQuestionPublic {
  id: string;
  question_text: string;
  options: string[];
  order_index: number;
}

export interface CourseQuizItem {
  id: string;
  title: string;
  description: string;
  passing_score: number;
  time_limit_minutes: number;
  questions: QuizQuestionPublic[];
  best_score?: number | null;
  passed: boolean;
}

export interface CourseDetail {
  id: string;
  title: string;
  slug: string;
  description: string;
  category_id?: string | null;
  category_name?: string | null;
  level: string;
  duration_hours: number;
  passing_score: number;
  status: string;
  is_enrolled: boolean;
  enrollment_id?: string | null;
  progress_percentage: number;
  modules: CourseModuleItem[];
  assignments: AssignmentItem[];
  quizzes: CourseQuizItem[];
}

export interface DiscussionItem {
  id: string;
  course_id: string;
  lesson_id?: string | null;
  user_id: string;
  user_name: string;
  user_role: string;
  parent_id?: string | null;
  body: string;
  is_resolved: boolean;
  created_at: string;
}

export interface QuizAttemptResult {
  attempt_id: string;
  score: number;
  passing_score: number;
  passed: boolean;
  correct_count: number;
  total_questions: number;
  reviews: {
    question_id: string;
    is_correct: boolean;
    correct_option_index: number;
    explanation: string;
  }[];
}

export interface UpsertCourseRequest {
  title: string;
  slug?: string;
  category_id?: string;
  description?: string;
  level?: "beginner" | "intermediate" | "advanced" | string;
  duration_hours?: number;
  passing_score?: number;
  status?: "draft" | "published" | "archived" | string;
}

export interface UpsertModuleRequest {
  title: string;
  description?: string;
  order_index?: number;
}

export interface UpsertLessonRequest {
  module_id?: string;
  title: string;
  lesson_type: "youtube_video" | "pdf" | "article" | "live_link" | string;
  content_markdown?: string;
  video_url?: string;
  pdf_url?: string;
  live_meeting_url?: string;
  duration_minutes?: number;
  order_index?: number;
  is_preview?: boolean;
}

export interface RubricCriterionInput {
  criterion_name: string;
  weight: number;
  max_points?: number;
  description?: string;
}

export interface UpsertAssignmentRequest {
  title: string;
  description?: string;
  module_id?: string;
  deadline_at?: string | null;
  max_score?: number;
  rubric_name?: string;
  rubric_criteria?: RubricCriterionInput[];
}

export interface QuizQuestionInput {
  question_text: string;
  options: string[];
  correct_option_index: number;
  explanation?: string;
}

export interface UpsertQuizRequest {
  title: string;
  description?: string;
  module_id?: string;
  passing_score?: number;
  time_limit_minutes?: number;
  questions: QuizQuestionInput[];
}

export interface CourseQuizManageItem {
  id: string;
  course_id: string;
  module_id?: string | null;
  title: string;
  description: string;
  passing_score: number;
  time_limit_minutes: number;
  questions: {
    id: string;
    question_text: string;
    options: string[];
    correct_option_index: number;
    explanation: string;
    order_index: number;
  }[];
}

// =========================================================
// GM-EXAM (CBT) Types
// =========================================================

export type QuestionType =
  | "multiple_choice"
  | "complex_multiple_choice"
  | "true_false"
  | "short_answer"
  | "matching"
  | "essay";

export type ExamType = "tryout" | "midterm" | "final" | "certification";

export interface QuestionOption {
  id: string;
  option_label: string;
  option_text: string;
  is_correct: boolean;
  match_pair_key?: string | null;
  order_index: number;
}

export interface QuestionItem {
  id: string;
  category_code: string;
  competency_tag: string;
  difficulty: string;
  question_type: QuestionType;
  question_text: string;
  answer_key_json: Record<string, unknown>;
  explanation: string;
  rubric_id?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
  options: QuestionOption[];
}

export interface QuestionOptionInput {
  option_label?: string;
  option_text: string;
  is_correct?: boolean;
  match_pair_key?: string;
  order_index?: number;
}

export interface CreateQuestionRequest {
  category_code?: string;
  competency_tag?: string;
  difficulty?: string;
  question_type: QuestionType;
  question_text: string;
  answer_key_json?: Record<string, unknown>;
  explanation?: string;
  rubric_id?: string;
  options?: QuestionOptionInput[];
}

export interface ExamQuestionInput {
  question_id: string;
  points?: number;
  order_index?: number;
}

export interface CreateExamRequest {
  title: string;
  description?: string;
  course_id?: string;
  school_id?: string;
  exam_type?: ExamType;
  duration_minutes?: number;
  passing_score?: number;
  max_attempts?: number;
  is_randomized?: boolean;
  strict_anticheat?: boolean;
  max_cheat_warnings?: number;
  start_time?: string;
  end_time?: string;
  status?: "draft" | "published" | "archived";
  questions: ExamQuestionInput[];
}

export interface ExamListItem {
  id: string;
  title: string;
  description: string;
  exam_type: ExamType;
  duration_minutes: number;
  passing_score: number;
  max_attempts: number;
  is_randomized: boolean;
  strict_anticheat: boolean;
  max_cheat_warnings: number;
  start_time?: string | null;
  end_time?: string | null;
  status: string;
  course_id?: string | null;
  course_title?: string | null;
  school_id?: string | null;
  school_name?: string | null;
  questions_count: number;
  total_points: number;
  attempts_used: number;
  best_score?: number | null;
  last_session_status?: string | null;
  created_at: string;
}

export interface ExamQuestionEditor {
  question_id: string;
  points: number;
  order_index: number;
  question: QuestionItem;
}

export interface ExamDetail {
  id: string;
  title: string;
  description: string;
  exam_type: ExamType;
  duration_minutes: number;
  passing_score: number;
  max_attempts: number;
  is_randomized: boolean;
  strict_anticheat: boolean;
  max_cheat_warnings: number;
  start_time?: string | null;
  end_time?: string | null;
  status: string;
  course_id?: string | null;
  course_title?: string | null;
  school_id?: string | null;
  school_name?: string | null;
  questions_count: number;
  total_points: number;
  can_manage: boolean;
  questions: ExamQuestionEditor[];
  created_at: string;
}

export interface ExamOptionPublic {
  id: string;
  option_label: string;
  option_text: string;
  order_index: number;
}

export interface ExamQuestionPublic {
  id: string;
  question_text: string;
  question_type: QuestionType;
  points: number;
  order_index: number;
  options: ExamOptionPublic[];
}

export interface ExamSavedAnswer {
  question_id: string;
  answer_payload: Record<string, unknown>;
  saved_at: string;
}

export interface ExamSessionStart {
  session_id: string;
  exam_id: string;
  exam_title: string;
  exam_type: string;
  description: string;
  duration_minutes: number;
  started_at: string;
  server_deadline_at: string;
  remaining_seconds: number;
  server_time: string;
  status: string;
  strict_anticheat: boolean;
  cheat_warnings_count: number;
  max_cheat_warnings: number;
  max_attempts: number;
  attempt_number: number;
  resumed: boolean;
  questions: ExamQuestionPublic[];
  answers: ExamSavedAnswer[];
  ws_url: string;
}

export interface SaveExamAnswerRequest {
  question_id: string;
  answer_payload: Record<string, unknown>;
}

export interface SaveAnswerResult {
  question_id: string;
  saved_at: string;
  remaining_seconds: number;
  synced: boolean;
}

export interface ExamSessionListItem {
  id: string;
  exam_id: string;
  exam_title: string;
  exam_type: string;
  user_id: string;
  user_name: string;
  started_at: string;
  submitted_at?: string | null;
  total_score?: number | null;
  passing_score: number;
  passed?: boolean | null;
  status: string;
  cheat_warnings_count: number;
}

export interface ExamResultQuestion {
  question_id: string;
  question_text: string;
  question_type: QuestionType;
  competency_tag: string;
  points: number;
  answer_payload: Record<string, unknown>;
  awarded_score?: number | null;
  is_correct?: boolean | null;
  feedback?: string | null;
  graded_at?: string | null;
  explanation: string;
  correct_answer?: Record<string, unknown> | null;
}

export interface CompetencyMastery {
  competency_tag: string;
  questions_count: number;
  correct_count: number;
  points_earned: number;
  points_total: number;
  score_percentage: number;
  mastery_level: string;
}

export interface RemedialCourse {
  course_id: string;
  title: string;
  slug: string;
  level: string;
  reason: string;
}

export interface ExamCheatLog {
  id: string;
  event_type: string;
  metadata: Record<string, unknown>;
  occurred_at: string;
}

export interface CertificateItem {
  id: string;
  certificate_number: string;
  verification_code: string;
  title: string;
  description: string;
  user_id: string;
  user_name: string;
  course_id?: string | null;
  course_title?: string | null;
  exam_id?: string | null;
  exam_title?: string | null;
  score?: number | null;
  issued_at: string;
  revoked_at?: string | null;
  is_valid: boolean;
  file_id?: string | null;
  verification_url: string;
  qr_svg_url: string;
  pdf_url: string;
}

export interface PublicCertificateVerification {
  valid: boolean;
  revoked: boolean;
  certificate_number: string;
  verification_code: string;
  holder_name: string;
  title: string;
  description: string;
  course_title?: string | null;
  exam_title?: string | null;
  score?: number | null;
  issued_at: string;
  revoked_at?: string | null;
  issuer: string;
  verification_url: string;
  qr_svg_url: string;
  pdf_url: string;
}

export interface IssueCertificateRequest {
  user_id: string;
  course_id?: string;
  exam_id?: string;
  title?: string;
  description?: string;
  score?: number;
}

export interface ExamResult {
  session_id: string;
  exam_id: string;
  exam_title: string;
  exam_type: string;
  user_id: string;
  user_name: string;
  status: string;
  started_at: string;
  server_deadline_at: string;
  submitted_at?: string | null;
  total_score?: number | null;
  passing_score: number;
  passed: boolean;
  correct_count: number;
  objective_count: number;
  essay_count: number;
  essay_pending_count: number;
  cheat_warnings_count: number;
  max_cheat_warnings: number;
  competencies: CompetencyMastery[];
  questions: ExamResultQuestion[];
  remedial_recommendations: RemedialCourse[];
  cheat_logs: ExamCheatLog[];
  certificate?: CertificateItem | null;
}

export interface GradeEssayInput {
  question_id: string;
  score: number;
  feedback?: string;
}

export interface GradeExamSessionRequest {
  essay_scores: GradeEssayInput[];
}

export interface CheatEventRequest {
  event_type:
    | "tab_switch"
    | "window_blur"
    | "fullscreen_exit"
    | "copy_paste_attempt"
    | "disconnect"
    | "reconnect";
  metadata?: Record<string, unknown>;
}

export interface CheatEventResult {
  log_id: string;
  event_type: string;
  warnings_count: number;
  max_cheat_warnings: number;
  action: string;
  session_status: string;
  message: string;
}

export interface ScoreBucket {
  label: string;
  count: number;
}

export interface QuestionStat {
  question_id: string;
  question_text: string;
  question_type: string;
  competency_tag: string;
  attempts: number;
  correct_count: number;
  correct_rate: number;
  average_score_percentage: number;
}

export interface CheatEventTypeCount {
  event_type: string;
  count: number;
}

export interface ExamAnalytics {
  exam_id: string;
  title: string;
  total_sessions: number;
  in_progress_sessions: number;
  completed_sessions: number;
  graded_sessions: number;
  pending_grading_sessions: number;
  auto_submitted_sessions: number;
  disqualified_sessions: number;
  average_score?: number | null;
  highest_score?: number | null;
  lowest_score?: number | null;
  pass_rate: number;
  passed_count: number;
  failed_count: number;
  score_distribution: ScoreBucket[];
  competency_mastery: CompetencyMastery[];
  question_stats: QuestionStat[];
  cheat_summary: CheatEventTypeCount[];
  total_cheat_events: number;
  sessions_with_warnings: number;
}

// =========================================================
// GM-CAREER — Career Assessment & Dual-Track Talent (Fase 3)
// =========================================================

export interface AssessmentDimension {
  id: string;
  code: string;
  name: string;
  description: string;
  order_index: number;
}

export interface AssessmentItemPublic {
  id: string;
  dimension_id: string;
  dimension_code: string;
  dimension_name: string;
  question_text: string;
  response_type: string;
  order_index: number;
}

export interface AssessmentType {
  id: string;
  code: string;
  name: string;
  description: string;
  instrument_version: string;
  status: string;
  dimensions: AssessmentDimension[];
  items_count: number;
}

export interface AssessmentStart {
  session_id: string;
  assessment_type: AssessmentType;
  items: AssessmentItemPublic[];
  started_at: string;
}

export type AssessmentValue = number | string | Record<string, unknown>;

export interface AssessmentResponseInput {
  item_id: string;
  value: AssessmentValue;
}

export interface SubmitAssessmentRequest {
  responses: AssessmentResponseInput[];
}

export interface DimensionScore {
  dimension_code: string;
  dimension_name: string;
  description: string;
  score: number;
  max_score: number;
  percentage: number;
  level: string;
}

export interface CareerRecommendation {
  id: string;
  reference_id: string;
  ref_type: string;
  title: string;
  description: string;
  required_skills: string[];
  dimension_codes: string[];
  relevance_score: number;
  explanation: string;
  recommended_course_id?: string | null;
  recommended_course_title?: string | null;
}

export interface CareerRoadmapStep {
  phase: string;
  title: string;
  actions: string[];
  course_ids: string[];
}

export interface CareerRoadmap {
  disclaimer: string;
  top_dimensions: string[];
  steps: CareerRoadmapStep[];
  education_pathways: string[];
  generated_for_date: string;
}

export interface CareerResult {
  id: string;
  session_id: string;
  user_id: string;
  student_name: string;
  assessment_type_code: string;
  assessment_type_name: string;
  instrument_version: string;
  summary_text: string;
  dimension_scores: DimensionScore[];
  career_roadmap: CareerRoadmap;
  recommendations: CareerRecommendation[];
  reviewed_by?: string | null;
  reviewer_name?: string | null;
  advisor_notes?: string | null;
  review_status: string;
  generated_at: string;
}

export interface ReviewCareerResultRequest {
  advisor_notes: string;
  review_status?: string;
}

export interface CareerReference {
  id: string;
  ref_type: string;
  title: string;
  description: string;
  required_skills: string[];
  dimension_codes: string[];
  source_citation: string;
  updated_at: string;
}

export interface CreateCareerReferenceRequest {
  ref_type: string;
  title: string;
  description: string;
  required_skills: string[];
  dimension_codes: string[];
  source_citation: string;
}

export interface AlumniPortfolio {
  id: string;
  alumni_profile_id: string;
  title: string;
  summary: string;
  category: string;
  tech_stack: string[];
  project_url?: string | null;
  repo_url?: string | null;
  youtube_demo_url?: string | null;
  thumbnail_url?: string | null;
  is_featured: boolean;
  created_at: string;
  updated_at: string;
}

export interface AlumniCertificate {
  id: string;
  certificate_number: string;
  verification_code: string;
  title: string;
  certificate_type: string;
  issued_at: string;
  verification_path: string;
}

export interface AlumniProfile {
  id: string;
  user_id: string;
  full_name: string;
  avatar_url?: string | null;
  graduation_batch?: number | null;
  headline: string;
  current_role: string;
  company_or_campus: string;
  city: string;
  bio: string;
  skills: string[];
  linkedin_url?: string | null;
  github_url?: string | null;
  website_url?: string | null;
  is_open_to_work: boolean;
  is_public_profile: boolean;
  verified_alumni_at?: string | null;
  eligible_for_public: boolean;
  public_consent_granted: boolean;
  portfolios: AlumniPortfolio[];
  verified_certificates: AlumniCertificate[];
  created_at: string;
  updated_at: string;
}

export interface UpsertAlumniProfileRequest {
  graduation_batch?: number | null;
  headline?: string;
  current_role?: string;
  company_or_campus?: string;
  city?: string;
  bio?: string;
  skills?: string[];
  linkedin_url?: string;
  github_url?: string;
  website_url?: string;
  is_open_to_work?: boolean;
  is_public_profile?: boolean;
  avatar_url?: string;
}

export interface AlumniVisibility {
  is_public_profile: boolean;
  eligible_for_public: boolean;
  public_consent_granted: boolean;
  message: string;
}

export interface UpsertPortfolioRequest {
  title: string;
  summary?: string;
  category?: string;
  tech_stack?: string[];
  project_url?: string;
  repo_url?: string;
  youtube_demo_url?: string;
  thumbnail_url?: string;
  is_featured?: boolean;
}

export interface ConsentRecordRequest {
  consent_type: string;
  policy_version?: string;
  is_granted: boolean;
}

export interface ConsentRecord {
  id: string;
  consent_type: string;
  policy_version: string;
  is_granted: boolean;
  granted_at: string;
}

export interface IndustryPartner {
  id: string;
  company_name: string;
  industry_sector: string;
  website_url?: string | null;
  logo_url?: string | null;
  city: string;
  is_verified: boolean;
  created_at: string;
}

export interface JobPosting {
  id: string;
  partner_id: string;
  company_name: string;
  industry_sector: string;
  company_city: string;
  company_website?: string | null;
  posted_by: string;
  posted_by_name: string;
  title: string;
  job_type: string;
  work_mode: string;
  location: string;
  description: string;
  required_skills: string[];
  deadline_at?: string | null;
  status: string;
  applications_count: number;
  has_applied: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateJobRequest {
  partner_id?: string;
  company_name?: string;
  industry_sector?: string;
  company_city?: string;
  website_url?: string;
  title: string;
  job_type: string;
  work_mode: string;
  location: string;
  description?: string;
  required_skills?: string[];
  deadline_at?: string;
  status?: string;
}

export interface UpdateJobRequest {
  title?: string;
  job_type?: string;
  work_mode?: string;
  location?: string;
  description?: string;
  required_skills?: string[];
  deadline_at?: string;
  status?: string;
}

export interface JobApplication {
  id: string;
  job_posting_id: string;
  job_title: string;
  company_name: string;
  applicant_id: string;
  applicant_name: string;
  cover_note: string;
  resume_file_id?: string | null;
  status: string;
  applied_at: string;
  updated_at: string;
  applicant_headline?: string | null;
  applicant_city?: string | null;
  applicant_skills: string[];
  applicant_public_profile_id?: string | null;
}

export interface ApplyJobRequest {
  cover_note?: string;
  resume_file_id?: string;
}

export interface UpdateApplicationStatusRequest {
  status: string;
  note?: string;
}

// =========================================================
// GM-INSPIRE — Inspiration & Gamification Hub (Fase 3)
// =========================================================

export interface Motivation {
  id: string;
  item_type: string;
  theme_category: string;
  title?: string | null;
  content: string;
  author_name: string;
  thumbnail_url?: string | null;
  video_embed_url?: string | null;
  youtube_video_id?: string | null;
  is_featured: boolean;
  published_at?: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface DailyQuote {
  date: string;
  quote: Motivation;
  share_text: string;
  share_url: string;
}

export interface UpsertQuoteRequest {
  content: string;
  author_name?: string;
  theme_category?: string;
  thumbnail_url?: string;
  is_featured?: boolean;
  status?: string;
}

export interface UpsertStoryRequest {
  title: string;
  content: string;
  author_name?: string;
  theme_category?: string;
  thumbnail_url?: string;
  video_embed_url?: string;
  is_featured?: boolean;
  status?: string;
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  points_reward: number;
  status: string;
  has_submitted: boolean;
  my_reflection_id?: string | null;
  created_at: string;
}

export interface CreateChallengeRequest {
  title: string;
  description: string;
  start_date?: string;
  end_date?: string;
  points_reward?: number;
  status?: string;
}

export interface UpdateChallengeRequest {
  title?: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  points_reward?: number;
  status?: string;
}

export interface CreateReflectionRequest {
  challenge_id?: string;
  content: string;
  mood_tag?: string;
}

export interface Reflection {
  id: string;
  user_id: string;
  challenge_id?: string | null;
  challenge_title?: string | null;
  content: string;
  mood_tag: string;
  points_awarded: number;
  created_at: string;
}

export interface Achievement {
  id: string;
  code: string;
  name: string;
  description: string;
  icon_url: string;
  points: number;
  earned: boolean;
  earned_at?: string | null;
}

export interface PointsLedger {
  id: string;
  points: number;
  source_type: string;
  source_id?: string | null;
  created_at: string;
}

export interface UserAchievements {
  user_id: string;
  total_points: number;
  level: number;
  level_title: string;
  next_level_points: number;
  current_streak_days: number;
  longest_streak_days: number;
  reflection_count: number;
  challenge_completion_count: number;
  achievements: Achievement[];
  recent_points: PointsLedger[];
}

export interface ContentReport {
  id: string;
  reporter_id: string;
  reporter_name: string;
  target_type: string;
  target_id: string;
  reason: string;
  status: string;
  resolution_note: string;
  resolved_by?: string | null;
  resolver_name?: string | null;
  resolved_at?: string | null;
  created_at: string;
  target_preview?: string | null;
}

export interface CreateReportRequest {
  target_type: string;
  target_id: string;
  reason: string;
}

export interface ResolveReportRequest {
  status: string;
  resolution_note?: string;
  take_down?: boolean;
}

// =========================================================
// AI ENGINE — GEN-Bot RAG, PII Filter & Quota (Fase 4)
// =========================================================

export interface AiChatRequest {
  message: string;
  course_id?: string;
  lesson_id?: string;
}

export interface AiSource {
  chunk_id: string;
  title: string;
  excerpt: string;
  relevance: number;
}

export interface AiQuotaDecision {
  allowed: boolean;
  used: number;
  limit: number;
  backend: string;
  reset_at: string;
  reason?: string | null;
}

export interface AiChatResponse {
  answer: string;
  sources: AiSource[];
  provider: string;
  pii_redactions: number;
  injection_blocked: boolean;
  quota: AiQuotaDecision;
  disclaimer: string;
}

export interface AiQuotaConfig {
  daily_limit_per_user: number;
  monthly_budget_usd: number;
  provider: string;
}

export interface AiUsageLog {
  id: string;
  user_id: string;
  service: string;
  provider: string;
  total_tokens: number;
  estimated_cost_usd: number;
  pii_redactions: number;
  status: string;
  latency_ms: number;
  redacted_prompt: string;
  created_at: string;
}

export interface AiReindexResult {
  chunks_indexed: number;
  course_id: string;
}

export interface AiCareerInterpretRequest {
  result_id: string;
}

export interface AiCareerInterpret {
  result_id: string;
  narrative: string;
  provider: string;
  disclaimer: string;
}

export interface AiContentAssistRequest {
  kind: string;
  source_text: string;
}

export interface AiContentAssist {
  kind: string;
  output: string;
  provider: string;
  disclaimer: string;
}

export interface AiEssayDraft {
  id: string;
  submission_id?: string | null;
  exam_session_id?: string | null;
  question_id?: string | null;
  user_id: string;
  student_name: string;
  draft_feedback: string;
  suggested_score?: number | null;
  rubric_breakdown: { criterion?: string; score?: number; note?: string }[];
  status: string;
  reviewer_note: string;
  created_at: string;
  updated_at: string;
}

export interface AiCreateEssayDraftRequest {
  submission_id?: string;
  exam_session_id?: string;
  question_id?: string;
}

export interface AiReviewDraftRequest {
  status: string;
  reviewer_note?: string;
  final_score?: number;
  feedback?: string;
}

// =========================================================
// RBAC — Database Menus & Role-Menu CRUD Matrix
// =========================================================

export interface RbacRole {
  id: string;
  code: string;
  name: string;
  description: string;
  is_system: boolean;
  user_count: number;
  menu_count: number;
}

export type WorkspaceKey = "admin" | "school" | "portal";

export interface RbacMenu {
  id: string;
  code: string;
  label: string;
  href: string;
  icon: string;
  workspace: WorkspaceKey;
  group_name: string;
  badge?: string | null;
  parent_id?: string | null;
  sort_order: number;
  is_external: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RoleMenuPermission {
  role_id: string;
  menu_id: string;
  can_create: boolean;
  can_read: boolean;
  can_update: boolean;
  can_delete: boolean;
}

export interface MyMenuItem {
  id: string;
  code: string;
  label: string;
  href: string;
  icon: string;
  workspace: WorkspaceKey;
  group_name: string;
  badge?: string | null;
  parent_id?: string | null;
  sort_order: number;
  is_external: boolean;
  can_create: boolean;
  can_read: boolean;
  can_update: boolean;
  can_delete: boolean;
}

export interface RbacMatrix {
  roles: RbacRole[];
  menus: RbacMenu[];
  permissions: RoleMenuPermission[];
}

export interface CreateRbacRoleRequest {
  code: string;
  name: string;
  description?: string;
}

export interface UpdateRbacRoleRequest {
  name: string;
  description?: string;
}

export interface UpsertRbacMenuRequest {
  code: string;
  label: string;
  href: string;
  icon: string;
  workspace: WorkspaceKey;
  group_name: string;
  badge?: string | null;
  parent_id?: string | null;
  sort_order: number;
  is_external: boolean;
  is_active: boolean;
}

export interface RoleMenuCrudInput {
  menu_id: string;
  can_create: boolean;
  can_read: boolean;
  can_update: boolean;
  can_delete: boolean;
}

export interface UpdateRoleMatrixRequest {
  permissions: RoleMenuCrudInput[];
}

export interface UpdateUserRolesRequest {
  role_codes: string[];
}

export interface UserRolesResult {
  user_id: string;
  roles: string[];
}

// =========================================================
// Featured Programs (Landing Page Program Unggulan)
// =========================================================

export interface FeaturedProgram {
  id: string;
  slug: string;
  title: string;
  icon: string;
  accent_color: string;
  check_color: string;
  items: string[];
  cta_label: string;
  cta_href: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface UpsertFeaturedProgramRequest {
  title: string;
  slug?: string;
  icon: string;
  accent_color: string;
  check_color?: string;
  items: string[];
  cta_label: string;
  cta_href?: string;
  sort_order?: number;
  is_active: boolean;
}

export interface ReorderFeaturedProgramsRequest {
  ordered_ids: string[];
}
