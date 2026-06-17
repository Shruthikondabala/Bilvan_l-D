"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface Course {
  id: string;
  title: string;
  technology: string;
  status: string;
}

interface Assessment {
  id: string;
  title: string;
  time_limit_min: number | null;
  question_count: number;
  status: string;
}

export default function TrainerAssessmentsPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [assessments, setAssessments] = useState<Record<string, Assessment[]>>({});
  const [generating, setGenerating] = useState<string | null>(null);
  const [error, setError] = useState("");

  const eligibleStatuses = ["in_review", "approved", "published", "ongoing", "completed"];

  useEffect(() => {
    api.get("/trainer/courses").then((r) => {
      const eligible = r.data.filter((c: Course) => eligibleStatuses.includes(c.status));
      setCourses(eligible);
      eligible.forEach((c: Course) => {
        api.get(`/trainer/courses/${c.id}/assessments`)
          .then((res) => setAssessments((prev) => ({ ...prev, [c.id]: res.data })))
          .catch(() => {});
      });
    }).catch(() => {});
  }, []);

  async function handleGenerate(course: Course) {
    setError("");
    setGenerating(course.id);
    try {
      // Generate questions
      const genRes = await api.post(`/trainer/courses/${course.id}/assessments/generate`, { num_questions: 10 });
      const questions = genRes.data.questions;
      if (!questions?.length) { setError("No questions generated. Try again."); return; }

      // Save assessment
      const saveRes = await api.post(`/trainer/courses/${course.id}/assessments`, {
        title: `${course.title} Assessment`,
        questions,
        time_limit_min: 30,
      });

      // Refresh
      const refreshRes = await api.get(`/trainer/courses/${course.id}/assessments`);
      setAssessments((prev) => ({ ...prev, [course.id]: refreshRes.data }));
    } catch {
      setError("Failed to generate assessment. Please try again.");
    } finally {
      setGenerating(null);
    }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl font-bold mb-2">Assessments</h1>
      <p className="text-xs text-gray-400 mb-6">
        Assessments can be generated for courses that are in review or published.
      </p>

      {error && <p className="text-red-500 text-xs mb-4">{error}</p>}

      {courses.length === 0 ? (
        <p className="text-gray-400 text-sm">No submitted courses yet. Submit a course for review to generate an assessment.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {courses.map((c) => {
            const courseAssessments = assessments[c.id] ?? [];
            const hasAssessment = courseAssessments.length > 0;
            const isGenerating = generating === c.id;

            return (
              <div key={c.id} className="border border-gray-200 rounded-xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{c.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{c.technology}</p>
                  </div>

                  {!hasAssessment && (
                    <button
                      onClick={() => handleGenerate(c)}
                      disabled={!!generating}
                      className="shrink-0 bg-blue-600 text-white text-xs px-3 py-1.5 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                    >
                      {isGenerating ? "Generating…" : "Generate Assessment"}
                    </button>
                  )}
                </div>

                {hasAssessment && (
                  <div className="mt-3 pt-3 border-t border-gray-100">
                    {courseAssessments.map((a) => (
                      <div key={a.id} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-3">
                          <span className="text-green-600 font-semibold">✓ {a.title}</span>
                          <span className="text-gray-400">{a.question_count} questions</span>
                          {a.time_limit_min && (
                            <span className="text-gray-400">{a.time_limit_min} min limit</span>
                          )}
                        </div>
                        <span className={`px-2 py-0.5 rounded-full font-medium ${
                          a.status === "active" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                        }`}>
                          {a.status}
                        </span>
                      </div>
                    ))}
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
