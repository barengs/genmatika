"use client";

import { useEffect, useRef } from "react";
import { Provider } from "react-redux";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { makeStore, type AppStore, useAppDispatch, useAppSelector } from "@/store";
import { useGetMeQuery } from "@/store/api/baseApi";
import { clearCredentials, setCredentials } from "@/store/slices/authSlice";
import { setTheme } from "@/store/slices/uiSlice";

function StoreBootstrap({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((s) => s.ui.theme);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const { data, isSuccess, isError, isFetching } = useGetMeQuery(undefined, {
    skip: isAuthenticated,
  });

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
    if (isAuthenticated || isFetching) return;
    if (isSuccess && data?.data) {
      const token = localStorage.getItem("genmatika_access_token");
      dispatch(setCredentials({ user: data.data, accessToken: token }));
    } else if (isError) {
      localStorage.removeItem("genmatika_access_token");
      dispatch(clearCredentials());
    }
  }, [isAuthenticated, isFetching, isSuccess, isError, data, dispatch]);

  return (
    <>
      {children}
      <ToastContainer
        position="top-right"
        autoClose={4000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        pauseOnFocusLoss
        draggable
        pauseOnHover
        limit={4}
        theme={theme === "dark" ? "dark" : "light"}
      />
    </>
  );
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
