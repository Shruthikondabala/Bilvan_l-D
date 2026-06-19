"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";
import { AlertCircle, BookOpen, CheckCircle2, Clock, ArrowRight } from "lucide-react";

interface Training {
  enrollment_id: string;
  course_id: string;
  course_title: string;
  technology: string;
  status: string;
  assigned_via: string;
}

const TABS = ["ongoing", "registered", "attended"] as const;
type Tab = (typeof TABS)[number];

const TAB_LABELS: Record<Tab, string> = {
  ongoing: "Ongoing",
  registered: "Registered",
  attended: "Attended",
};

export default function EmployeeDashboard() {
  const router = useRouter();
  const user = getStoredUser();
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("ongoing");

  useEffect(() => {
    api.get("/employee/trainings").then((r) => setTrainings(r.data)).catch(() => {});
  }, []);

  const mandatory = trainings.filter((t) => t.assigned_via === "mandatory" && t.status !== "completed");
  const counts: Record<Tab, number> = {
    ongoing: trainings.filter((t) => t.status === "ongoing").length,
    registered: trainings.filter((t) => t.status === "registered").length,
    attended: trainings.filter((t) => t.status === "completed").length,
  };

  const filtered = trainings.filter((t) =>
    activeTab === "attended" ? t.status === "completed" :
    activeTab === "ongoing" ? t.status === "ongoing" :
    t.status === "registered"
  );

  return (
    <div className="employee-dashboard max-w-[1500px] mx-auto">
      <section className="dashboard-welcome">
        <div>
          <p>Good to see you 👋</p>
          <h1>Welcome back, {user?.name?.split(" ")[0] || "Learner"}!</h1>
          <span>Here&apos;s an overview of your training progress.</span>
        </div>
        <time>{new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(new Date())}</time>
      </section>
      {/* Header */}
      <div className="dashboard-section-title mb-6">
        <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">My Trainings</h1>
        <p className="text-sm text-gray-500 mt-1">Track your learning journey and stay up to date.</p>
      </div>

      {/* Mandatory training banner */}
      {mandatory.length > 0 && (
        <div className="mb-6 flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-5 py-4">
          <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-red-700 mb-1">Mandatory Training{mandatory.length > 1 ? "s" : ""} Required</p>
            <div className="flex flex-wrap gap-2">
              {mandatory.map((t) => (
                <button
                  key={t.enrollment_id}
                  onClick={() => router.push(`/employee/courses/${t.course_id}`)}
                  className="text-xs bg-red-100 text-red-700 font-semibold px-3 py-1 rounded-full hover:bg-red-200 transition"
                >
                  {t.course_title} →
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Summary strip / Tab selector */}
      <div className="flex gap-3 mb-6">
        {TABS.map((tab) => {
          const isActive = activeTab === tab;
          const icons = { ongoing: Clock, registered: BookOpen, attended: CheckCircle2 };
          const Icon = icons[tab];
          const activeColors: Record<Tab, string> = {
            ongoing: "bg-blue-600 text-white shadow-md",
            registered: "bg-violet-600 text-white shadow-md",
            attended: "bg-emerald-600 text-white shadow-md",
          };
          const inactiveColors: Record<Tab, string> = {
            ongoing: "bg-white text-blue-600 border border-blue-200 hover:bg-blue-50",
            registered: "bg-white text-violet-600 border border-violet-200 hover:bg-violet-50",
            attended: "bg-white text-emerald-600 border border-emerald-200 hover:bg-emerald-50",
          };
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all ${
                isActive ? activeColors[tab] : inactiveColors[tab]
              }`}
            >
              <Icon size={15} />
              {TAB_LABELS[tab]}
              <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${
                isActive ? "bg-white/25 text-white" : "bg-gray-100 text-gray-500"
              }`}>{counts[tab]}</span>
            </button>
          );
        })}
      </div>

      {/* Training cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((t) => (
          <div
            key={t.enrollment_id}
            onClick={() => router.push(`/employee/courses/${t.course_id}`)}
            className="group bg-white border border-gray-200 rounded-2xl p-5 hover:shadow-md hover:border-emerald-200 cursor-pointer transition-all"
          >
            <div className="flex items-start justify-between mb-3">
              <div className="w-9 h-9 bg-emerald-50 rounded-xl flex items-center justify-center shrink-0">
                <BookOpen size={16} className="text-emerald-600" />
              </div>
              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                t.status === "completed" ? "bg-emerald-100 text-emerald-700" :
                t.status === "ongoing" ? "bg-blue-100 text-blue-700" :
                "bg-gray-100 text-gray-600"
              }`}>
                {t.status === "completed" ? "Attended" : t.status === "ongoing" ? "Ongoing" : "Registered"}
              </span>
            </div>
            <div className="font-bold text-gray-900 text-sm leading-snug mb-1 group-hover:text-emerald-700 transition">{t.course_title}</div>
            <div className="text-xs text-gray-400 mb-4">{t.technology}</div>
            <div className="flex items-center justify-between">
              {t.assigned_via === "mandatory" && (
                <span className="text-xs bg-red-50 text-red-600 font-semibold px-2 py-0.5 rounded-full">Mandatory</span>
              )}
              <span className="text-xs text-emerald-600 font-bold ml-auto flex items-center gap-1 group-hover:gap-2 transition-all">
                {t.status === "registered" ? "View" : t.status === "ongoing" ? "Continue" : "Review"}
                <ArrowRight size={12} />
              </span>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="col-span-3 text-center py-12">
            <BookOpen size={32} className="text-gray-200 mx-auto mb-3" />
            <p className="text-gray-400 text-sm font-medium">No {TAB_LABELS[activeTab].toLowerCase()} trainings yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
