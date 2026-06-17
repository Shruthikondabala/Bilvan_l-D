"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";

interface Training {
  enrollment_id: string;
  course_id: string;
  course_title: string;
  technology: string;
  status: string;
}

function StarRating({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={disabled}
          onClick={() => onChange(star)}
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(0)}
          className={`text-2xl leading-none transition-colors disabled:cursor-default ${
            star <= (hover || value) ? "text-yellow-400" : "text-gray-200"
          } ${!disabled ? "hover:text-yellow-300" : ""}`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

function FeedbackForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedCourse = searchParams.get("course");

  const [trainings, setTrainings] = useState<Training[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCourse, setSelectedCourse] = useState(preselectedCourse || "");
  const [ratings, setRatings] = useState({ overall: 0, content: 0, trainer: 0 });
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/employee/trainings")
      .then((r) => {
        // Show all enrolled courses — not just completed
        setTrainings(r.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function resetForm() {
    setSuccess(false);
    setRatings({ overall: 0, content: 0, trainer: 0 });
    setComments("");
    setSelectedCourse("");
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCourse) { setError("Please select a course."); return; }
    if (ratings.overall === 0 || ratings.content === 0 || ratings.trainer === 0) {
      setError("Please rate all three categories.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await api.post(`/employee/courses/${selectedCourse}/feedback`, {
        ratings,
        comments: comments.trim() || null,
      });
      setSuccess(true);
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      if (detail === "Feedback already submitted") {
        setError("You've already submitted feedback for this course.");
      } else if (detail === "Not enrolled in this course") {
        setError("You are not enrolled in this course.");
      } else {
        setError("Failed to submit. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="max-w-md text-center py-16">
        <div className="text-5xl mb-4">🎉</div>
        <h1 className="text-xl font-bold text-gray-900 mb-2">Thank you for your feedback!</h1>
        <p className="text-sm text-gray-500 mb-6">
          Your responses help improve future courses and trainer performance.
        </p>
        <div className="flex justify-center gap-4">
          <button onClick={resetForm} className="text-blue-600 text-sm underline">
            Submit another
          </button>
          <button onClick={() => router.push("/employee")} className="text-gray-500 text-sm underline">
            Back to trainings
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg">
      <h1 className="text-xl font-bold mb-1">Course Feedback</h1>
      <p className="text-xs text-gray-400 mb-6">
        Rate any course you&apos;re enrolled in. Feedback is anonymous and helps the team improve.
      </p>

      {loading ? (
        <div className="text-gray-400 text-sm animate-pulse">Loading courses…</div>
      ) : trainings.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-gray-400 text-sm mb-2">You haven&apos;t been enrolled in any courses yet.</p>
          <button onClick={() => router.push("/employee")} className="text-blue-600 text-sm underline">
            Back to My Trainings →
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {/* Course selector */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Course</label>
            <select
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="">Select a course…</option>
              {trainings.map((t) => (
                <option key={t.course_id} value={t.course_id}>
                  {t.course_title}
                  {t.status !== "registered" ? ` (${t.status})` : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Star ratings */}
          <div className="border border-gray-200 rounded-xl p-4 flex flex-col gap-4">
            {(["overall", "content", "trainer"] as const).map((key) => (
              <div key={key} className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700 capitalize">{key === "overall" ? "Overall" : key === "content" ? "Content quality" : "Trainer"}</label>
                <StarRating
                  value={ratings[key]}
                  onChange={(v) => setRatings((prev) => ({ ...prev, [key]: v }))}
                  disabled={submitting}
                />
              </div>
            ))}
          </div>

          {/* Comments */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Comments <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <textarea
              rows={4}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              disabled={submitting}
              placeholder="What did you find most valuable? What could be improved?"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none disabled:opacity-50"
            />
          </div>

          {error && <p className="text-red-500 text-xs -mt-1">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-blue-600 text-white text-sm py-2.5 rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium transition-colors"
          >
            {submitting ? "Submitting…" : "Submit Feedback"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function EmployeeFeedbackPage() {
  return (
    <Suspense fallback={<div className="text-gray-400 text-sm p-6">Loading…</div>}>
      <FeedbackForm />
    </Suspense>
  );
}
