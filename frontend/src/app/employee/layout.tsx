import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { EmployeeGuard } from "@/components/layout/EmployeeGuard";

const NAV = [
  { label: "Dashboard", href: "/employee" },
  { label: "Assessments", href: "/employee/assessments" },
  { label: "Notes", href: "/employee/notes" },
  { label: "Feedback", href: "/employee/feedback" },
];

export default function EmployeeLayout({ children }: { children: React.ReactNode }) {
  return (
    <EmployeeGuard>
      <div className="flex flex-col min-h-screen">
        <TopBar role="Employee" />
        <div className="flex flex-1">
          <Sidebar title="Employee" items={NAV} />
          <main className="flex-1 p-6 bg-white">{children}</main>
        </div>
      </div>
    </EmployeeGuard>
  );
}
