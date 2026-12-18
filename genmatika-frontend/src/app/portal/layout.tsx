import { PortalShell } from "@/components/layout/PortalShell";

export default function PortalWorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <PortalShell>{children}</PortalShell>;
}
