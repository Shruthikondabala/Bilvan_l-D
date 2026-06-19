"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface SessionInfo {
  id: string;
  title: string;
  order: number;
  module_title: string;
}

interface EmployeeRow {
  id: string;
  name: string;
  email: string;
  attendance: Record<string, "present" | "absent" | null>;
  present_count: number;
  absent_count: number;
}

interface CourseAttendance {
  course_id: string;
  course_title: string;
  course_status: string;
  course_technology: string | null;
  trainer_name: string;
  sessions: SessionInfo[];
  employees: EmployeeRow[];
  total_present: number;
  total_absent: number;
}

const STATUS_STYLES: Record<string, string> = {
  published: "bg-green-100 text-green-700",
  ongoing: "bg-green-100 text-green-700",
  completed: "bg-purple-100 text-purple-700",
  approved: "bg-blue-100 text-blue-700",
  in_review: "bg-yellow-100 text-yellow-700",
};

function DonutChart({ present, absent }: { present: number; absent: number }) {
  const total = present + absent;
  const r = 40;
  const cx = 56;
  const cy = 56;
  const circumference = 2 * Math.PI * r;

  if (total === 0) {
    return (
      <div className="flex flex-col items-center gap-2">
        <svg width={112} height={112}>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e5e7eb" strokeWidth={14} />
        </svg>
        <p className="text-xs text-gray-400">No sessions held</p>
      </div>
    );
  }

  const presentPct = present / total;
  const absentPct = absent / total;
  const presentArc = presentPct * circumference;
  const absentArc = absentPct * circumference;

  return (
    <div className="flex flex-col items-center gap-3">
      <svg width={112} height={112} style={{ transform: "rotate(-90deg)" }}>
        {/* absent (red) — full circle underneath */}
        <circle
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke="#fca5a5"
          strokeWidth={14}
          strokeDasharray={`${absentArc} ${circumference - absentArc}`}
          strokeDashoffset={0}
        />
        {/* present (green) — on top, offset by absent arc */}
        <circle
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke="#86efac"
          strokeWidth={14}
          strokeDasharray={`${presentArc} ${circumference - presentArc}`}
          strokeDashoffset={-absentArc}
        />
      </svg>
      {/* Legend */}
      <div className="flex gap-4 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-green-300 inline-block" />
          <span className="text-gray-600">Present {Math.round(presentPct * 100)}%</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-300 inline-block" />
          <span className="text-gray-600">Absent {Math.round(absentPct * 100)}%</span>
        </div>
      </div>
    </div>
  );
}

function CourseCard({ course }: { course: CourseAttendance }) {
  const [open, setOpen] = useState(false);

  const totalSlots = course.total_present + course.total_absent;

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      {/* Course header — click to expand */}
      <button
        className="w-full flex items-center justify-between px-5 py-4 bg-white hover:bg-gray-50 transition text-left"
        onClick={() => setOpen((o) => !o)}
      >
        <div className="flex items-center gap-3">
          <span className="text-base font-semibold text-gray-900">{course.course_title}</span>
          {course.course_technology && (
            <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
              {course.course_technology}
            </span>
          )}
          <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${STATUS_STYLES[course.course_status] || "bg-gray-100 text-gray-600"}`}>
            {course.course_status.replace("_", " ")}
          </span>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <span className="text-xs text-gray-500">
            Trainer: <span className="font-medium text-gray-700">{course.trainer_name}</span>
          </span>
          <span className="text-xs text-gray-400">
            {course.employees.length} employee{course.employees.length !== 1 ? "s" : ""}
          </span>
          <span className="text-gray-400 text-sm">{open ? "▲" : "▼"}</span>
        </div>
      </button>

      {open && (
        <div className="border-t border-gray-100 bg-gray-50 p-5">
          {course.sessions.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">No sessions scheduled yet.</p>
          ) : course.employees.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">No employees enrolled.</p>
          ) : (
            <div className="flex gap-6 items-start">
              {/* Attendance table */}
              <div className="flex-1 min-w-0 overflow-x-auto">
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead>
                    <tr>
                      <th className="text-left px-3 py-2 bg-white border border-gray-200 rounded-tl-lg text-xs font-semibold text-gray-500 uppercase tracking-wide sticky left-0 z-10 min-w-[160px]">
                        Employee
                      </th>
                      {course.sessions.map((s, idx) => (
                        <th
                          key={s.id}
                          className="px-3 py-2 bg-white border-t border-b border-r border-gray-200 text-xs font-medium text-gray-500 text-center min-w-[90px]"
                          title={`${s.module_title} — ${s.title}`}
                        >
                          <span className="block text-gray-400 text-[10px]">{s.module_title}</span>
                          Session {idx + 1}
                        </th>
                      ))}
                      <th className="px-3 py-2 bg-white border-t border-b border-r border-gray-200 rounded-tr-lg text-xs font-semibold text-gray-500 text-center min-w-[80px]">
                        Summary
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {course.employees.map((emp, rowIdx) => {
                      const isLast = rowIdx === course.employees.length - 1;
                      return (
                        <tr key={emp.id}>
                          <td className={`px-3 py-2.5 bg-white border-l border-b border-r border-gray-200 ${isLast ? "rounded-bl-lg" : ""} sticky left-0 z-10 font-medium text-gray-800 text-xs`}>
                            <div>{emp.name}</div>
                            <div className="text-gray-400 font-normal">{emp.email}</div>
                          </td>
                          {course.sessions.map((s) => {
                            const status = emp.attendance[s.id];
                            return (
                              <td key={s.id} className="px-3 py-2.5 bg-white border-b border-r border-gray-200 text-center">
                                {status === "present" ? (
                                  <span className="inline-block px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-semibold">P</span>
                                ) : status === "absent" ? (
                                  <span className="inline-block px-2 py-0.5 rounded-full bg-red-100 text-red-600 text-xs font-semibold">A</span>
                                ) : (
                                  <span className="text-gray-300 text-xs">—</span>
                                )}
                              </td>
                            );
                          })}
                          <td className={`px-3 py-2.5 bg-white border-b border-r border-gray-200 ${isLast ? "rounded-br-lg" : ""} text-center`}>
                            <span className="text-green-600 text-xs font-semibold">{emp.present_count}P</span>
                            <span className="text-gray-300 text-xs mx-1">/</span>
                            <span className="text-red-500 text-xs font-semibold">{emp.absent_count}A</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Totals bar */}
                <div className="mt-3 flex gap-4 text-xs text-gray-500">
                  <span>Total present slots: <span className="font-semibold text-green-600">{course.total_present}</span></span>
                  <span>Total absent slots: <span className="font-semibold text-red-500">{course.total_absent}</span></span>
                  <span>Total recorded: <span className="font-semibold text-gray-700">{totalSlots}</span></span>
                </div>
              </div>

              {/* Donut chart */}
              <div className="shrink-0 flex flex-col items-center">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Attendance</p>
                <DonutChart present={course.total_present} absent={course.total_absent} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminAttendancePage() {
  const [data, setData] = useState<CourseAttendance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/admin/attendance")
      .then((r) => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const totalCourses = data.length;
  const totalPresent = data.reduce((s, c) => s + c.total_present, 0);
  const totalAbsent = data.reduce((s, c) => s + c.total_absent, 0);

  return (
    <div>
      <h1 className="text-xl font-bold mb-5">Attendance</h1>

      {/* Summary chips */}
      <div className="flex gap-3 mb-6">
        <div className="border border-gray-200 bg-gray-50 rounded-xl px-5 py-3">
          <div className="text-2xl font-bold text-gray-700">{totalCourses}</div>
          <div className="text-xs text-gray-500 mt-0.5">Courses</div>
        </div>
        <div className="border border-green-200 bg-green-50 rounded-xl px-5 py-3">
          <div className="text-2xl font-bold text-green-700">{totalPresent}</div>
          <div className="text-xs text-green-600 mt-0.5">Present slots</div>
        </div>
        <div className="border border-red-200 bg-red-50 rounded-xl px-5 py-3">
          <div className="text-2xl font-bold text-red-600">{totalAbsent}</div>
          <div className="text-xs text-red-500 mt-0.5">Absent slots</div>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : data.length === 0 ? (
        <div className="border border-dashed border-gray-300 rounded-xl p-10 text-center">
          <p className="text-gray-400 text-sm">No courses with attendance data yet.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {data.map((course) => (
            <CourseCard key={course.course_id} course={course} />
          ))}
        </div>
      )}
    </div>
  );
}
