import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";

const NAV = [
  { label: "Dashboard", href: "/trainer" },
  { label: "My Courses", href: "/trainer/courses" },
  { label: "Create Course", href: "/trainer/courses/new" },
  { label: "Assessments", href: "/trainer/assessments" },
  { label: "Feedback", href: "/trainer/feedback" },
  { label: "Attendance", href: "/trainer/attendance" },
];

export default function TrainerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden flex-col">
      <TopBar role="Trainer" />
      <div className="flex flex-1 min-h-0">
        <Sidebar title="Trainer" items={NAV} />
        <main className="portal-main flex-1 min-h-0 overflow-y-auto p-5 md:p-8 lg:p-10 bg-[#f5f7fa]">{children}</main>
      </div>
    </div>
  );
}
