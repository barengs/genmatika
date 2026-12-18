import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type ThemeMode = "light" | "dark";
export type TrendRange = "ALL" | "1M" | "6M" | "1Y";

export interface UiState {
  sidebarCollapsed: boolean;
  mobileDrawerOpen: boolean;
  theme: ThemeMode;
  trendRange: TrendRange;
  globalSearch: string;
}

const initialState: UiState = {
  sidebarCollapsed: false,
  mobileDrawerOpen: false,
  theme: "light",
  trendRange: "1Y",
  globalSearch: "",
};

export const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    toggleSidebarCollapsed(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    setSidebarCollapsed(state, action: PayloadAction<boolean>) {
      state.sidebarCollapsed = action.payload;
    },
    setMobileDrawerOpen(state, action: PayloadAction<boolean>) {
      state.mobileDrawerOpen = action.payload;
    },
    toggleTheme(state) {
      state.theme = state.theme === "light" ? "dark" : "light";
    },
    setTheme(state, action: PayloadAction<ThemeMode>) {
      state.theme = action.payload;
    },
    setTrendRange(state, action: PayloadAction<TrendRange>) {
      state.trendRange = action.payload;
    },
    setGlobalSearch(state, action: PayloadAction<string>) {
      state.globalSearch = action.payload;
    },
  },
});

export const {
  toggleSidebarCollapsed,
  setSidebarCollapsed,
  setMobileDrawerOpen,
  toggleTheme,
  setTheme,
  setTrendRange,
  setGlobalSearch,
} = uiSlice.actions;
export default uiSlice.reducer;
