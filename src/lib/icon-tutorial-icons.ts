import {
  Accessibility,
  Building2,
  CalendarDays,
  Contrast,
  Download,
  Eye,
  FileSearch,
  GraduationCap,
  Hand,
  Image,
  Mail,
  Menu,
  MousePointerClick,
  Moon,
  Newspaper,
  Pause,
  Search,
  Send,
  SlidersHorizontal,
  Sun,
  UserPlus,
  Volume2,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import type { IconTutorialTarget } from "@/lib/icon-tutorials";

/** The icon of each tool in «مكتبة الفيديوهات وربط الأيقونات» (Lucide), instead of a question mark. */
const TOOL_ICONS: Record<string, LucideIcon[]> = {
  "accessibility.font-increase": [ZoomIn],
  "accessibility.font-decrease": [ZoomOut],
  "accessibility.high-contrast": [Contrast],
  "accessibility.theme": [Sun, Moon],
  "accessibility.reduce-motion": [Pause],
  "accessibility.read-aloud": [Volume2],
  "accessibility.tools": [Accessibility],
  "header.search": [Search],
  "header.mobile-menu": [Menu],
  "library.search": [FileSearch],
  "library.department-filter": [Building2],
  "library.year-filter": [GraduationCap],
  "library.preview": [Eye],
  "library.download": [Download],
  "schedule.filters": [SlidersHorizontal],
  "schedule.reset": [CalendarDays],
  "student.email-login": [Mail],
  "student.register": [UserPlus],
  "student.submit-message": [Send],
  "deaf-support.watch-video": [Hand],
  "news.open-story": [Newspaper],
  "gallery.open-photo": [Image],
};

/** Icons for a tool: its own, or its group's (accessibility tools) — never a question mark. */
export function toolIcons(target: Pick<IconTutorialTarget, "id" | "group">): LucideIcon[] {
  return TOOL_ICONS[target.id] ?? [target.group === "إمكانية الوصول" ? Accessibility : MousePointerClick];
}
