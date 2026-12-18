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
}

export interface ArticleListItem {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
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
  category_id?: string;
  excerpt?: string;
  content: string;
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
