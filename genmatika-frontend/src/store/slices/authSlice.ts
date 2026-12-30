import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { UserProfile } from "@/lib/types";

export interface AuthState {
  user: UserProfile | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  hydrated: boolean;
}

const initialState: AuthState = {
  user: null,
  accessToken: null,
  isAuthenticated: false,
  hydrated: false,
};

export const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setCredentials(
      state,
      action: PayloadAction<{ user: UserProfile; accessToken?: string | null }>,
    ) {
      state.user = action.payload.user;
      if (action.payload.accessToken !== undefined) {
        state.accessToken = action.payload.accessToken;
      }
      state.isAuthenticated = true;
      state.hydrated = true;
    },
    clearCredentials(state) {
      state.user = null;
      state.accessToken = null;
      state.isAuthenticated = false;
      state.hydrated = true;
    },
    setAccessToken(state, action: PayloadAction<string | null>) {
      state.accessToken = action.payload;
    },
    markHydrated(state) {
      state.hydrated = true;
    },
  },
});

export const { setCredentials, clearCredentials, setAccessToken, markHydrated } = authSlice.actions;
export default authSlice.reducer;
