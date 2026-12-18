import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export interface ExamAnswerDraft {
  questionId: string;
  payload: unknown;
  updatedAt: string;
  synced: boolean;
}

export interface ExamHydratedAnswer {
  payload: unknown;
  updatedAt: string;
  synced: boolean;
}

export interface ExamState {
  activeSessionId: string | null;
  remainingSeconds: number | null;
  cheatWarnings: number;
  sessionStatus: string | null;
  answers: Record<string, ExamAnswerDraft>;
}

const initialState: ExamState = {
  activeSessionId: null,
  remainingSeconds: null,
  cheatWarnings: 0,
  sessionStatus: null,
  answers: {},
};

export const examSlice = createSlice({
  name: "exam",
  initialState,
  reducers: {
    startExamSession(state, action: PayloadAction<{ sessionId: string; remainingSeconds: number }>) {
      state.activeSessionId = action.payload.sessionId;
      state.remainingSeconds = action.payload.remainingSeconds;
      state.cheatWarnings = 0;
      state.sessionStatus = "in_progress";
      state.answers = {};
    },
    hydrateExamSession(
      state,
      action: PayloadAction<{
        sessionId: string;
        remainingSeconds: number;
        cheatWarnings: number;
        sessionStatus: string;
        answers: Record<string, ExamHydratedAnswer>;
      }>,
    ) {
      state.activeSessionId = action.payload.sessionId;
      state.remainingSeconds = action.payload.remainingSeconds;
      state.cheatWarnings = action.payload.cheatWarnings;
      state.sessionStatus = action.payload.sessionStatus;
      state.answers = {};
      for (const [questionId, entry] of Object.entries(action.payload.answers)) {
        state.answers[questionId] = {
          questionId,
          payload: entry.payload,
          updatedAt: entry.updatedAt,
          synced: entry.synced,
        };
      }
    },
    bufferExamAnswer(
      state,
      action: PayloadAction<{ questionId: string; payload: unknown; updatedAt?: string }>,
    ) {
      state.answers[action.payload.questionId] = {
        questionId: action.payload.questionId,
        payload: action.payload.payload,
        updatedAt: action.payload.updatedAt ?? new Date().toISOString(),
        synced: false,
      };
    },
    markAnswerSynced(state, action: PayloadAction<string>) {
      const draft = state.answers[action.payload];
      if (draft) {
        draft.synced = true;
      }
    },
    setRemainingSeconds(state, action: PayloadAction<number>) {
      state.remainingSeconds = Math.max(0, action.payload);
    },
    setCheatWarnings(state, action: PayloadAction<number>) {
      state.cheatWarnings = Math.max(0, action.payload);
    },
    incrementCheatWarning(state) {
      state.cheatWarnings += 1;
    },
    setExamSessionStatus(state, action: PayloadAction<string>) {
      state.sessionStatus = action.payload;
    },
    resetExamSession() {
      return initialState;
    },
  },
});

export const {
  startExamSession,
  hydrateExamSession,
  bufferExamAnswer,
  markAnswerSynced,
  setRemainingSeconds,
  setCheatWarnings,
  incrementCheatWarning,
  setExamSessionStatus,
  resetExamSession,
} = examSlice.actions;
export default examSlice.reducer;
