import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  module: string;
  read: boolean;
  createdAt: string;
}

export interface NotificationState {
  items: NotificationItem[];
}

const initialState: NotificationState = {
  items: [
    {
      id: "notif-1",
      title: "Sertifikasi AI Literacy Batch 4",
      message: "4 peserta baru saja menyelesaikan ujian CBT dengan tingkat kelulusan 100%.",
      module: "GM-EXAM",
      read: false,
      createdAt: "5 menit lalu",
    },
    {
      id: "notif-2",
      title: "Pendaftaran Sekolah Mitra Baru",
      message: "SMAN 2 Harapan Medan mengajukan verifikasi kemitraan sekolah.",
      module: "ORGANIZATION",
      read: false,
      createdAt: "1 jam lalu",
    },
    {
      id: "notif-3",
      title: "OpenAPI Swagger Aktif",
      message: "Spesifikasi API Rust Loco.rs v2.1 tersedia pada /swagger-ui.",
      module: "SYSTEM",
      read: true,
      createdAt: "Hari ini",
    },
  ],
};

export const notificationSlice = createSlice({
  name: "notification",
  initialState,
  reducers: {
    pushNotification(state, action: PayloadAction<Omit<NotificationItem, "read">>) {
      state.items.unshift({ ...action.payload, read: false });
    },
    markNotificationRead(state, action: PayloadAction<string>) {
      const target = state.items.find((n) => n.id === action.payload);
      if (target) target.read = true;
    },
    markAllNotificationsRead(state) {
      state.items.forEach((n) => {
        n.read = true;
      });
    },
  },
});

export const { pushNotification, markNotificationRead, markAllNotificationsRead } =
  notificationSlice.actions;
export default notificationSlice.reducer;
