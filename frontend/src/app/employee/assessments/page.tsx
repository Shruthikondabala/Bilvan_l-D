"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface Assessment {
  assessment_id: string;
  title: string;
  time_limit_min: number | null;
  due_date: string | null;
  submission_status: string;
  score: number | null;
}

export default function EmployeeAssessmentsPage() {
  const router = useRouter();
  const [assessments, setAssessments] = useState<Assessment[]>([]);

  useEffect(() => {
    api.get("/employee/assessments").then((r) => setAssessments(r.data)).catch(() => {});
  }, []);

  const pending = assessments.filter((a) => a.submission_status === "pending");
  const submitted = assessments.filter((a) => a.submission_status === "submitted");

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl font-bold mb-6">Assessments</h1>

      {pending.length > 0 && (
        <section className="mb-8">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Pending</h2>
          <div className="flex flex-col gap-3">
            {pending.map((a) => (
              <div
                key={a.assessment_id}
                className="border border-blue-200 bg-blue-50 rounded-xl p-4 flex items-center justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-gray-800">{a.title}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {a.time_limit_min ? `${a.time_limit_min} min` : "No time limit"}
                    {a.due_date && ` · Due ${new Date(a.due_date).toLocaleDateString()}`}
                  </p>
                </div>
                <button
                  onClick={() => router.push(`/employee/assessments/${a.assessment_id}`)}
                  className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700"
                >
                  Start
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {submitted.length > 0 && (
        <section>
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Completed</h2>
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 text-xs uppercase tracking-wide">
                  <th className="text-left px-4 py-3">Title</th>
                  <th className="text-left px-4 py-3">Score</th>
                  <th className="text-left px-4 py-3">Result</th>
                </tr>
              </thead>
              <tbody>
                {submitted.map((a) => (
                  <tr key={a.assessment_id} className="border-t border-gray-100">
                    <td className="px-4 py-3 text-gray-800">{a.title}</td>
                    <td className="px-4 py-3 font-semibold text-gray-800">{a.score ?? "—"}%</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        (a.score ?? 0) >= 70 ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                      }`}>
                        {(a.score ?? 0) >= 70 ? "Passed" : "Failed"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {assessments.length === 0 && (
        <p className="text-gray-400 text-sm">No assessments available yet.</p>
      )}
    </div>
  );
}
