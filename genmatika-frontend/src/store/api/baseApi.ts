import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type {
  ApiResponse,
  ArticleComment,
  ArticleDetail,
  ArticleListItem,
  AuthPayload,
  CertificateItem,
  CheatEventRequest,
  CheatEventResult,
  ClassItem,
  CourseCategory,
  CourseDetail,
  CourseListItem,
  CourseModuleItem,
  CreateClassRequest,
  CreateEventRequest,
  CreateExamRequest,
  CreateQuestionRequest,
  CreateSchoolRequest,
  CsvImportReport,
  DashboardSummary,
  DiscussionItem,
  EventItem,
  ExamAnalytics,
  ExamDetail,
  ExamListItem,
  ExamResult,
  ExamSessionListItem,
  ExamSessionStart,
  GradeExamSessionRequest,
  IssueCertificateRequest,
  LessonItem,
  LoginRequest,
  NewsCategory,
  PublicCertificateVerification,
  QuestionItem,
  QuizAttemptResult,
  RecentActivityItem,
  RegisterRequest,
  SaveAnswerResult,
  SaveExamAnswerRequest,
  SchoolItem,
  SchoolStudentItem,
  SubmissionItem,
  TableQueryParams,
  UpsertArticleRequest,
  UserListItem,
  UserProfile,
} from "@/lib/types";
import type { RootState } from "@/store";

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
  if (params.all) search.set("all", "true");
  const qs = search.toString();
  return qs ? `?${qs}` : "";
};

export const baseApi = createApi({
  reducerPath: "genmatikaApi",
  baseQuery: fetchBaseQuery({
    baseUrl: "/api/v1",
    credentials: "include",
    prepareHeaders: (headers, { getState }) => {
      const state = getState() as RootState;
      const token =
        state.auth.accessToken ||
        (typeof window !== "undefined" ? localStorage.getItem("genmatika_access_token") : null);
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      return headers;
    },
  }),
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
  ],
  endpoints: (builder) => ({
    // Auth
    login: builder.mutation<ApiResponse<AuthPayload>, LoginRequest>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
      invalidatesTags: ["Auth", "Dashboard", "Schools", "Users", "Courses"],
    }),
    register: builder.mutation<ApiResponse<AuthPayload>, RegisterRequest>({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
      invalidatesTags: ["Auth", "Dashboard", "Users"],
    }),
    logout: builder.mutation<ApiResponse<{ logged_out: boolean }>, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
      invalidatesTags: ["Auth", "Dashboard", "Schools", "Users", "Courses"],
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

    // GM-LEARN
    getCourseCategories: builder.query<ApiResponse<CourseCategory[]>, void>({
      query: () => "/course-categories",
      providesTags: ["Courses"],
    }),
    getCourses: builder.query<ApiResponse<CourseListItem[]>, TableQueryParams | void>({
      query: (params) => `/courses${buildQueryString(params || undefined)}`,
      providesTags: ["Courses"],
    }),
    createCourse: builder.mutation<
      ApiResponse<CourseDetail>,
      {
        title: string;
        category_id?: string;
        description?: string;
        level?: string;
        duration_hours?: number;
        passing_score?: number;
      }
    >({
      query: (body) => ({ url: "/courses", method: "POST", body }),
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
    createLesson: builder.mutation<
      ApiResponse<LessonItem>,
      {
        moduleId: string;
        title: string;
        lesson_type: string;
        content_markdown?: string;
        video_url?: string;
        pdf_url?: string;
        live_meeting_url?: string;
        duration_minutes?: number;
        order_index?: number;
      }
    >({
      query: ({ moduleId, ...body }) => ({
        url: `/modules/${moduleId}/lessons`,
        method: "POST",
        body,
      }),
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
  useGetNewsQuery,
  useGetArticleBySlugQuery,
  useCreateArticleMutation,
  useToggleArticleInteractionMutation,
  useAddArticleCommentMutation,
  useGetEventsQuery,
  useCreateEventMutation,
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
} = baseApi;
