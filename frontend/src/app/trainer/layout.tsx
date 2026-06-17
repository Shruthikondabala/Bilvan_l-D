import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";

const NAV = [
  { label: "Dashboard", href: "/trainer" },
  { label: "My Courses", href: "/trainer/courses" },
  { label: "Create Course", href: "/trainer/courses/new" },
  { label: "Assessments", href: "/trainer/assessments" },
  { label: "Feedback", href: "/trainer/feedback" },
];

export default function TrainerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen">
      <TopBar role="Trainer" />
      <div className="flex flex-1">
        <Sidebar title="Trainer" items={NAV} />
        <main className="flex-1 p-6 bg-white">{children}</main>
      </div>
    </div>
  );
}
