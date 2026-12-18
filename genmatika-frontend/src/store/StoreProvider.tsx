"use client";

import { useEffect, useRef } from "react";
import { Provider } from "react-redux";
import { makeStore, type AppStore, useAppDispatch, useAppSelector } from "@/store";
import { useGetMeQuery } from "@/store/api/baseApi";
import { clearCredentials, setCredentials } from "@/store/slices/authSlice";
import { setTheme } from "@/store/slices/uiSlice";

function StoreBootstrap({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((s) => s.ui.theme);
  const { data, isSuccess, isError } = useGetMeQuery();

  useEffect(() => {
    const savedTheme = localStorage.getItem("genmatika_theme");
    if (savedTheme === "dark" || savedTheme === "light") {
      dispatch(setTheme(savedTheme));
    }
  }, [dispatch]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("genmatika_theme", theme);
  }, [theme]);

  useEffect(() => {
    if (isSuccess && data?.data) {
      const token = localStorage.getItem("genmatika_access_token");
      dispatch(setCredentials({ user: data.data, accessToken: token }));
    } else if (isError) {
      dispatch(clearCredentials());
    }
  }, [isSuccess, isError, data, dispatch]);

  return <>{children}</>;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const storeRef = useRef<AppStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = makeStore();
  }

  return (
    <Provider store={storeRef.current}>
      <StoreBootstrap>{children}</StoreBootstrap>
    </Provider>
  );
}
