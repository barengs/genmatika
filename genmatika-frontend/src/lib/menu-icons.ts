import type { ComponentType } from "react";
import {
  Award,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  Circle,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Folder,
  Globe,
  KeyRound,
  Layers,
  LayoutDashboard,
  Newspaper,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

export const MENU_ICON_MAP: Record<string, ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Newspaper,
  BookOpen,
  ClipboardCheck,
  Briefcase,
  Sparkles,
  Bot,
  Building2,
  Users,
  ShieldCheck,
  Award,
  Globe,
  ExternalLink,
  Settings,
  KeyRound,
  Layers,
  FileText,
  Folder,
  BarChart3,
  Circle,
};

export const MENU_ICON_OPTIONS = Object.keys(MENU_ICON_MAP);

export function resolveMenuIcon(name?: string | null): ComponentType<{ className?: string }> {
  if (!name) return Circle;
  return MENU_ICON_MAP[name] ?? Circle;
}
