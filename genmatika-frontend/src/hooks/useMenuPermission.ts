"use client";

import { useMemo } from "react";
import { useAppSelector } from "@/store";
import { useGetMyMenusQuery } from "@/store/api/baseApi";

export interface MenuPermissionState {
  canCreate: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  isLoading: boolean;
}

export function useMenuPermission(menuCode: string): MenuPermissionState {
  const user = useAppSelector((s) => s.auth.user);
  const isSuperAdmin = Boolean(user?.roles?.includes("super_admin"));
  const { data, isLoading } = useGetMyMenusQuery(undefined, { skip: !user });

  return useMemo(() => {
    if (isSuperAdmin) {
      return {
        canCreate: true,
        canRead: true,
        canUpdate: true,
        canDelete: true,
        isLoading: false,
      };
    }

    const found = (data?.data ?? []).find((m) => m.code === menuCode);
    if (!found) {
      return {
        canCreate: false,
        canRead: false,
        canUpdate: false,
        canDelete: false,
        isLoading,
      };
    }

    return {
      canCreate: found.can_create,
      canRead: found.can_read,
      canUpdate: found.can_update,
      canDelete: found.can_delete,
      isLoading,
    };
  }, [data, isLoading, isSuperAdmin, menuCode]);
}
