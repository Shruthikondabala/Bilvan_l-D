"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import {
  Home,
  Users,
  BookOpen,
  PlusCircle,
  ClipboardList,
  MessageSquare,
  CheckSquare,
  FileText,
  BookMarked,
  Search,
  Star,
  StickyNote,
  type LucideIcon,
} from "lucide-react";

interface NavItem {
  label: string;
  href: string;
}

interface SidebarProps {
  title: string;
  items: NavItem[];
}

const ICON_MAP: Record<string, LucideIcon> = {
  "/admin": Home,
  "/admin/trainers": Users,
  "/admin/courses": Search,
  "/admin/groups": Users,
  "/admin/mandatory-trainings": BookMarked,
  "/admin/attendance": CheckSquare,
  "/admin/feedback": Star,
  "/trainer": Home,
  "/trainer/courses": BookOpen,
  "/trainer/courses/new": PlusCircle,
  "/trainer/assessments": ClipboardList,
  "/trainer/feedback": Star,
  "/trainer/attendance": CheckSquare,
  "/employee": Home,
  "/employee/assessments": ClipboardList,
  "/employee/attendance": CheckSquare,
  "/employee/notes": StickyNote,
  "/employee/feedback": MessageSquare,
};

const ROLE_THEME: Record<string, { active: string; accent: string }> = {
  Admin:    { active: "sidebar-active sidebar-active-admin", accent: "bg-[#a974b1]" },
  Trainer:  { active: "sidebar-active sidebar-active-trainer", accent: "bg-[#43a596]" },
  Employee: { active: "sidebar-active sidebar-active-employee", accent: "bg-[#e3a82f]" },
};

const PORTAL_ROOTS = ["/admin", "/trainer", "/employee"];

export function Sidebar({ title, items }: SidebarProps) {
  const pathname = usePathname();
  const theme = ROLE_THEME[title] ?? ROLE_THEME.Admin;

  function isActive(href: string) {
    if (PORTAL_ROOTS.includes(href)) return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  }

  return (
    <aside className="portal-sidebar w-56 h-full shrink-0 overflow-y-auto border-r flex flex-col">
      {/* Role badge */}
      <div className="px-5 py-4 border-b border-[#edf0f3]">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${theme.accent}`} />
          <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">{title}</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 px-3 space-y-1">
        {items.map((item) => {
          const Icon = ICON_MAP[item.href] ?? FileText;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={clsx(
                "flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-[13px] font-semibold transition-all duration-200",
                active
                  ? theme.active
                  : "text-[#687787] hover:bg-[#f0f3f5] hover:text-[#263b50] hover:translate-x-0.5"
              )}
            >
              <Icon size={15} className={active ? "opacity-90" : "opacity-50"} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
