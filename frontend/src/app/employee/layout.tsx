import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { EmployeeGuard } from "@/components/layout/EmployeeGuard";

const NAV = [
  { label: "Dashboard", href: "/employee" },
  { label: "Assessments", href: "/employee/assessments" },
  { label: "Attendance", href: "/employee/attendance" },
  { label: "Notes", href: "/employee/notes" },
  { label: "Feedback", href: "/employee/feedback" },
];

export default function EmployeeLayout({ children }: { children: React.ReactNode }) {
  return (
    <EmployeeGuard>
      <div className="flex h-screen overflow-hidden flex-col">
        <TopBar role="Employee" />
        <div className="flex flex-1 min-h-0">
          <Sidebar title="Employee" items={NAV} />
          <main className="portal-main flex-1 min-h-0 overflow-y-auto p-5 md:p-8 lg:p-10 bg-[#f5f7fa]">{children}</main>
        </div>
      </div>
    </EmployeeGuard>
  );
}
