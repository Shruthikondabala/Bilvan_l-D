"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface Question {
  id: string;
  prompt: string;
  options: Record<string, string>; // { a: "...", b: "...", c: "...", d: "..." }
  difficulty: string;
}

interface Result {
  score: number;
  total_questions: number;
  correct: number;
}

const OPTION_KEYS = ["a", "b", "c", "d"] as const;

export default function TakeAssessmentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [current, setCurrent] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/employee/assessments/${id}/questions`)
      .then((r) => { setQuestions(r.data); setLoading(false); })
      .catch(() => router.push("/employee/assessments"));
  }, [id]);

  function selectAnswer(questionId: string, option: string) {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
  }

  async function handleSubmit() {
    if (Object.keys(answers).length < questions.length) {
      setError(`Please answer all questions. (${questions.length - Object.keys(answers).length} remaining)`);
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const r = await api.post(`/employee/assessments/${id}/submit`, { answers });
      setResult(r.data);
    } catch (err: any) {
      const msg = err?.response?.data?.detail;
      if (msg === "Already submitted") {
        setError("You have already submitted this assessment.");
      } else {
        setError("Submission failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="text-gray-400 text-sm p-6">Loading questions…</div>;

  if (result) {
    const passed = result.score >= 70;
    return (
      <div className="max-w-md mx-auto text-center py-16">
        <div className={`text-6xl mb-4`}>{passed ? "🎉" : "📚"}</div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">
          {passed ? "You passed!" : "Keep learning!"}
        </h1>
        <p className="text-gray-500 text-sm mb-6">
          {result.correct} out of {result.total_questions} correct
        </p>
        <div className={`inline-block text-4xl font-bold mb-8 ${passed ? "text-green-600" : "text-orange-500"}`}>
          {result.score}%
        </div>
        <div className="flex gap-3 justify-center">
          <button
            onClick={() => router.push("/employee/assessments")}
            className="border border-gray-300 text-gray-700 text-sm px-4 py-2 rounded-lg hover:bg-gray-50"
          >
            Back to Assessments
          </button>
          <button
            onClick={() => router.push("/employee")}
            className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700"
          >
            My Trainings
          </button>
        </div>
      </div>
    );
  }

  const q = questions[current];
  const answered = Object.keys(answers).length;
  const progress = (answered / questions.length) * 100;

  return (
    <div className="max-w-2xl">
      {/* Progress bar */}
      <div className="mb-6">
        <div className="flex items-center justify-between text-xs text-gray-500 mb-1.5">
          <span>Question {current + 1} of {questions.length}</span>
          <span>{answered} answered</span>
        </div>
        <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {/* Question dots nav */}
      <div className="flex flex-wrap gap-1.5 mb-6">
        {questions.map((q, i) => (
          <button
            key={q.id}
            onClick={() => setCurrent(i)}
            className={`w-7 h-7 rounded-full text-xs font-medium transition ${
              i === current
                ? "bg-blue-600 text-white"
                : answers[q.id]
                ? "bg-green-500 text-white"
                : "bg-gray-100 text-gray-500 hover:bg-gray-200"
            }`}
          >
            {i + 1}
          </button>
        ))}
      </div>

      {/* Question */}
      <div className="border border-gray-200 rounded-xl p-5 mb-4">
        <div className="flex items-start gap-2 mb-4">
          <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded font-medium shrink-0 mt-0.5">
            Q{current + 1}
          </span>
          <p className="text-sm font-medium text-gray-900 leading-relaxed">{q.prompt}</p>
        </div>

        <div className="flex flex-col gap-2">
          {OPTION_KEYS.filter((k) => q.options[k]).map((key) => (
            <button
              key={key}
              onClick={() => selectAnswer(q.id, key)}
              className={`text-left flex items-center gap-3 px-4 py-3 rounded-lg border text-sm transition ${
                answers[q.id] === key
                  ? "border-blue-500 bg-blue-50 text-blue-800 font-medium"
                  : "border-gray-200 hover:border-gray-300 hover:bg-gray-50 text-gray-700"
              }`}
            >
              <span className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${
                answers[q.id] === key
                  ? "border-blue-500 bg-blue-500 text-white"
                  : "border-gray-300 text-gray-400"
              }`}>
                {key.toUpperCase()}
              </span>
              {q.options[key]}
            </button>
          ))}
        </div>
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => setCurrent((c) => Math.max(0, c - 1))}
          disabled={current === 0}
          className="text-sm text-gray-500 hover:text-gray-700 disabled:opacity-30"
        >
          ← Previous
        </button>

        {current < questions.length - 1 ? (
          <button
            onClick={() => setCurrent((c) => c + 1)}
            className="bg-blue-600 text-white text-sm px-5 py-2 rounded-lg hover:bg-blue-700"
          >
            Next →
          </button>
        ) : (
          <div className="flex items-center gap-3">
            {error && <p className="text-red-500 text-xs">{error}</p>}
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="bg-green-600 text-white text-sm px-6 py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium"
            >
              {submitting ? "Submitting…" : "Submit Assessment"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
