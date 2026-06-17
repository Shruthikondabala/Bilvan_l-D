"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface Course {
  id: string;
  title: string;
  technology: string;
  status: string;
  trainer_name: string;
}

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  in_review: "bg-yellow-100 text-yellow-700",
  approved: "bg-blue-100 text-blue-700",
  published: "bg-green-100 text-green-700",
  ongoing: "bg-green-100 text-green-700",
  completed: "bg-purple-100 text-purple-700",
};

export default function AdminCoursesPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);

  useEffect(() => {
    api.get("/admin/courses").then((r) => setCourses(r.data)).catch(() => {});
  }, []);

  const pending = courses.filter((c) => c.status === "in_review").length;
  const total = courses.length;

  return (
    <div>
      <h1 className="text-xl font-bold mb-5">Course Review Queue</h1>

      {/* Stat chips */}
      <div className="flex gap-3 mb-6">
        <div className="border border-yellow-300 bg-yellow-50 rounded-xl px-5 py-3">
          <div className="text-2xl font-bold text-yellow-700">{pending}</div>
          <div className="text-xs text-yellow-600 mt-0.5">Pending review</div>
        </div>
        <div className="border border-gray-200 bg-gray-50 rounded-xl px-5 py-3">
          <div className="text-2xl font-bold text-gray-700">{total}</div>
          <div className="text-xs text-gray-500 mt-0.5">Total courses</div>
        </div>
      </div>

      {/* Table */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 text-xs uppercase tracking-wide">
              <th className="text-left px-4 py-3">Course</th>
              <th className="text-left px-4 py-3">Technology</th>
              <th className="text-left px-4 py-3">Trainer</th>
              <th className="text-left px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {courses.map((c) => (
              <tr
                key={c.id}
                className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer transition"
                onClick={() => router.push(`/admin/courses/${c.id}`)}
              >
                <td className="px-4 py-3 font-medium text-gray-900">{c.title}</td>
                <td className="px-4 py-3 text-gray-500">{c.technology || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{c.trainer_name}</td>
                <td className="px-4 py-3">
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[c.status] || "bg-gray-100 text-gray-600"}`}>
                    {c.status.replace("_", " ")}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {c.status === "in_review" && (
                    <span className="text-blue-600 text-xs font-medium">Review →</span>
                  )}
                  {c.status === "approved" && (
                    <span className="text-green-600 text-xs font-medium">Assign group →</span>
                  )}
                </td>
              </tr>
            ))}
            {courses.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-gray-400 text-sm">
                  No courses yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
