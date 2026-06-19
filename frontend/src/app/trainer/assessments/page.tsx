"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface SessionAssessment {
  id: string;
  title: string;
  question_count: number;
  time_limit_min: number;
  available_until: string | null;
  is_available: boolean;
  status: string;
}

interface SessionItem {
  id: string;
  title: string;
  order: number;
  scheduled_at: string | null;
  is_active: boolean;
  assessment: SessionAssessment | null;
}

interface ModuleItem {
  id: string;
  title: string;
  order: number;
  sessions: SessionItem[];
}

interface CourseAssessmentData {
  course: { id: string; title: string; technology: string; status: string };
  modules: ModuleItem[];
}

interface Course {
  id: string;
  title: string;
  technology: string;
  status: string;
}

interface QuestionData {
  id: string;
  order: number;
  prompt: string;
  options: Record<string, string>;
  answer_key: string;
  difficulty: string | null;
  outcome_ref: string | null;
}

interface QuestionPaper {
  assessment: {
    id: string;
    title: string;
    time_limit_min: number | null;
    available_until: string | null;
    status: string;
  };
  questions: QuestionData[];
}

const STATUS_COLORS: Record<string, string> = {
  ongoing: "bg-green-100 text-green-700",
  published: "bg-blue-100 text-blue-700",
  completed: "bg-gray-100 text-gray-600",
  draft: "bg-yellow-100 text-yellow-700",
  in_review: "bg-orange-100 text-orange-700",
  approved: "bg-teal-100 text-teal-700",
};

const DIFFICULTY_COLORS: Record<string, string> = {
  easy: "bg-green-100 text-green-700",
  medium: "bg-yellow-100 text-yellow-700",
  hard: "bg-red-100 text-red-700",
};

function formatDateTime(dt: string | null): string {
  if (!dt) return "—";
  try {
    return new Date(dt).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dt;
  }
}

export default function TrainerAssessmentsPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [expandedCourse, setExpandedCourse] = useState<string | null>(null);
  const [courseData, setCourseData] = useState<Record<string, CourseAssessmentData>>({});
  const [loadingCourse, setLoadingCourse] = useState<string | null>(null);
  const [modal, setModal] = useState<QuestionPaper | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  useEffect(() => {
    api.get("/trainer/courses")
      .then((r) => setCourses(r.data))
      .catch(() => {});
  }, []);

  const toggleCourse = async (courseId: string) => {
    if (expandedCourse === courseId) {
      setExpandedCourse(null);
      return;
    }
    setExpandedCourse(courseId);
    if (courseData[courseId]) return;
    setLoadingCourse(courseId);
    try {
      const res = await api.get(`/trainer/courses/${courseId}/session-assessments`);
      setCourseData((prev) => ({ ...prev, [courseId]: res.data }));
    } catch {
      // ignore
    } finally {
      setLoadingCourse(null);
    }
  };

  const openQuestionPaper = async (assessmentId: string) => {
    setModalLoading(true);
    setModal(null);
    try {
      const res = await api.get(`/trainer/assessments/${assessmentId}/questions`);
      setModal(res.data);
    } catch {
      // ignore
    } finally {
      setModalLoading(false);
    }
  };

  return (
    <div className="max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Assessments</h1>
        <p className="text-sm text-gray-400 mt-1">
          Upload a session transcript from the Attendance page to auto-generate MCQ assessments.
          Click a course below to view its session schedule and assessment status.
        </p>
      </div>

      {courses.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          No courses found. Create a course to get started.
        </div>
      ) : (
        <div className="space-y-3">
          {courses.map((course) => {
            const isOpen = expandedCourse === course.id;
            const data = courseData[course.id];
            const isLoadingThis = loadingCourse === course.id;

            return (
              <div key={course.id} className="border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                <button
                  className="w-full flex items-center justify-between px-5 py-4 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
                  onClick={() => toggleCourse(course.id)}
                >
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="font-semibold text-gray-900">{course.title}</span>
                    {course.technology && (
                      <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                        {course.technology}
                      </span>
                    )}
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        STATUS_COLORS[course.status] ?? "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {course.status}
                    </span>
                  </div>
                  <span className="text-gray-400 text-sm ml-4">{isOpen ? "▲" : "▼"}</span>
                </button>

                {isOpen && (
                  <div className="px-5 py-4 bg-white">
                    {isLoadingThis ? (
                      <div className="py-8 text-center text-gray-400 text-sm">Loading sessions…</div>
                    ) : data ? (
                      <div className="space-y-6">
                        {data.modules.length === 0 && (
                          <p className="text-sm text-gray-400">No modules in this course yet.</p>
                        )}
                        {data.modules.map((mod) => (
                          <div key={mod.id}>
                            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-3">
                              Module {mod.order + 1}: {mod.title}
                            </h3>

                            <div className="space-y-2">
                              {mod.sessions.map((session) => (
                                <div
                                  key={session.id}
                                  className="flex items-center gap-4 rounded-lg border border-gray-100 px-4 py-3 hover:bg-gray-50"
                                >
                                  {/* Session label */}
                                  <div className="flex items-center gap-2 flex-1 min-w-0">
                                    <span className="text-xs font-bold text-gray-300 shrink-0">
                                      S{session.order + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="text-sm font-medium text-gray-900 truncate">
                                          {session.title}
                                        </span>
                                        {session.is_active && (
                                          <span className="text-xs bg-green-500 text-white px-1.5 py-0.5 rounded-full animate-pulse shrink-0">
                                            LIVE
                                          </span>
                                        )}
                                      </div>
                                      {session.scheduled_at && (
                                        <p className="text-xs text-gray-400 mt-0.5">
                                          {formatDateTime(session.scheduled_at)}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {/* Assessment status + view button */}
                                  <div className="shrink-0 flex items-center gap-3">
                                    {session.assessment ? (
                                      <>
                                        <div className="text-right">
                                          <div className="flex items-center gap-2 justify-end">
                                            <span className="text-sm">📄</span>
                                            <span className="text-xs font-semibold text-gray-800">
                                              {session.assessment.question_count} questions
                                            </span>
                                            <span className="text-xs text-gray-400">
                                              · {session.assessment.time_limit_min} min
                                            </span>
                                            <span
                                              className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${
                                                session.assessment.is_available
                                                  ? "bg-green-100 text-green-700"
                                                  : "bg-gray-100 text-gray-400"
                                              }`}
                                            >
                                              {session.assessment.is_available ? "Available" : "Expired"}
                                            </span>
                                          </div>
                                          {session.assessment.available_until && (
                                            <p className="text-xs text-gray-400 mt-0.5">
                                              Until {formatDateTime(session.assessment.available_until)}
                                            </p>
                                          )}
                                        </div>
                                        <button
                                          onClick={() => openQuestionPaper(session.assessment!.id)}
                                          className="text-xs bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-lg hover:bg-blue-100 transition-colors font-medium shrink-0"
                                        >
                                          View Paper
                                        </button>
                                      </>
                                    ) : (
                                      <span className="text-xs text-gray-300 italic">
                                        No assessment — upload transcript in Attendance
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-gray-400 py-4">Could not load session data.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Question Paper Modal */}
      {(modal || modalLoading) && (
        <div
          className="fixed inset-0 bg-black/50 flex items-start justify-center z-50 p-4 overflow-y-auto"
          onClick={(e) => e.target === e.currentTarget && setModal(null)}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-8 flex flex-col">
            {modalLoading ? (
              <div className="flex items-center justify-center py-20 text-gray-400">
                Loading question paper…
              </div>
            ) : modal ? (
              <>
                {/* Modal header */}
                <div className="flex items-start justify-between px-6 py-4 border-b border-gray-100">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">{modal.assessment.title}</h2>
                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                      <span>{modal.questions.length} questions</span>
                      {modal.assessment.time_limit_min && (
                        <span>· {modal.assessment.time_limit_min} min limit</span>
                      )}
                      {modal.assessment.available_until && (
                        <span>· Available until {formatDateTime(modal.assessment.available_until)}</span>
                      )}
                    </div>
                  </div>
                  <button
                    className="text-gray-400 hover:text-gray-600 text-2xl leading-none ml-4 mt-0.5"
                    onClick={() => setModal(null)}
                  >
                    ×
                  </button>
                </div>

                {/* Questions */}
                <div className="px-6 py-4 space-y-6 overflow-y-auto max-h-[70vh]">
                  {modal.questions.map((q, idx) => (
                    <div key={q.id} className="flex gap-4">
                      <span className="shrink-0 w-6 h-6 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center font-bold mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900 mb-3">{q.prompt}</p>

                        <div className="space-y-2">
                          {(["a", "b", "c", "d"] as const).map((key) => {
                            const isCorrect = q.answer_key === key;
                            return (
                              <div
                                key={key}
                                className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${
                                  isCorrect
                                    ? "bg-green-50 border border-green-300"
                                    : "bg-gray-50 border border-gray-100"
                                }`}
                              >
                                <span
                                  className={`shrink-0 w-5 h-5 rounded-full border text-xs flex items-center justify-center font-semibold mt-0.5 ${
                                    isCorrect
                                      ? "bg-green-500 border-green-500 text-white"
                                      : "border-gray-300 text-gray-400"
                                  }`}
                                >
                                  {key}
                                </span>
                                <span className={isCorrect ? "text-green-800 font-medium" : "text-gray-700"}>
                                  {q.options[key]}
                                </span>
                                {isCorrect && (
                                  <span className="ml-auto shrink-0 text-xs text-green-600 font-semibold">
                                    ✓ Answer
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-2 mt-2">
                          {q.difficulty && (
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                DIFFICULTY_COLORS[q.difficulty] ?? "bg-gray-100 text-gray-500"
                              }`}
                            >
                              {q.difficulty}
                            </span>
                          )}
                          {q.outcome_ref && (
                            <span className="text-xs text-gray-400 italic">{q.outcome_ref}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="px-6 py-3 border-t border-gray-100 text-xs text-gray-400 text-right">
                  {modal.questions.length} questions · answer keys visible to trainer only
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
