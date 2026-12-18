import { AdminShell } from "@/components/layout/AdminShell";

export default function AdminWorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
