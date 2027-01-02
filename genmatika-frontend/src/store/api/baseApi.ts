import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import type {
  Achievement,
  AlumniPortfolio,
  AlumniProfile,
  AlumniVisibility,
  AiChatRequest,
  AiCareerInterpret,
  AiCareerInterpretRequest,
  AiChatResponse,
  AiContentAssist,
  AiContentAssistRequest,
  AiCreateEssayDraftRequest,
  AiEssayDraft,
  AiQuotaConfig,
  AiReviewDraftRequest,
  AiReindexResult,
  AiUsageLog,
  ApiResponse,
  ApplyJobRequest,
  ArticleComment,
  ArticleDetail,
  ArticleListItem,
  AssessmentStart,
  AssessmentType,
  AssignmentItem,
  AuthPayload,
  CareerReference,
  CareerResult,
  CertificateItem,
  Challenge,
  CheatEventRequest,
  CheatEventResult,
  ClassItem,
  CmsCommentItem,
  ConsentRecord,
  ConsentRecordRequest,
  ContentReport,
  CourseCategory,
  CourseDetail,
  CourseListItem,
  CourseModuleItem,
  CourseQuizManageItem,
  CreateCareerReferenceRequest,
  CreateChallengeRequest,
  CreateClassRequest,
  CreateEventRequest,
  CreateExamRequest,
  CreateJobRequest,
  CreateQuestionRequest,
  CreateRbacRoleRequest,
  CreateReflectionRequest,
  CreateReportRequest,
  CreateSchoolRequest,
  CsvImportReport,
  DailyQuote,
  DashboardSummary,
  DiscussionItem,
  EventItem,
  FeaturedProgram,
  ExamAnalytics,
  ExamDetail,
  ExamListItem,
  ExamResult,
  ExamSessionListItem,
  ExamSessionStart,
  GradeExamSessionRequest,
  IndustryPartner,
  IssueCertificateRequest,
  JobApplication,
  JobPosting,
  LessonItem,
  LoginRequest,
  ModerateCommentRequest,
  Motivation,
  MyMenuItem,
  NewsCategory,
  NewsTag,
  PublicCertificateVerification,
  QuestionItem,
  QuizAttemptResult,
  RbacMatrix,
  RbacMenu,
  RbacRole,
  RecentActivityItem,
  ReorderFeaturedProgramsRequest,
  RegisterRequest,
  Reflection,
  ResolveReportRequest,
  ReviewCareerResultRequest,
  RoleMenuPermission,
  SaveAnswerResult,
  SaveExamAnswerRequest,
  SchoolItem,
  SchoolStudentItem,
  SubmitAssessmentRequest,
  SubmissionItem,
  TableQueryParams,
  UpdateApplicationStatusRequest,
  UpdateChallengeRequest,
  UpdateJobRequest,
  UpdateRbacRoleRequest,
  UpdateRoleMatrixRequest,
  UpdateUserRolesRequest,
  UploadedImage,
  UpsertAlumniProfileRequest,
  UpsertArticleRequest,
  UpsertAssignmentRequest,
  UpsertCourseRequest,
  UpsertFeaturedProgramRequest,
  UpsertLessonRequest,
  UpsertModuleRequest,
  UpsertNewsCategoryRequest,
  UpsertPortfolioRequest,
  UpsertQuizRequest,
  UpsertQuoteRequest,
  UpsertRbacMenuRequest,
  UpsertStoryRequest,
  UserAchievements,
  UserListItem,
  UserProfile,
  UserRolesResult,
} from "@/lib/types";
import type { AppDispatch, RootState } from "@/store";
import { clearCredentials, setCredentials } from "@/store/slices/authSlice";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  notifySessionExpiredOnce,
  refreshAuthSession,
  touchUserActivity,
} from "@/lib/auth-session";

const buildQueryString = (params?: TableQueryParams): string => {
  if (!params) return "";
  const search = new URLSearchParams();
  if (params.page) search.set("page", String(params.page));
  if (params.per_page) search.set("per_page", String(params.per_page));
  if (params.search) search.set("search", params.search);
  if (params.status && params.status !== "all") search.set("status", params.status);
  if (params.role && params.role !== "all") search.set("role", params.role);
  if (params.category && params.category !== "all") search.set("category", params.category);
  if (params.level && params.level !== "all") search.set("level", params.level);
  if (params.tag && params.tag !== "all") search.set("tag", params.tag);
  if (params.sort_by) search.set("sort_by", params.sort_by);
  if (params.sort_dir) search.set("sort_dir", params.sort_dir);
  if (params.question_type && params.question_type !== "all") search.set("question_type", params.question_type);
  if (params.difficulty && params.difficulty !== "all") search.set("difficulty", params.difficulty);
  if (params.category_code && params.category_code !== "all") search.set("category_code", params.category_code);
  if (params.competency_tag && params.competency_tag !== "all") search.set("competency_tag", params.competency_tag);
  if (params.exam_type && params.exam_type !== "all") search.set("exam_type", params.exam_type);
  if (params.ref_type && params.ref_type !== "all") search.set("ref_type", params.ref_type);
  if (params.review_status && params.review_status !== "all") search.set("review_status", params.review_status);
  if (params.user_id && params.user_id !== "all") search.set("user_id", params.user_id);
  if (params.skill) search.set("skill", params.skill);
  if (params.city && params.city !== "all") search.set("city", params.city);
  if (params.batch) search.set("batch", String(params.batch));
  if (params.open_to_work !== undefined) search.set("open_to_work", String(params.open_to_work));
  if (params.certificate) search.set("certificate", params.certificate);
  if (params.job_type && params.job_type !== "all") search.set("job_type", params.job_type);
  if (params.work_mode && params.work_mode !== "all") search.set("work_mode", params.work_mode);
  if (params.location) search.set("location", params.location);
  if (params.mine !== undefined) search.set("mine", String(params.mine));
  if (params.job_posting_id) search.set("job_posting_id", params.job_posting_id);
  if (params.theme && params.theme !== "all") search.set("theme", params.theme);
  if (params.challenge_id) search.set("challenge_id", params.challenge_id);
  if (params.all) search.set("all", "true");
  const qs = search.toString();
  return qs ? `?${qs}` : "";
};

const rawBaseQuery = fetchBaseQuery({
  baseUrl: "/api/v1",
  credentials: "include",
  prepareHeaders: (headers, { getState }) => {
    const state = getState() as RootState;
    const token =
      state.auth.accessToken ||
      (typeof window !== "undefined" ? localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) : null);
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return headers;
  },
});

const AUTH_BYPASS_PREFIXES = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
];

const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  let result = await rawBaseQuery(args, api, extraOptions);

  if (!result.error) {
    touchUserActivity();
    return result;
  }

  const reqUrl = typeof args === "string" ? args : args.url;
  const state = api.getState() as RootState;
  const storedToken =
    state.auth.accessToken ||
    (typeof window !== "undefined" ? localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) : null);
  const hasSession = state.auth.isAuthenticated || Boolean(storedToken);
  const shouldAttemptRefresh =
    result.error.status === 401 &&
    hasSession &&
    !AUTH_BYPASS_PREFIXES.some((prefix) => reqUrl.startsWith(prefix));

  if (shouldAttemptRefresh) {
    const refresh = await refreshAuthSession(api.dispatch as AppDispatch);
    if (refresh.ok) {
      result = await rawBaseQuery(args, api, extraOptions);
      if (!result.error) {
        touchUserActivity();
      }
    } else if (refresh.unauthorized) {
      const wasAuthenticated = (api.getState() as RootState).auth.isAuthenticated;
      if (typeof window !== "undefined") {
        localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
      }
      api.dispatch(clearCredentials());
      if (wasAuthenticated) {
        notifySessionExpiredOnce();
      }
    }
  }

  return result;
};

export const baseApi = createApi({
  reducerPath: "genmatikaApi",
  baseQuery: baseQueryWithReauth,
  tagTypes: [
    "Auth",
    "Dashboard",
    "Schools",
    "Classes",
    "Users",
    "News",
    "Events",
    "Courses",
    "Discussions",
    "Submissions",
    "Questions",
    "Exams",
    "ExamAnalytics",
    "ExamSessions",
    "ExamResults",
    "Certificates",
    "Career",
    "CareerResults",
    "Alumni",
    "Talent",
    "Jobs",
    "Applications",
    "Inspire",
    "Achievements",
    "Reports",
    "Consents",
    "AI",
    "Rbac",
    "FeaturedPrograms",
  ],
  endpoints: (builder) => ({
    // Auth
    login: builder.mutation<ApiResponse<AuthPayload>, LoginRequest>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: res } = await queryFulfilled;
          if (res.data?.access_token) {
            if (typeof window !== "undefined") {
              localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, res.data.access_token);
            }
            dispatch(
              setCredentials({
                user: res.data.user,
                accessToken: res.data.access_token,
              }),
            );
            dispatch(
              baseApi.util.upsertQueryData("getMe", undefined, {
                success: true,
                message: res.message,
                data: res.data.user,
              }),
            );
            dispatch(
              baseApi.util.invalidateTags([
                "Rbac",
                "Dashboard",
                "Schools",
                "Users",
                "Courses",
              ]),
            );
          }
        } catch {
          // Ditangani oleh pemanggil
        }
      },
    }),
    register: builder.mutation<ApiResponse<AuthPayload>, RegisterRequest>({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: res } = await queryFulfilled;
          if (res.data?.access_token) {
            if (typeof window !== "undefined") {
              localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, res.data.access_token);
            }
            dispatch(
              setCredentials({
                user: res.data.user,
                accessToken: res.data.access_token,
              }),
            );
            dispatch(
              baseApi.util.upsertQueryData("getMe", undefined, {
                success: true,
                message: res.message,
                data: res.data.user,
              }),
            );
            dispatch(
              baseApi.util.invalidateTags(["Rbac", "Dashboard", "Users"]),
            );
          }
        } catch {
          // Ditangani oleh pemanggil
        }
      },
    }),
    logout: builder.mutation<ApiResponse<{ logged_out: boolean }>, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } catch {
          // Tetap bersihkan sesi lokal
        } finally {
          if (typeof window !== "undefined") {
            localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
          }
          dispatch(clearCredentials());
          dispatch(baseApi.util.resetApiState());
        }
      },
    }),
    getMe: builder.query<ApiResponse<UserProfile>, void>({
      query: () => "/auth/me",
      providesTags: ["Auth"],
    }),

    // Dashboard
    getDashboardSummary: builder.query<ApiResponse<DashboardSummary>, void>({
      query: () => "/dashboard/summary",
      providesTags: ["Dashboard"],
    }),
    getRecentActivities: builder.query<ApiResponse<RecentActivityItem[]>, TableQueryParams | void>({
      query: (params) => `/dashboard/recent-activities${buildQueryString(params || undefined)}`,
      providesTags: ["Dashboard"],
    }),

    // Multi-School Organization
    getSchools: builder.query<ApiResponse<SchoolItem[]>, TableQueryParams | void>({
      query: (params) => `/schools${buildQueryString(params || undefined)}`,
      providesTags: ["Schools"],
    }),
    getSchoolById: builder.query<ApiResponse<SchoolItem>, string>({
      query: (id) => `/schools/${id}`,
      providesTags: ["Schools"],
    }),
    createSchool: builder.mutation<ApiResponse<SchoolItem>, CreateSchoolRequest>({
      query: (body) => ({ url: "/schools", method: "POST", body }),
      invalidatesTags: ["Schools", "Dashboard"],
    }),
    getSchoolClasses: builder.query<ApiResponse<ClassItem[]>, string>({
      query: (schoolId) => `/schools/${schoolId}/classes`,
      providesTags: ["Classes"],
    }),
    createSchoolClass: builder.mutation<
      ApiResponse<ClassItem>,
      { schoolId: string; body: CreateClassRequest }
    >({
      query: ({ schoolId, body }) => ({
        url: `/schools/${schoolId}/classes`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Classes", "Schools"],
    }),
    getSchoolStudents: builder.query<ApiResponse<SchoolStudentItem[]>, string>({
      query: (schoolId) => `/schools/${schoolId}/students`,
      providesTags: ["Schools", "Users"],
    }),
    importSchoolUsersCsv: builder.mutation<
      ApiResponse<CsvImportReport>,
      { schoolId: string; csv_content: string; class_id?: string; default_password?: string }
    >({
      query: ({ schoolId, ...body }) => ({
        url: `/schools/${schoolId}/import-users`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Schools", "Classes", "Users", "Dashboard"],
    }),
    joinClassByCode: builder.mutation<ApiResponse<ClassItem>, { join_code: string }>({
      query: (body) => ({ url: "/classes/join", method: "POST", body }),
      invalidatesTags: ["Schools", "Classes", "Auth"],
    }),

    // Users
    getUsers: builder.query<ApiResponse<UserListItem[]>, TableQueryParams | void>({
      query: (params) => `/users${buildQueryString(params || undefined)}`,
      providesTags: ["Users"],
    }),

    // GM-NEWS
    getNewsCategories: builder.query<ApiResponse<NewsCategory[]>, void>({
      query: () => "/news/categories",
      providesTags: ["News"],
    }),
    createNewsCategory: builder.mutation<ApiResponse<NewsCategory>, UpsertNewsCategoryRequest>({
      query: (body) => ({ url: "/news/categories", method: "POST", body }),
      invalidatesTags: ["News"],
    }),
    updateNewsCategory: builder.mutation<
      ApiResponse<NewsCategory>,
      { id: string; body: UpsertNewsCategoryRequest }
    >({
      query: ({ id, body }) => ({ url: `/news/categories/${id}`, method: "PUT", body }),
      invalidatesTags: ["News"],
    }),
    deleteNewsCategory: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/news/categories/${id}`, method: "DELETE" }),
      invalidatesTags: ["News"],
    }),
    getNewsTags: builder.query<ApiResponse<NewsTag[]>, void>({
      query: () => "/news/tags",
      providesTags: ["News"],
    }),
    getArticleById: builder.query<ApiResponse<ArticleDetail>, string>({
      query: (id) => `/news/articles/${id}`,
      providesTags: ["News"],
    }),
    uploadNewsThumbnail: builder.mutation<ApiResponse<UploadedImage>, FormData>({
      query: (formData) => ({
        url: "/news/upload-thumbnail",
        method: "POST",
        body: formData,
      }),
    }),
    getNews: builder.query<ApiResponse<ArticleListItem[]>, TableQueryParams | void>({
      query: (params) => `/news${buildQueryString(params || undefined)}`,
      providesTags: ["News"],
    }),
    getArticleBySlug: builder.query<ApiResponse<ArticleDetail>, string>({
      query: (slug) => `/news/${slug}`,
      providesTags: ["News"],
    }),
    createArticle: builder.mutation<ApiResponse<ArticleDetail>, UpsertArticleRequest>({
      query: (body) => ({ url: "/news", method: "POST", body }),
      invalidatesTags: ["News"],
    }),
    updateArticle: builder.mutation<
      ApiResponse<ArticleDetail>,
      { id: string; body: UpsertArticleRequest }
    >({
      query: ({ id, body }) => ({ url: `/news/articles/${id}`, method: "PUT", body }),
      invalidatesTags: ["News"],
    }),
    deleteArticle: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/news/articles/${id}`, method: "DELETE" }),
      invalidatesTags: ["News"],
    }),
    getNewsCommentsCms: builder.query<ApiResponse<CmsCommentItem[]>, { status?: string } | void>({
      query: (params) => {
        const st = params?.status && params.status !== "all" ? `?status=${encodeURIComponent(params.status)}` : "";
        return `/news/comments${st}`;
      },
      providesTags: ["News"],
    }),
    moderateNewsComment: builder.mutation<
      ApiResponse<CmsCommentItem>,
      { id: string; body: ModerateCommentRequest }
    >({
      query: ({ id, body }) => ({ url: `/news/comments/${id}`, method: "PUT", body }),
      invalidatesTags: ["News"],
    }),
    deleteNewsComment: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/news/comments/${id}`, method: "DELETE" }),
      invalidatesTags: ["News"],
    }),
    toggleArticleInteraction: builder.mutation<
      ApiResponse<{ interaction_type: string; active: boolean; total_count: number }>,
      { articleId: string; interaction_type: "like" | "bookmark" }
    >({
      query: ({ articleId, interaction_type }) => ({
        url: `/news/${articleId}/interactions`,
        method: "POST",
        body: { interaction_type },
      }),
      invalidatesTags: ["News"],
    }),
    addArticleComment: builder.mutation<
      ApiResponse<ArticleComment>,
      { articleId: string; body: string; parent_id?: string }
    >({
      query: ({ articleId, ...body }) => ({
        url: `/news/${articleId}/comments`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["News"],
    }),
    getEvents: builder.query<ApiResponse<EventItem[]>, void>({
      query: () => "/events",
      providesTags: ["Events"],
    }),
    createEvent: builder.mutation<ApiResponse<EventItem>, CreateEventRequest>({
      query: (body) => ({ url: "/events", method: "POST", body }),
      invalidatesTags: ["Events"],
    }),
    deleteEvent: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/events/${id}`, method: "DELETE" }),
      invalidatesTags: ["Events"],
    }),

    // GM-LEARN
    getCourseCategories: builder.query<ApiResponse<CourseCategory[]>, void>({
      query: () => "/course-categories",
      providesTags: ["Courses"],
    }),
    getCourses: builder.query<ApiResponse<CourseListItem[]>, TableQueryParams | void>({
      query: (params) => `/courses${buildQueryString(params || undefined)}`,
      providesTags: ["Courses"],
    }),
    createCourse: builder.mutation<ApiResponse<CourseDetail>, UpsertCourseRequest>({
      query: (body) => ({ url: "/courses", method: "POST", body }),
      invalidatesTags: ["Courses", "Dashboard"],
    }),
    updateCourse: builder.mutation<
      ApiResponse<CourseDetail>,
      { id: string; body: UpsertCourseRequest }
    >({
      query: ({ id, body }) => ({ url: `/courses/manage/${id}`, method: "PUT", body }),
      invalidatesTags: ["Courses", "Dashboard"],
    }),
    deleteCourse: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/courses/manage/${id}`, method: "DELETE" }),
      invalidatesTags: ["Courses", "Dashboard"],
    }),
    getCourseDetail: builder.query<ApiResponse<CourseDetail>, string>({
      query: (slug) => `/courses/${slug}`,
      providesTags: ["Courses"],
    }),
    createModule: builder.mutation<
      ApiResponse<CourseModuleItem>,
      { courseId: string; title: string; description?: string; order_index?: number }
    >({
      query: ({ courseId, ...body }) => ({
        url: `/courses/${courseId}/modules`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Courses"],
    }),
    updateModule: builder.mutation<
      ApiResponse<CourseModuleItem>,
      { id: string; body: UpsertModuleRequest }
    >({
      query: ({ id, body }) => ({ url: `/modules/${id}`, method: "PUT", body }),
      invalidatesTags: ["Courses"],
    }),
    deleteModule: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/modules/${id}`, method: "DELETE" }),
      invalidatesTags: ["Courses"],
    }),
    createLesson: builder.mutation<
      ApiResponse<LessonItem>,
      { moduleId: string } & UpsertLessonRequest
    >({
      query: ({ moduleId, ...body }) => ({
        url: `/modules/${moduleId}/lessons`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Courses"],
    }),
    updateLesson: builder.mutation<
      ApiResponse<LessonItem>,
      { id: string; body: UpsertLessonRequest }
    >({
      query: ({ id, body }) => ({ url: `/lessons/${id}`, method: "PUT", body }),
      invalidatesTags: ["Courses"],
    }),
    deleteLesson: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/lessons/${id}`, method: "DELETE" }),
      invalidatesTags: ["Courses"],
    }),
    createAssignment: builder.mutation<
      ApiResponse<AssignmentItem>,
      { courseId: string; body: UpsertAssignmentRequest }
    >({
      query: ({ courseId, body }) => ({
        url: `/courses/${courseId}/assignments`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Courses"],
    }),
    updateAssignment: builder.mutation<
      ApiResponse<AssignmentItem>,
      { id: string; body: UpsertAssignmentRequest }
    >({
      query: ({ id, body }) => ({ url: `/assignments/${id}`, method: "PUT", body }),
      invalidatesTags: ["Courses"],
    }),
    deleteAssignment: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/assignments/${id}`, method: "DELETE" }),
      invalidatesTags: ["Courses"],
    }),
    getQuizManage: builder.query<ApiResponse<CourseQuizManageItem>, string>({
      query: (id) => `/quizzes/${id}/manage`,
      providesTags: ["Courses"],
    }),
    createQuiz: builder.mutation<
      ApiResponse<CourseQuizManageItem>,
      { courseId: string; body: UpsertQuizRequest }
    >({
      query: ({ courseId, body }) => ({
        url: `/courses/${courseId}/quizzes`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Courses"],
    }),
    updateQuiz: builder.mutation<
      ApiResponse<CourseQuizManageItem>,
      { id: string; body: UpsertQuizRequest }
    >({
      query: ({ id, body }) => ({ url: `/quizzes/${id}`, method: "PUT", body }),
      invalidatesTags: ["Courses"],
    }),
    deleteQuiz: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/quizzes/${id}`, method: "DELETE" }),
      invalidatesTags: ["Courses"],
    }),
    enrollCourse: builder.mutation<ApiResponse<unknown>, string>({
      query: (courseId) => ({ url: `/courses/${courseId}/enroll`, method: "POST" }),
      invalidatesTags: ["Courses", "Dashboard"],
    }),
    updateLessonProgress: builder.mutation<
      ApiResponse<{
        lesson_id: string;
        status: string;
        watched_seconds: number;
        course_progress_percentage: number;
        enrollment_status: string;
      }>,
      { lessonId: string; watched_seconds: number; completed?: boolean }
    >({
      query: ({ lessonId, ...body }) => ({
        url: `/lessons/${lessonId}/progress`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Courses", "Dashboard"],
    }),
    getDiscussions: builder.query<ApiResponse<DiscussionItem[]>, string>({
      query: (courseId) => `/courses/${courseId}/discussions`,
      providesTags: ["Discussions"],
    }),
    createDiscussion: builder.mutation<
      ApiResponse<DiscussionItem>,
      { courseId: string; body: string; lesson_id?: string; parent_id?: string }
    >({
      query: ({ courseId, ...body }) => ({
        url: `/courses/${courseId}/discussions`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Discussions"],
    }),
    submitAssignment: builder.mutation<
      ApiResponse<SubmissionItem>,
      { assignmentId: string; submission_text: string; repo_or_demo_url?: string }
    >({
      query: ({ assignmentId, ...body }) => ({
        url: `/assignments/${assignmentId}/submit`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Courses", "Submissions"],
    }),
    getAssignmentSubmissions: builder.query<ApiResponse<SubmissionItem[]>, string>({
      query: (assignmentId) => `/assignments/${assignmentId}/submissions`,
      providesTags: ["Submissions"],
    }),
    gradeSubmission: builder.mutation<
      ApiResponse<SubmissionItem>,
      {
        submissionId: string;
        criteria_scores: { criterion_id: string; score: number; feedback?: string }[];
        feedback?: string;
        status?: "graded" | "revision_needed";
      }
    >({
      query: ({ submissionId, ...body }) => ({
        url: `/submissions/${submissionId}/grade`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Submissions", "Courses"],
    }),
    submitQuiz: builder.mutation<
      ApiResponse<QuizAttemptResult>,
      { quizId: string; answers: { question_id: string; selected_index: number }[] }
    >({
      query: ({ quizId, answers }) => ({
        url: `/quizzes/${quizId}/submit`,
        method: "POST",
        body: { answers },
      }),
      invalidatesTags: ["Courses"],
    }),

    // GM-EXAM — Bank Soal (6 tipe soal)
    getQuestions: builder.query<ApiResponse<QuestionItem[]>, TableQueryParams | void>({
      query: (params) => `/questions${buildQueryString(params || undefined)}`,
      providesTags: ["Questions"],
    }),
    getQuestion: builder.query<ApiResponse<QuestionItem>, string>({
      query: (id) => `/questions/${id}`,
      providesTags: ["Questions"],
    }),
    createQuestion: builder.mutation<ApiResponse<QuestionItem>, CreateQuestionRequest>({
      query: (body) => ({ url: "/questions", method: "POST", body }),
      invalidatesTags: ["Questions"],
    }),
    updateQuestion: builder.mutation<
      ApiResponse<QuestionItem>,
      { id: string; body: CreateQuestionRequest }
    >({
      query: ({ id, body }) => ({ url: `/questions/${id}`, method: "PUT", body }),
      invalidatesTags: ["Questions", "Exams", "ExamAnalytics"],
    }),
    deleteQuestion: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/questions/${id}`, method: "DELETE" }),
      invalidatesTags: ["Questions"],
    }),

    // GM-EXAM — Paket Ujian & CBT
    getExams: builder.query<ApiResponse<ExamListItem[]>, TableQueryParams | void>({
      query: (params) => `/exams${buildQueryString(params || undefined)}`,
      providesTags: ["Exams"],
    }),
    getExamDetail: builder.query<ApiResponse<ExamDetail>, string>({
      query: (id) => `/exams/${id}`,
      providesTags: ["Exams"],
    }),
    createExam: builder.mutation<ApiResponse<ExamDetail>, CreateExamRequest>({
      query: (body) => ({ url: "/exams", method: "POST", body }),
      invalidatesTags: ["Exams", "ExamAnalytics"],
    }),
    updateExam: builder.mutation<ApiResponse<ExamDetail>, { id: string; body: CreateExamRequest }>({
      query: ({ id, body }) => ({ url: `/exams/${id}`, method: "PUT", body }),
      invalidatesTags: ["Exams", "ExamAnalytics", "ExamSessions"],
    }),
    getExamAnalytics: builder.query<ApiResponse<ExamAnalytics>, string>({
      query: (id) => `/exams/${id}/analytics`,
      providesTags: ["ExamAnalytics"],
    }),
    startExam: builder.mutation<ApiResponse<ExamSessionStart>, string>({
      query: (examId) => ({ url: `/exams/${examId}/start`, method: "POST" }),
      invalidatesTags: ["ExamSessions", "Exams"],
    }),
    getExamSessions: builder.query<ApiResponse<ExamSessionListItem[]>, TableQueryParams | void>({
      query: (params) => `/exam-sessions${buildQueryString(params || undefined)}`,
      providesTags: ["ExamSessions"],
    }),
    getExamSession: builder.query<ApiResponse<ExamSessionStart>, string>({
      query: (id) => `/exam-sessions/${id}`,
      providesTags: ["ExamSessions"],
    }),
    saveExamAnswer: builder.mutation<
      ApiResponse<SaveAnswerResult>,
      { sessionId: string } & SaveExamAnswerRequest
    >({
      query: ({ sessionId, question_id, answer_payload }) => ({
        url: `/exam-sessions/${sessionId}/answers`,
        method: "PUT",
        body: { question_id, answer_payload },
      }),
    }),
    submitExamSession: builder.mutation<ApiResponse<ExamResult>, string>({
      query: (sessionId) => ({
        url: `/exam-sessions/${sessionId}/submit`,
        method: "POST",
      }),
      invalidatesTags: ["ExamSessions", "ExamResults", "Exams", "ExamAnalytics", "Certificates"],
    }),
    getExamResult: builder.query<ApiResponse<ExamResult>, string>({
      query: (sessionId) => `/exam-sessions/${sessionId}/result`,
      providesTags: ["ExamResults"],
    }),
    gradeExamSession: builder.mutation<
      ApiResponse<ExamResult>,
      { sessionId: string; body: GradeExamSessionRequest }
    >({
      query: ({ sessionId, body }) => ({
        url: `/exam-sessions/${sessionId}/grade`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["ExamSessions", "ExamResults", "ExamAnalytics", "Certificates"],
    }),
    postCheatEvent: builder.mutation<
      ApiResponse<CheatEventResult>,
      { sessionId: string } & CheatEventRequest
    >({
      query: ({ sessionId, ...body }) => ({
        url: `/exam-sessions/${sessionId}/cheat-events`,
        method: "POST",
        body,
      }),
    }),

    // E-Sertifikat & Verifikasi Publik
    getCertificates: builder.query<ApiResponse<CertificateItem[]>, TableQueryParams | void>({
      query: (params) => `/certificates${buildQueryString(params || undefined)}`,
      providesTags: ["Certificates"],
    }),
    getCertificate: builder.query<ApiResponse<CertificateItem>, string>({
      query: (id) => `/certificates/${id}`,
      providesTags: ["Certificates"],
    }),
    issueCertificate: builder.mutation<ApiResponse<CertificateItem>, IssueCertificateRequest>({
      query: (body) => ({ url: "/certificates/issue", method: "POST", body }),
      invalidatesTags: ["Certificates"],
    }),
    revokeCertificate: builder.mutation<ApiResponse<CertificateItem>, string>({
      query: (id) => ({ url: `/certificates/${id}/revoke`, method: "POST" }),
      invalidatesTags: ["Certificates", "ExamResults", "ExamSessions"],
    }),
    verifyCertificatePublic: builder.query<ApiResponse<PublicCertificateVerification>, string>({
      query: (code) => `/public/certificates/verify/${encodeURIComponent(code)}`,
      providesTags: ["Certificates"],
    }),

    // ================= GM-CAREER (Fase 3) =================
    getAssessmentTypes: builder.query<ApiResponse<AssessmentType[]>, void>({
      query: () => "/career/assessment-types",
      providesTags: ["Career"],
    }),
    startAssessment: builder.mutation<ApiResponse<AssessmentStart>, string>({
      query: (typeCode) => ({ url: `/career/assessments/${typeCode}/start`, method: "POST" }),
      invalidatesTags: ["Career"],
    }),
    submitAssessment: builder.mutation<
      ApiResponse<CareerResult>,
      { sessionId: string; body: SubmitAssessmentRequest }
    >({
      query: ({ sessionId, body }) => ({
        url: `/career/sessions/${sessionId}/submit`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["CareerResults", "Achievements"],
    }),
    getCareerResults: builder.query<ApiResponse<CareerResult[]>, TableQueryParams | void>({
      query: (params) => `/career/results${buildQueryString(params || undefined)}`,
      providesTags: ["CareerResults"],
    }),
    getCareerResult: builder.query<ApiResponse<CareerResult>, string>({
      query: (id) => `/career/results/${id}`,
      providesTags: ["CareerResults"],
    }),
    reviewCareerResult: builder.mutation<
      ApiResponse<CareerResult>,
      { id: string; body: ReviewCareerResultRequest }
    >({
      query: ({ id, body }) => ({ url: `/career/results/${id}/review`, method: "POST", body }),
      invalidatesTags: ["CareerResults"],
    }),
    getCareerReferences: builder.query<ApiResponse<CareerReference[]>, TableQueryParams | void>({
      query: (params) => `/career/references${buildQueryString(params || undefined)}`,
      providesTags: ["Career"],
    }),
    upsertCareerReference: builder.mutation<ApiResponse<CareerReference>, CreateCareerReferenceRequest>({
      query: (body) => ({ url: "/career/references", method: "POST", body }),
      invalidatesTags: ["Career"],
    }),

    // Alumni profile, portfolios & PDP visibility
    getMyAlumniProfile: builder.query<ApiResponse<AlumniProfile | null>, void>({
      query: () => "/alumni/profile",
      providesTags: ["Alumni"],
    }),
    upsertMyAlumniProfile: builder.mutation<ApiResponse<AlumniProfile>, UpsertAlumniProfileRequest>({
      query: (body) => ({ url: "/alumni/profile", method: "PUT", body }),
      invalidatesTags: ["Alumni", "Talent"],
    }),
    setAlumniVisibility: builder.mutation<ApiResponse<AlumniVisibility>, { is_public: boolean }>({
      query: (body) => ({ url: "/alumni/visibility", method: "POST", body }),
      invalidatesTags: ["Alumni", "Talent"],
    }),
    getMyPortfolios: builder.query<ApiResponse<AlumniPortfolio[]>, void>({
      query: () => "/alumni/portfolios",
      providesTags: ["Alumni"],
    }),
    createPortfolio: builder.mutation<ApiResponse<AlumniPortfolio>, UpsertPortfolioRequest>({
      query: (body) => ({ url: "/alumni/portfolios", method: "POST", body }),
      invalidatesTags: ["Alumni", "Talent"],
    }),
    updatePortfolio: builder.mutation<
      ApiResponse<AlumniPortfolio>,
      { id: string; body: UpsertPortfolioRequest }
    >({
      query: ({ id, body }) => ({ url: `/alumni/portfolios/${id}`, method: "PUT", body }),
      invalidatesTags: ["Alumni", "Talent"],
    }),
    deletePortfolio: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/alumni/portfolios/${id}`, method: "DELETE" }),
      invalidatesTags: ["Alumni", "Talent"],
    }),
    getPublicAlumni: builder.query<ApiResponse<AlumniProfile[]>, TableQueryParams | void>({
      query: (params) => `/public/alumni${buildQueryString(params || undefined)}`,
      providesTags: ["Talent"],
    }),
    getPublicAlumniDetail: builder.query<ApiResponse<AlumniProfile>, string>({
      query: (id) => `/public/alumni/${id}`,
      providesTags: ["Talent"],
    }),
    searchTalent: builder.query<ApiResponse<AlumniProfile[]>, TableQueryParams | void>({
      query: (params) => `/talent${buildQueryString(params || undefined)}`,
      providesTags: ["Talent"],
    }),
    getTalentDetail: builder.query<ApiResponse<AlumniProfile>, string>({
      query: (id) => `/talent/${id}`,
      providesTags: ["Talent"],
    }),
    recordConsent: builder.mutation<ApiResponse<ConsentRecord>, ConsentRecordRequest>({
      query: (body) => ({ url: "/users/me/consents", method: "POST", body }),
      invalidatesTags: ["Consents", "Alumni", "Auth"],
    }),

    // Job Board
    getIndustryPartners: builder.query<ApiResponse<IndustryPartner[]>, void>({
      query: () => "/industry-partners",
      providesTags: ["Jobs"],
    }),
    getJobs: builder.query<ApiResponse<JobPosting[]>, TableQueryParams | void>({
      query: (params) => `/jobs${buildQueryString(params || undefined)}`,
      providesTags: ["Jobs"],
    }),
    getJob: builder.query<ApiResponse<JobPosting>, string>({
      query: (id) => `/jobs/${id}`,
      providesTags: ["Jobs"],
    }),
    createJob: builder.mutation<ApiResponse<JobPosting>, CreateJobRequest>({
      query: (body) => ({ url: "/jobs", method: "POST", body }),
      invalidatesTags: ["Jobs"],
    }),
    updateJob: builder.mutation<ApiResponse<JobPosting>, { id: string; body: UpdateJobRequest }>({
      query: ({ id, body }) => ({ url: `/jobs/${id}`, method: "PUT", body }),
      invalidatesTags: ["Jobs"],
    }),
    applyToJob: builder.mutation<
      ApiResponse<JobApplication>,
      { id: string; body: ApplyJobRequest }
    >({
      query: ({ id, body }) => ({ url: `/jobs/${id}/apply`, method: "POST", body }),
      invalidatesTags: ["Jobs", "Applications"],
    }),
    getJobApplications: builder.query<ApiResponse<JobApplication[]>, TableQueryParams | void>({
      query: (params) => `/job-applications${buildQueryString(params || undefined)}`,
      providesTags: ["Applications"],
    }),
    updateApplicationStatus: builder.mutation<
      ApiResponse<JobApplication>,
      { id: string; body: UpdateApplicationStatusRequest }
    >({
      query: ({ id, body }) => ({ url: `/job-applications/${id}/status`, method: "PUT", body }),
      invalidatesTags: ["Applications"],
    }),

    // ================= GM-INSPIRE (Fase 3) =================
    getDailyQuote: builder.query<ApiResponse<DailyQuote>, void>({
      query: () => "/inspire/quotes/daily",
      providesTags: ["Inspire"],
    }),
    getQuotes: builder.query<ApiResponse<Motivation[]>, TableQueryParams | void>({
      query: (params) => `/inspire/quotes${buildQueryString(params || undefined)}`,
      providesTags: ["Inspire"],
    }),
    createQuote: builder.mutation<ApiResponse<Motivation>, UpsertQuoteRequest>({
      query: (body) => ({ url: "/inspire/quotes", method: "POST", body }),
      invalidatesTags: ["Inspire"],
    }),
    updateQuote: builder.mutation<
      ApiResponse<Motivation>,
      { id: string; body: UpsertQuoteRequest }
    >({
      query: ({ id, body }) => ({ url: `/inspire/quotes/${id}`, method: "PUT", body }),
      invalidatesTags: ["Inspire"],
    }),
    getStories: builder.query<ApiResponse<Motivation[]>, TableQueryParams | void>({
      query: (params) => `/inspire/stories${buildQueryString(params || undefined)}`,
      providesTags: ["Inspire"],
    }),
    getStory: builder.query<ApiResponse<Motivation>, string>({
      query: (id) => `/inspire/stories/${id}`,
      providesTags: ["Inspire"],
    }),
    createStory: builder.mutation<ApiResponse<Motivation>, UpsertStoryRequest>({
      query: (body) => ({ url: "/inspire/stories", method: "POST", body }),
      invalidatesTags: ["Inspire"],
    }),
    updateStory: builder.mutation<
      ApiResponse<Motivation>,
      { id: string; body: UpsertStoryRequest }
    >({
      query: ({ id, body }) => ({ url: `/inspire/stories/${id}`, method: "PUT", body }),
      invalidatesTags: ["Inspire"],
    }),
    getChallenges: builder.query<ApiResponse<Challenge[]>, TableQueryParams | void>({
      query: (params) => `/inspire/challenges${buildQueryString(params || undefined)}`,
      providesTags: ["Inspire"],
    }),
    createChallenge: builder.mutation<ApiResponse<Challenge>, CreateChallengeRequest>({
      query: (body) => ({ url: "/inspire/challenges", method: "POST", body }),
      invalidatesTags: ["Inspire"],
    }),
    updateChallenge: builder.mutation<
      ApiResponse<Challenge>,
      { id: string; body: UpdateChallengeRequest }
    >({
      query: ({ id, body }) => ({ url: `/inspire/challenges/${id}`, method: "PUT", body }),
      invalidatesTags: ["Inspire"],
    }),
    createReflection: builder.mutation<ApiResponse<Reflection>, CreateReflectionRequest>({
      query: (body) => ({ url: "/inspire/reflections", method: "POST", body }),
      invalidatesTags: ["Inspire", "Achievements"],
    }),
    getReflections: builder.query<ApiResponse<Reflection[]>, TableQueryParams | void>({
      query: (params) => `/inspire/reflections${buildQueryString(params || undefined)}`,
      providesTags: ["Inspire"],
    }),
    getMyAchievements: builder.query<ApiResponse<UserAchievements>, void>({
      query: () => "/users/me/achievements",
      providesTags: ["Achievements"],
    }),
    getReports: builder.query<ApiResponse<ContentReport[]>, TableQueryParams | void>({
      query: (params) => `/inspire/reports${buildQueryString(params || undefined)}`,
      providesTags: ["Reports"],
    }),
    createReport: builder.mutation<ApiResponse<ContentReport>, CreateReportRequest>({
      query: (body) => ({ url: "/inspire/reports", method: "POST", body }),
      invalidatesTags: ["Reports"],
    }),
    resolveReport: builder.mutation<
      ApiResponse<ContentReport>,
      { id: string; body: ResolveReportRequest }
    >({
      query: ({ id, body }) => ({ url: `/inspire/reports/${id}/resolve`, method: "PUT", body }),
      invalidatesTags: ["Reports", "Inspire"],
    }),

    // ================= AI ENGINE / GEN-BOT (Fase 4) =================
    postAiChat: builder.mutation<ApiResponse<AiChatResponse>, AiChatRequest>({
      query: (body) => ({ url: "/ai/chat", method: "POST", body }),
      invalidatesTags: ["AI"],
    }),
    getAiQuota: builder.query<ApiResponse<AiQuotaConfig>, void>({
      query: () => "/ai/quota",
      providesTags: ["AI"],
    }),
    getAiUsage: builder.query<ApiResponse<AiUsageLog[]>, { limit?: number } | void>({
      query: (params) => `/ai/usage?limit=${params?.limit ?? 25}`,
      providesTags: ["AI"],
    }),
    reindexKnowledge: builder.mutation<ApiResponse<AiReindexResult>, { course_id: string }>({
      query: (body) => ({ url: "/ai/knowledge/reindex", method: "POST", body }),
      invalidatesTags: ["AI"],
    }),
    interpretCareerWithAi: builder.mutation<ApiResponse<AiCareerInterpret>, AiCareerInterpretRequest>({
      query: (body) => ({ url: "/ai/career/interpret", method: "POST", body }),
      invalidatesTags: ["AI"],
    }),
    assistContentWithAi: builder.mutation<ApiResponse<AiContentAssist>, AiContentAssistRequest>({
      query: (body) => ({ url: "/ai/content/assist", method: "POST", body }),
      invalidatesTags: ["AI"],
    }),
    createEssayDraft: builder.mutation<ApiResponse<AiEssayDraft>, AiCreateEssayDraftRequest>({
      query: (body) => ({ url: "/ai/essays/draft", method: "POST", body }),
      invalidatesTags: ["AI"],
    }),
    getEssayDrafts: builder.query<ApiResponse<AiEssayDraft[]>, { status?: string; limit?: number } | void>({
      query: (params) => {
        const qs = new URLSearchParams();
        if (params?.status && params.status !== "all") qs.set("status", params.status);
        qs.set("limit", String(params?.limit ?? 30));
        return `/ai/essay-drafts?${qs.toString()}`;
      },
      providesTags: ["AI"],
    }),
    reviewEssayDraft: builder.mutation<
      ApiResponse<AiEssayDraft>,
      { id: string; body: AiReviewDraftRequest }
    >({
      query: ({ id, body }) => ({ url: `/ai/essay-drafts/${id}/review`, method: "PUT", body }),
      invalidatesTags: ["AI"],
    }),

    // ================= RBAC — Menu Database & Role Matrix CRUD =================
    getMyMenus: builder.query<ApiResponse<MyMenuItem[]>, void>({
      query: () => "/rbac/my-menus",
      providesTags: ["Rbac", "Auth"],
    }),
    getRbacMatrix: builder.query<ApiResponse<RbacMatrix>, void>({
      query: () => "/rbac/matrix",
      providesTags: ["Rbac"],
    }),
    updateRoleMatrix: builder.mutation<
      ApiResponse<RoleMenuPermission[]>,
      { roleId: string; body: UpdateRoleMatrixRequest }
    >({
      query: ({ roleId, body }) => ({
        url: `/rbac/roles/${roleId}/matrix`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Rbac"],
    }),
    getRbacRoles: builder.query<ApiResponse<RbacRole[]>, void>({
      query: () => "/rbac/roles",
      providesTags: ["Rbac"],
    }),
    createRbacRole: builder.mutation<ApiResponse<RbacRole>, CreateRbacRoleRequest>({
      query: (body) => ({ url: "/rbac/roles", method: "POST", body }),
      invalidatesTags: ["Rbac"],
    }),
    updateRbacRole: builder.mutation<
      ApiResponse<RbacRole>,
      { id: string; body: UpdateRbacRoleRequest }
    >({
      query: ({ id, body }) => ({ url: `/rbac/roles/${id}`, method: "PUT", body }),
      invalidatesTags: ["Rbac"],
    }),
    deleteRbacRole: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/rbac/roles/${id}`, method: "DELETE" }),
      invalidatesTags: ["Rbac"],
    }),
    getRbacMenus: builder.query<ApiResponse<RbacMenu[]>, void>({
      query: () => "/rbac/menus",
      providesTags: ["Rbac"],
    }),
    createRbacMenu: builder.mutation<ApiResponse<RbacMenu>, UpsertRbacMenuRequest>({
      query: (body) => ({ url: "/rbac/menus", method: "POST", body }),
      invalidatesTags: ["Rbac"],
    }),
    updateRbacMenu: builder.mutation<
      ApiResponse<RbacMenu>,
      { id: string; body: UpsertRbacMenuRequest }
    >({
      query: ({ id, body }) => ({ url: `/rbac/menus/${id}`, method: "PUT", body }),
      invalidatesTags: ["Rbac"],
    }),
    deleteRbacMenu: builder.mutation<ApiResponse<{ deleted: boolean }>, string>({
      query: (id) => ({ url: `/rbac/menus/${id}`, method: "DELETE" }),
      invalidatesTags: ["Rbac"],
    }),
    updateUserRoles: builder.mutation<
      ApiResponse<UserRolesResult>,
      { userId: string; body: UpdateUserRolesRequest }
    >({
      query: ({ userId, body }) => ({
        url: `/users/${userId}/roles`,
        method: "PUT",
        body,
      }),
      invalidatesTags: ["Users", "Rbac", "Auth"],
    }),

    // Featured Programs (Landing Page)
    getPublicPrograms: builder.query<ApiResponse<FeaturedProgram[]>, void>({
      query: () => ({ url: "/programs" }),
      providesTags: ["FeaturedPrograms"],
    }),
    getAdminPrograms: builder.query<ApiResponse<FeaturedProgram[]>, void>({
      query: () => ({ url: "/admin/programs" }),
      providesTags: ["FeaturedPrograms"],
    }),
    createFeaturedProgram: builder.mutation<
      ApiResponse<FeaturedProgram>,
      UpsertFeaturedProgramRequest
    >({
      query: (body) => ({ url: "/admin/programs", method: "POST", body }),
      invalidatesTags: ["FeaturedPrograms"],
    }),
    updateFeaturedProgram: builder.mutation<
      ApiResponse<FeaturedProgram>,
      { id: string; body: UpsertFeaturedProgramRequest }
    >({
      query: ({ id, body }) => ({ url: `/admin/programs/${id}`, method: "PUT", body }),
      invalidatesTags: ["FeaturedPrograms"],
    }),
    deleteFeaturedProgram: builder.mutation<
      ApiResponse<{ deleted: boolean; id: string }>,
      string
    >({
      query: (id) => ({ url: `/admin/programs/${id}`, method: "DELETE" }),
      invalidatesTags: ["FeaturedPrograms"],
    }),
    reorderFeaturedPrograms: builder.mutation<
      ApiResponse<FeaturedProgram[]>,
      ReorderFeaturedProgramsRequest
    >({
      query: (body) => ({ url: "/admin/programs/reorder", method: "PUT", body }),
      invalidatesTags: ["FeaturedPrograms"],
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useGetMeQuery,
  useGetDashboardSummaryQuery,
  useGetRecentActivitiesQuery,
  useGetSchoolsQuery,
  useGetSchoolByIdQuery,
  useCreateSchoolMutation,
  useGetSchoolClassesQuery,
  useCreateSchoolClassMutation,
  useGetSchoolStudentsQuery,
  useImportSchoolUsersCsvMutation,
  useJoinClassByCodeMutation,
  useGetUsersQuery,
  useGetNewsCategoriesQuery,
  useCreateNewsCategoryMutation,
  useUpdateNewsCategoryMutation,
  useDeleteNewsCategoryMutation,
  useGetNewsTagsQuery,
  useGetArticleByIdQuery,
  useUploadNewsThumbnailMutation,
  useGetNewsQuery,
  useGetArticleBySlugQuery,
  useLazyGetArticleBySlugQuery,
  useCreateArticleMutation,
  useUpdateArticleMutation,
  useDeleteArticleMutation,
  useGetNewsCommentsCmsQuery,
  useModerateNewsCommentMutation,
  useDeleteNewsCommentMutation,
  useToggleArticleInteractionMutation,
  useAddArticleCommentMutation,
  useGetEventsQuery,
  useCreateEventMutation,
  useDeleteEventMutation,
  useGetCourseCategoriesQuery,
  useGetCoursesQuery,
  useCreateCourseMutation,
  useGetCourseDetailQuery,
  useCreateModuleMutation,
  useCreateLessonMutation,
  useEnrollCourseMutation,
  useUpdateLessonProgressMutation,
  useGetDiscussionsQuery,
  useCreateDiscussionMutation,
  useUpdateCourseMutation,
  useDeleteCourseMutation,
  useUpdateModuleMutation,
  useDeleteModuleMutation,
  useUpdateLessonMutation,
  useDeleteLessonMutation,
  useCreateAssignmentMutation,
  useUpdateAssignmentMutation,
  useDeleteAssignmentMutation,
  useGetQuizManageQuery,
  useCreateQuizMutation,
  useUpdateQuizMutation,
  useDeleteQuizMutation,
  useSubmitAssignmentMutation,
  useGetAssignmentSubmissionsQuery,
  useGradeSubmissionMutation,
  useSubmitQuizMutation,
  useGetQuestionsQuery,
  useGetQuestionQuery,
  useCreateQuestionMutation,
  useUpdateQuestionMutation,
  useDeleteQuestionMutation,
  useGetExamsQuery,
  useGetExamDetailQuery,
  useCreateExamMutation,
  useUpdateExamMutation,
  useGetExamAnalyticsQuery,
  useStartExamMutation,
  useGetExamSessionsQuery,
  useGetExamSessionQuery,
  useSaveExamAnswerMutation,
  useSubmitExamSessionMutation,
  useGetExamResultQuery,
  useGradeExamSessionMutation,
  usePostCheatEventMutation,
  useGetCertificatesQuery,
  useGetCertificateQuery,
  useIssueCertificateMutation,
  useRevokeCertificateMutation,
  useVerifyCertificatePublicQuery,
  useGetAssessmentTypesQuery,
  useStartAssessmentMutation,
  useSubmitAssessmentMutation,
  useGetCareerResultsQuery,
  useGetCareerResultQuery,
  useReviewCareerResultMutation,
  useGetCareerReferencesQuery,
  useUpsertCareerReferenceMutation,
  useGetMyAlumniProfileQuery,
  useUpsertMyAlumniProfileMutation,
  useSetAlumniVisibilityMutation,
  useGetMyPortfoliosQuery,
  useCreatePortfolioMutation,
  useUpdatePortfolioMutation,
  useDeletePortfolioMutation,
  useGetPublicAlumniQuery,
  useGetPublicAlumniDetailQuery,
  useSearchTalentQuery,
  useGetTalentDetailQuery,
  useRecordConsentMutation,
  useGetIndustryPartnersQuery,
  useGetJobsQuery,
  useGetJobQuery,
  useCreateJobMutation,
  useUpdateJobMutation,
  useApplyToJobMutation,
  useGetJobApplicationsQuery,
  useUpdateApplicationStatusMutation,
  useGetDailyQuoteQuery,
  useGetQuotesQuery,
  useCreateQuoteMutation,
  useUpdateQuoteMutation,
  useGetStoriesQuery,
  useGetStoryQuery,
  useCreateStoryMutation,
  useUpdateStoryMutation,
  useGetChallengesQuery,
  useCreateChallengeMutation,
  useUpdateChallengeMutation,
  useCreateReflectionMutation,
  useGetReflectionsQuery,
  useGetMyAchievementsQuery,
  useGetReportsQuery,
  useCreateReportMutation,
  useResolveReportMutation,
  usePostAiChatMutation,
  useGetAiQuotaQuery,
  useGetAiUsageQuery,
  useReindexKnowledgeMutation,
  useInterpretCareerWithAiMutation,
  useAssistContentWithAiMutation,
  useCreateEssayDraftMutation,
  useGetEssayDraftsQuery,
  useReviewEssayDraftMutation,
  useGetMyMenusQuery,
  useGetRbacMatrixQuery,
  useUpdateRoleMatrixMutation,
  useGetRbacRolesQuery,
  useCreateRbacRoleMutation,
  useUpdateRbacRoleMutation,
  useDeleteRbacRoleMutation,
  useGetRbacMenusQuery,
  useCreateRbacMenuMutation,
  useUpdateRbacMenuMutation,
  useDeleteRbacMenuMutation,
  useUpdateUserRolesMutation,
  useGetPublicProgramsQuery,
  useGetAdminProgramsQuery,
  useCreateFeaturedProgramMutation,
  useUpdateFeaturedProgramMutation,
  useDeleteFeaturedProgramMutation,
  useReorderFeaturedProgramsMutation,
} = baseApi;
