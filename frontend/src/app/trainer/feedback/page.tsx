"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Course {
  id: string;
  title: string;
  technology: string;
  status: string;
}

interface FeedbackSummary {
  sentiment: string | null;
  themes: { themes: string[]; quotes: string[] } | null;
  strengths: string | null;
  improvements: string | null;
  generated_at: string;
}

interface AssessmentMeta {
  id: string;
  title: string;
}

interface EmployeeMark {
  id: string;
  name: string;
  email: string;
  scores: Record<string, number | null>;
  average: number | null;
  submitted_count: number;
}

interface MarksData {
  course: { id: string; title: string; technology: string };
  assessments: AssessmentMeta[];
  employees: EmployeeMark[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_COLORS: Record<string, string> = {
  ongoing: "bg-green-100 text-green-700",
  published: "bg-blue-100 text-blue-700",
  completed: "bg-gray-100 text-gray-600",
  draft: "bg-yellow-100 text-yellow-700",
  in_review: "bg-orange-100 text-orange-700",
  approved: "bg-teal-100 text-teal-700",
};

function scoreColor(score: number | null): string {
  if (score === null) return "text-gray-300";
  if (score >= 80) return "text-green-700 font-semibold";
  if (score >= 60) return "text-yellow-700 font-semibold";
  return "text-red-600 font-semibold";
}

function averageBadge(avg: number | null): string {
  if (avg === null) return "bg-gray-100 text-gray-400";
  if (avg >= 80) return "bg-green-100 text-green-800";
  if (avg >= 60) return "bg-yellow-100 text-yellow-800";
  return "bg-red-100 text-red-700";
}

function truncate(s: string, n = 28): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}

// ── Feedback tab ──────────────────────────────────────────────────────────────

function FeedbackTab() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [summaries, setSummaries] = useState<Record<string, FeedbackSummary | null | "loading">>({});

  useEffect(() => {
    api.get("/trainer/courses").then((r) => {
      const eligible: Course[] = r.data.filter((c: Course) =>
        ["published", "ongoing", "completed"].includes(c.status)
      );
      setCourses(eligible);
      eligible.forEach((c) => {
        setSummaries((prev) => ({ ...prev, [c.id]: "loading" }));
        api.get(`/trainer/courses/${c.id}/feedback-summary`)
          .then((res) => setSummaries((prev) => ({ ...prev, [c.id]: res.data })))
          .catch(() => setSummaries((prev) => ({ ...prev, [c.id]: null })));
      });
    }).catch(() => {});
  }, []);

  if (courses.length === 0) {
    return (
      <p className="text-sm text-gray-400 py-8">
        No published courses yet. Feedback summaries appear once employees complete and rate courses.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-400">
        Feedback is anonymised — individual responses are never shown. The AI summarises all responses for each course.
      </p>
      {courses.map((c) => {
        const s = summaries[c.id];
        return (
          <div key={c.id} className="border border-gray-200 rounded-xl p-5">
            <div className="flex items-center gap-3 mb-3 flex-wrap">
              <span className="font-semibold text-gray-900">{c.title}</span>
              {c.technology && (
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                  {c.technology}
                </span>
              )}
              <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[c.status] ?? "bg-gray-100 text-gray-600"}`}>
                {c.status}
              </span>
            </div>

            {s === "loading" ? (
              <p className="text-xs text-gray-400 animate-pulse">Loading feedback…</p>
            ) : !s ? (
              <p className="text-xs text-gray-400 italic">No feedback submitted yet.</p>
            ) : (
              <div className="space-y-3 text-sm">
                {s.sentiment && (
                  <div className="bg-blue-50 rounded-lg px-4 py-2.5">
                    <span className="text-xs font-bold text-blue-600 uppercase tracking-wide">Overall Sentiment  </span>
                    <span className="text-blue-900">{s.sentiment}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {s.strengths && (
                    <div className="bg-green-50 rounded-lg px-4 py-3">
                      <p className="text-xs font-bold text-green-700 uppercase tracking-wide mb-1">Strengths</p>
                      <p className="text-xs text-green-900 leading-relaxed">{s.strengths}</p>
                    </div>
                  )}
                  {s.improvements && (
                    <div className="bg-orange-50 rounded-lg px-4 py-3">
                      <p className="text-xs font-bold text-orange-600 uppercase tracking-wide mb-1">Areas to Improve</p>
                      <p className="text-xs text-orange-900 leading-relaxed">{s.improvements}</p>
                    </div>
                  )}
                </div>
                {(s.themes?.themes ?? []).length > 0 && (
                  <div>
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1.5">Common Themes</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(s.themes?.themes ?? []).map((t, i) => (
                        <span key={i} className="text-xs bg-gray-100 text-gray-700 px-2.5 py-1 rounded-full">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <p className="text-xs text-gray-300 text-right">
                  Summarised {new Date(s.generated_at).toLocaleDateString()}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Marks tab ─────────────────────────────────────────────────────────────────

function MarksTab() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [marksData, setMarksData] = useState<Record<string, MarksData | null | "loading">>({});

  useEffect(() => {
    api.get("/trainer/courses")
      .then((r) => setCourses(r.data))
      .catch(() => {});
  }, []);

  const toggle = async (courseId: string) => {
    if (expanded === courseId) { setExpanded(null); return; }
    setExpanded(courseId);
    if (marksData[courseId] !== undefined) return;
    setMarksData((prev) => ({ ...prev, [courseId]: "loading" }));
    try {
      const res = await api.get(`/trainer/courses/${courseId}/marks`);
      setMarksData((prev) => ({ ...prev, [courseId]: res.data }));
    } catch {
      setMarksData((prev) => ({ ...prev, [courseId]: null }));
    }
  };

  if (courses.length === 0) {
    return <p className="text-sm text-gray-400 py-8">No courses found.</p>;
  }

  return (
    <div className="space-y-3">
      {courses.map((c) => {
        const isOpen = expanded === c.id;
        const data = marksData[c.id];

        return (
          <div key={c.id} className="border border-gray-200 rounded-xl overflow-hidden shadow-sm">
            <button
              className="w-full flex items-center justify-between px-5 py-4 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
              onClick={() => toggle(c.id)}
            >
              <div className="flex items-center gap-3 flex-wrap">
                <span className="font-semibold text-gray-900">{c.title}</span>
                {c.technology && (
                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                    {c.technology}
                  </span>
                )}
                <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[c.status] ?? "bg-gray-100 text-gray-600"}`}>
                  {c.status}
                </span>
              </div>
              <span className="text-gray-400 text-sm ml-4">{isOpen ? "▲" : "▼"}</span>
            </button>

            {isOpen && (
              <div className="bg-white px-5 py-4">
                {data === "loading" ? (
                  <p className="text-sm text-gray-400 animate-pulse py-4">Loading marks…</p>
                ) : !data ? (
                  <p className="text-sm text-gray-400 py-4">Could not load marks.</p>
                ) : data.employees.length === 0 ? (
                  <p className="text-sm text-gray-400 py-4">No employees enrolled yet.</p>
                ) : data.assessments.length === 0 ? (
                  <p className="text-sm text-gray-400 py-4">No assessments created yet for this course.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-gray-100">
                          <th className="text-left py-2 pr-4 text-xs font-semibold text-gray-500 uppercase tracking-wide min-w-[160px]">
                            Employee
                          </th>
                          {data.assessments.map((a) => (
                            <th
                              key={a.id}
                              title={a.title}
                              className="text-center py-2 px-3 text-xs font-semibold text-gray-500 uppercase tracking-wide min-w-[90px]"
                            >
                              {truncate(a.title.replace(/^Assessment:\s*/i, ""), 22)}
                            </th>
                          ))}
                          <th className="text-center py-2 pl-4 text-xs font-semibold text-gray-700 uppercase tracking-wide min-w-[90px]">
                            Average
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.employees.map((emp, idx) => (
                          <tr
                            key={emp.id}
                            className={`border-b border-gray-50 ${idx % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}
                          >
                            <td className="py-2.5 pr-4">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center shrink-0">
                                  {emp.name.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-gray-900 truncate">{emp.name}</p>
                                  <p className="text-xs text-gray-400 truncate">{emp.email}</p>
                                </div>
                              </div>
                            </td>
                            {data.assessments.map((a) => {
                              const sc = emp.scores[a.id];
                              return (
                                <td key={a.id} className="text-center py-2.5 px-3">
                                  {sc !== null && sc !== undefined ? (
                                    <span className={`text-sm ${scoreColor(sc)}`}>{sc}%</span>
                                  ) : (
                                    <span className="text-gray-300 text-sm">—</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="text-center py-2.5 pl-4">
                              {emp.average !== null ? (
                                <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${averageBadge(emp.average)}`}>
                                  {emp.average}%
                                </span>
                              ) : (
                                <span className="text-gray-300 text-xs">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="text-xs text-gray-400 mt-3">
                      {data.employees.length} employee{data.employees.length !== 1 ? "s" : ""} enrolled ·{" "}
                      {data.assessments.length} assessment{data.assessments.length !== 1 ? "s" : ""} · sorted by average
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function TrainerFeedbackPage() {
  const [tab, setTab] = useState<"feedback" | "marks">("feedback");

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Feedback & Marks</h1>

      {/* Tabs */}
      <div className="flex gap-1 mt-4 mb-6 border-b border-gray-200">
        {(["feedback", "marks"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-5 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
              tab === t
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {t === "feedback" ? "Employee Feedback" : "Assessment Marks"}
          </button>
        ))}
      </div>

      {tab === "feedback" ? <FeedbackTab /> : <MarksTab />}
    </div>
  );
}
