import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";

const NAV = [
  { label: "Dashboard", href: "/admin" },
  { label: "Trainers", href: "/admin/trainers" },
  { label: "Courses - Review", href: "/admin/courses" },
  { label: "Groups", href: "/admin/groups" },
  { label: "Mandatory Trainings", href: "/admin/mandatory-trainings" },
  { label: "Attendance", href: "/admin/attendance" },
  { label: "Feedback", href: "/admin/feedback" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden flex-col">
      <TopBar role="Admin" />
      <div className="flex flex-1 min-h-0">
        <Sidebar title="Admin" items={NAV} />
        <main className="portal-main flex-1 min-h-0 overflow-y-auto p-5 md:p-8 lg:p-10 bg-[#f5f7fa]">{children}</main>
      </div>
    </div>
  );
}
