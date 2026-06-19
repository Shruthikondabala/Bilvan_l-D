"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface Assessment {
  assessment_id: string;
  title: string;
  time_limit_min: number | null;
  due_date: string | null;
  available_until: string | null;
  submission_status: string;
  score: number | null;
}

function formatDeadline(dt: string | null): string | null {
  if (!dt) return null;
  try {
    return new Date(dt).toLocaleString(undefined, {
      month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    });
  } catch { return null; }
}

function timeRemaining(dt: string | null): string | null {
  if (!dt) return null;
  try {
    const diff = new Date(dt).getTime() - Date.now();
    if (diff <= 0) return "Expired";
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    if (h > 0) return `${h}h ${m}m left`;
    return `${m}m left`;
  } catch { return null; }
}

export default function EmployeeAssessmentsPage() {
  const router = useRouter();
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/employee/assessments")
      .then((r) => setAssessments(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const pending = assessments.filter((a) => a.submission_status === "pending");
  const completed = assessments.filter((a) => a.submission_status !== "pending");

  if (loading) {
    return <div className="text-gray-400 text-sm p-6">Loading assessments…</div>;
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl font-bold mb-6">Assessments</h1>

      {/* Pending */}
      {pending.length > 0 && (
        <section className="mb-8">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Pending</h2>
          <div className="flex flex-col gap-3">
            {pending.map((a) => {
              const remaining = timeRemaining(a.available_until);
              const deadline = formatDeadline(a.available_until ?? a.due_date);
              const isUrgent = remaining && remaining !== "Expired" && !remaining.startsWith("Expired") &&
                parseInt(remaining) <= 2 && remaining.includes("h") === false;

              return (
                <div
                  key={a.assessment_id}
                  className="border border-blue-200 bg-blue-50 rounded-xl p-4 flex items-start justify-between gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-800">{a.title}</p>
                    <div className="flex items-center gap-2 flex-wrap mt-1">
                      {a.time_limit_min && (
                        <span className="text-xs text-gray-500">{a.time_limit_min} min</span>
                      )}
                      {deadline && (
                        <span className={`text-xs ${isUrgent ? "text-red-600 font-semibold" : "text-gray-500"}`}>
                          · Deadline: {deadline}
                        </span>
                      )}
                      {remaining && remaining !== "Expired" && (
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          isUrgent ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700"
                        }`}>
                          {remaining}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => router.push(`/employee/assessments/${a.assessment_id}`)}
                    className="shrink-0 bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700"
                  >
                    Start
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Completed */}
      {completed.length > 0 && (
        <section>
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Completed</h2>
          <div className="flex flex-col gap-3">
            {completed.map((a) => {
              const passed = (a.score ?? 0) >= 70;
              return (
                <div
                  key={a.assessment_id}
                  className="border border-gray-200 bg-white rounded-xl p-4 flex items-center justify-between gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-800">{a.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-lg font-bold ${passed ? "text-green-600" : "text-red-500"}`}>
                        {a.score ?? "—"}%
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        passed ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                      }`}>
                        {passed ? "Passed" : "Failed"}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => router.push(`/employee/assessments/${a.assessment_id}`)}
                    className="shrink-0 border border-gray-300 text-gray-600 text-sm px-4 py-2 rounded-lg hover:bg-gray-50"
                  >
                    Review
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {assessments.length === 0 && (
        <p className="text-gray-400 text-sm">No assessments available yet.</p>
      )}
    </div>
  );
}
