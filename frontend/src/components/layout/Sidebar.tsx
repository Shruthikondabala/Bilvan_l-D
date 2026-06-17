"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";

interface NavItem {
  label: string;
  href: string;
}

interface SidebarProps {
  title: string;
  items: NavItem[];
}

// Portal root paths get exact match; all others use prefix match so nested
// routes (e.g. /admin/courses/123) still highlight the parent nav item.
const PORTAL_ROOTS = ["/admin", "/trainer", "/employee"];

export function Sidebar({ title, items }: SidebarProps) {
  const pathname = usePathname();

  function isActive(href: string) {
    if (PORTAL_ROOTS.includes(href)) return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  }

  return (
    <aside className="w-48 min-h-screen bg-gray-100 border-r border-gray-200 flex flex-col">
      <div className="px-4 py-3 border-b border-gray-200">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{title}</p>
      </div>
      <nav className="flex-1 py-2">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={clsx(
              "block mx-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
              isActive(item.href)
                ? "bg-blue-100 text-blue-800"
                : "text-gray-600 hover:bg-gray-200 hover:text-gray-900"
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
