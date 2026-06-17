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
    <div className="flex flex-col min-h-screen">
      <TopBar role="Admin" />
      <div className="flex flex-1">
        <Sidebar title="Admin" items={NAV} />
        <main className="flex-1 p-6 bg-white">{children}</main>
      </div>
    </div>
  );
}
