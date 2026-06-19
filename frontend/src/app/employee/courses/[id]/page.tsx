"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { CurriculumView } from "@/components/ui/CurriculumView";

interface AssessmentInfo {
  id: string;
  title: string;
  time_limit_min: number | null;
  submitted: boolean;
  score: number | null;
}

interface CourseNote {
  id: string;
  title: string;
  original_filename: string;
  url: string;
  uploaded_at: string;
}

interface Course {
  id: string;
  title: string;
  description: string;
  technology: string;
  trainer_name: string;
  enrollment_status: string;
  modules: any[];
  assessment: AssessmentInfo | null;
  has_feedback: boolean;
}

export default function EmployeeCourseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [course, setCourse] = useState<Course | null>(null);
  const [notes, setNotes] = useState<CourseNote[]>([]);

  useEffect(() => {
    api.get(`/employee/courses/${id}`)
      .then((r) => setCourse(r.data))
      .catch(() => router.push("/employee"));
    api.get(`/employee/courses/${id}/notes`)
      .then((r) => setNotes(r.data))
      .catch(() => {});
  }, [id]);

  if (!course) return <div className="text-gray-400 text-sm p-6">Loading…</div>;

  const isCompleted = course.enrollment_status === "completed";

  return (
    <div className="max-w-3xl">
      <button onClick={() => router.push("/employee")} className="text-sm text-gray-400 hover:text-gray-600 mb-4 block">
        ← My Trainings
      </button>

      <div className="flex items-start justify-between mb-2">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{course.title}</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {course.technology && <span className="mr-3">{course.technology}</span>}
            Trainer: {course.trainer_name}
          </p>
        </div>
        <span className={`text-xs font-medium px-3 py-1 rounded-full ${
          isCompleted ? "bg-purple-100 text-purple-700" :
          course.enrollment_status === "ongoing" ? "bg-blue-100 text-blue-700" :
          "bg-gray-100 text-gray-600"
        }`}>
          {course.enrollment_status}
        </span>
      </div>

      {course.description && (
        <p className="text-sm text-gray-600 mb-6 leading-relaxed">{course.description}</p>
      )}

      {/* Assessment card */}
      {course.assessment && (
        <div className={`mb-6 rounded-xl border p-4 flex items-center justify-between ${
          course.assessment.submitted
            ? "bg-green-50 border-green-200"
            : "bg-blue-50 border-blue-200"
        }`}>
          <div>
            <p className="text-sm font-semibold text-gray-800">{course.assessment.title}</p>
            {course.assessment.submitted ? (
              <p className="text-xs text-green-700 mt-0.5">
                Score: <strong>{course.assessment.score}%</strong>
              </p>
            ) : (
              <p className="text-xs text-gray-500 mt-0.5">
                {course.assessment.time_limit_min ? `${course.assessment.time_limit_min} min time limit` : "No time limit"}
              </p>
            )}
          </div>
          {!course.assessment.submitted && (
            <button
              onClick={() => router.push(`/employee/assessments/${course.assessment!.id}`)}
              className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700"
            >
              Take Assessment
            </button>
          )}
          {course.assessment.submitted && (
            <span className="text-green-700 text-xs font-semibold">Submitted ✓</span>
          )}
        </div>
      )}

      {/* Feedback prompt */}
      {isCompleted && !course.has_feedback && (
        <div className="mb-6 bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex items-center justify-between">
          <p className="text-sm text-yellow-800">Share your experience — it helps improve future courses.</p>
          <button
            onClick={() => router.push(`/employee/feedback?course=${course.id}`)}
            className="text-yellow-800 border border-yellow-400 text-sm px-3 py-1.5 rounded-lg hover:bg-yellow-100"
          >
            Give Feedback
          </button>
        </div>
      )}

      {/* Course Notes from Trainer */}
      {notes.length > 0 && (
        <div className="mb-6">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Course Notes</h2>
          <div className="flex flex-col gap-2">
            {notes.map((note) => (
              <div key={note.id} className="flex items-center justify-between border border-gray-200 rounded-xl px-4 py-3 bg-white">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-lg">📄</span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{note.original_filename}</p>
                    <p className="text-xs text-gray-400">
                      Uploaded {new Date(note.uploaded_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <a
                  href={note.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-blue-600 hover:underline shrink-0 ml-4"
                >
                  Download
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Curriculum */}
      <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Curriculum</h2>
      <CurriculumView modules={course.modules} />
    </div>
  );
}
