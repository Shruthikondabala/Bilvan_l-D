"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface SessionRecord {
  id: string;
  title: string;
  order: number;
  module_title: string;
  status: "present" | "absent" | null;
}

interface CourseAttendance {
  course_id: string;
  course_title: string;
  technology: string | null;
  trainer_name: string;
  enrollment_status: string;
  sessions: SessionRecord[];
  present_count: number;
  absent_count: number;
  total_held: number;
}

// SVG Pie Chart (two-segment donut)
function PieChart({ present, absent }: { present: number; absent: number }) {
  const total = present + absent;
  const r = 44;
  const cx = 60;
  const cy = 60;
  const circumference = 2 * Math.PI * r;

  if (total === 0) {
    return (
      <div className="flex flex-col items-center gap-2">
        <svg width={120} height={120}>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f3f4f6" strokeWidth={16} />
          <text x={cx} y={cy + 5} textAnchor="middle" fontSize={11} fill="#9ca3af">No data</text>
        </svg>
      </div>
    );
  }

  const presentFrac = present / total;
  const absentFrac = absent / total;
  const presentArc = presentFrac * circumference;
  const absentArc = absentFrac * circumference;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative">
        <svg width={120} height={120} style={{ transform: "rotate(-90deg)" }}>
          {/* Absent — red */}
          <circle
            cx={cx} cy={cy} r={r}
            fill="none" stroke="#fca5a5" strokeWidth={16}
            strokeDasharray={`${absentArc} ${circumference - absentArc}`}
          />
          {/* Present — green, offset after absent arc */}
          <circle
            cx={cx} cy={cy} r={r}
            fill="none" stroke="#86efac" strokeWidth={16}
            strokeDasharray={`${presentArc} ${circumference - presentArc}`}
            strokeDashoffset={-absentArc}
          />
        </svg>
        {/* Centre label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-bold text-gray-800">
            {Math.round(presentFrac * 100)}%
          </span>
          <span className="text-[10px] text-gray-400 leading-none">present</span>
        </div>
      </div>

      {/* Legend */}
      <div className="flex gap-4 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-green-300 inline-block" />
          <span className="text-gray-600">Present {present}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-300 inline-block" />
          <span className="text-gray-600">Absent {absent}</span>
        </div>
      </div>
    </div>
  );
}

const ENROLLMENT_BADGE: Record<string, string> = {
  registered: "bg-gray-100 text-gray-600",
  ongoing: "bg-blue-100 text-blue-700",
  completed: "bg-green-100 text-green-700",
};

export default function EmployeeAttendancePage() {
  const [data, setData] = useState<CourseAttendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    api.get("/employee/attendance")
      .then((r) => {
        setData(r.data);
        // Auto-expand first course if only one
        if (r.data.length === 1) setExpanded(r.data[0].course_id);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const totalPresent = data.reduce((s, c) => s + c.present_count, 0);
  const totalAbsent = data.reduce((s, c) => s + c.absent_count, 0);
  const totalHeld = data.reduce((s, c) => s + c.total_held, 0);

  return (
    <div>
      <h1 className="text-xl font-bold mb-1">My Attendance</h1>
      <p className="text-xs text-gray-400 mb-5">Your session attendance across all enrolled courses.</p>

      {/* Overall summary chips */}
      {!loading && data.length > 0 && (
        <div className="flex gap-3 mb-6">
          <div className="border border-gray-200 bg-gray-50 rounded-xl px-5 py-3">
            <div className="text-2xl font-bold text-gray-700">{totalHeld}</div>
            <div className="text-xs text-gray-500 mt-0.5">Sessions held</div>
          </div>
          <div className="border border-green-200 bg-green-50 rounded-xl px-5 py-3">
            <div className="text-2xl font-bold text-green-700">{totalPresent}</div>
            <div className="text-xs text-green-600 mt-0.5">Present</div>
          </div>
          <div className="border border-red-200 bg-red-50 rounded-xl px-5 py-3">
            <div className="text-2xl font-bold text-red-600">{totalAbsent}</div>
            <div className="text-xs text-red-500 mt-0.5">Absent</div>
          </div>
          {totalHeld > 0 && (
            <div className="border border-blue-200 bg-blue-50 rounded-xl px-5 py-3">
              <div className="text-2xl font-bold text-blue-700">
                {Math.round((totalPresent / totalHeld) * 100)}%
              </div>
              <div className="text-xs text-blue-600 mt-0.5">Overall rate</div>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : data.length === 0 ? (
        <div className="border border-dashed border-gray-300 rounded-xl p-10 text-center">
          <p className="text-gray-400 text-sm">You are not enrolled in any courses yet.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {data.map((course) => {
            const isOpen = expanded === course.course_id;
            const noSessions = course.sessions.length === 0;
            const noHeld = course.total_held === 0;

            return (
              <div key={course.course_id} className="border border-gray-200 rounded-xl overflow-hidden">
                {/* Course header */}
                <button
                  onClick={() => setExpanded(isOpen ? null : course.course_id)}
                  className="w-full flex items-center justify-between px-5 py-4 bg-white hover:bg-gray-50 transition text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-base font-semibold text-gray-900 truncate">{course.course_title}</span>
                    {course.technology && (
                      <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full shrink-0">
                        {course.technology}
                      </span>
                    )}
                    <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full shrink-0 ${ENROLLMENT_BADGE[course.enrollment_status] ?? "bg-gray-100 text-gray-600"}`}>
                      {course.enrollment_status}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 ml-4">
                    <span className="text-xs text-gray-500">
                      Trainer: <span className="font-medium text-gray-700">{course.trainer_name}</span>
                    </span>
                    {course.total_held > 0 && (
                      <span className="text-xs font-semibold text-green-600">
                        {Math.round((course.present_count / course.total_held) * 100)}% present
                      </span>
                    )}
                    <span className="text-gray-400 text-sm">{isOpen ? "▲" : "▼"}</span>
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-gray-100 bg-gray-50 p-5">
                    {noSessions ? (
                      <p className="text-sm text-gray-400 text-center py-6">No sessions scheduled yet.</p>
                    ) : (
                      <div className="flex gap-6 items-start">
                        {/* Session list */}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Sessions</p>
                          <div className="flex flex-col gap-2">
                            {course.sessions.map((s, idx) => (
                              <div
                                key={s.id}
                                className="flex items-center gap-3 bg-white border border-gray-200 rounded-lg px-4 py-2.5"
                              >
                                <span className="text-xs text-gray-400 w-6 shrink-0 font-medium">{idx + 1}</span>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-gray-800 truncate">{s.title}</p>
                                  <p className="text-xs text-gray-400">{s.module_title}</p>
                                </div>
                                {s.status === "present" ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-green-100 text-green-700 text-xs font-semibold shrink-0">
                                    <span>✓</span> Present
                                  </span>
                                ) : s.status === "absent" ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-600 text-xs font-semibold shrink-0">
                                    <span>✗</span> Absent
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-gray-100 text-gray-400 text-xs shrink-0">
                                    Not held
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Pie chart */}
                        <div className="shrink-0 flex flex-col items-center">
                          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                            Attendance
                          </p>
                          {noHeld ? (
                            <div className="flex flex-col items-center justify-center h-28 text-gray-300 text-xs">
                              No sessions held yet
                            </div>
                          ) : (
                            <PieChart
                              present={course.present_count}
                              absent={course.absent_count}
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
