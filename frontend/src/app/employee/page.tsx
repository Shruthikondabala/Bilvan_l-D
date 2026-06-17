"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface Training {
  enrollment_id: string;
  course_id: string;
  course_title: string;
  technology: string;
  status: string;
  assigned_via: string;
}

const TABS = ["registered", "ongoing", "attended"] as const;
type Tab = (typeof TABS)[number];

export default function EmployeeDashboard() {
  const router = useRouter();
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("ongoing");

  useEffect(() => {
    api.get("/employee/trainings").then((r) => setTrainings(r.data)).catch(() => {});
  }, []);

  const mandatory = trainings.filter((t) => t.assigned_via === "mandatory");
  const filtered = trainings.filter((t) =>
    activeTab === "attended" ? t.status === "completed" :
    activeTab === "ongoing" ? t.status === "ongoing" :
    t.status === "registered"
  );

  return (
    <div>
      <h1 className="text-xl font-bold mb-4">My Trainings</h1>

      {/* Mandatory training banner */}
      {mandatory.length > 0 && (
        <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-4 py-2 text-sm text-red-700">
          {mandatory.map((t) => (
            <span key={t.enrollment_id}>
              Mandatory: <strong>{t.course_title}</strong>
            </span>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-4 border-b border-gray-200">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm font-medium capitalize ${
              activeTab === tab
                ? "border-b-2 border-blue-600 text-blue-600"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {tab === "attended" ? "Attended" : tab === "ongoing" ? "Ongoing" : "Registered"}
          </button>
        ))}
      </div>

      {/* Training cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((t) => (
          <div
            key={t.enrollment_id}
            onClick={() => router.push(`/employee/courses/${t.course_id}`)}
            className="border border-gray-200 rounded-xl p-4 hover:shadow-sm hover:border-blue-200 cursor-pointer transition"
          >
            <div className="font-medium text-gray-900 mb-1">{t.course_title}</div>
            <div className="text-xs text-gray-500 mb-3">{t.technology}</div>
            <div className="flex items-center justify-between">
              <span
                className={`text-xs px-2 py-0.5 rounded font-medium ${
                  t.status === "completed"
                    ? "bg-green-100 text-green-700"
                    : t.status === "ongoing"
                    ? "bg-blue-100 text-blue-700"
                    : "bg-gray-100 text-gray-600"
                }`}
              >
                {t.status}
              </span>
              <span className="text-xs text-blue-600 font-medium">
                {t.status === "registered" ? "View →" : t.status === "ongoing" ? "Continue →" : "Review →"}
              </span>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-gray-400 text-sm col-span-3">No {activeTab} trainings.</p>
        )}
      </div>
    </div>
  );
}
