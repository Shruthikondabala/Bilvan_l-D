"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface QuestionForTaking {
  id: string;
  prompt: string;
  options: Record<string, string>;
  difficulty: string | null;
}

interface QuestionReview {
  id: string;
  order: number;
  prompt: string;
  options: Record<string, string>;
  answer_key: string;
  difficulty: string | null;
  outcome_ref: string | null;
}

interface ReviewData {
  score: number;
  correct: number;
  total_questions: number;
  submitted_answers: Record<string, string>;
  questions: QuestionReview[];
}

const OPTION_KEYS = ["a", "b", "c", "d"] as const;

const DIFFICULTY_COLORS: Record<string, string> = {
  easy: "bg-green-100 text-green-700",
  medium: "bg-yellow-100 text-yellow-700",
  hard: "bg-red-100 text-red-700",
};

// ── Review screen ─────────────────────────────────────────────────────────────

function ReviewScreen({ data, onBack }: { data: ReviewData; onBack: () => void }) {
  const passed = data.score >= 70;

  return (
    <div className="max-w-2xl">
      {/* Score header */}
      <div className={`rounded-2xl px-6 py-5 mb-8 flex items-center gap-6 ${
        passed ? "bg-green-50 border border-green-200" : "bg-orange-50 border border-orange-200"
      }`}>
        <div className="text-5xl">{passed ? "🎉" : "📚"}</div>
        <div className="flex-1">
          <h1 className="text-xl font-bold text-gray-900">
            {passed ? "You passed!" : "Keep learning!"}
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {data.correct} out of {data.total_questions} correct
          </p>
        </div>
        <div className={`text-4xl font-bold ${passed ? "text-green-600" : "text-orange-500"}`}>
          {data.score}%
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-xs mb-5">
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full bg-green-500"></div>
          <span className="text-gray-500">Correct</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full bg-red-400"></div>
          <span className="text-gray-500">Your answer (wrong)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded-full border-2 border-green-500 bg-white"></div>
          <span className="text-gray-500">Correct answer</span>
        </div>
      </div>

      {/* Questions */}
      <div className="space-y-5">
        {data.questions.map((q, idx) => {
          const userAnswer = data.submitted_answers[q.id];
          const isCorrect = userAnswer === q.answer_key;

          return (
            <div
              key={q.id}
              className={`rounded-xl border p-5 ${
                isCorrect ? "border-green-200 bg-green-50/30" : "border-red-200 bg-red-50/20"
              }`}
            >
              {/* Question header */}
              <div className="flex items-start gap-3 mb-4">
                <span className={`shrink-0 w-7 h-7 rounded-full text-xs flex items-center justify-center font-bold mt-0.5 ${
                  isCorrect ? "bg-green-500 text-white" : "bg-red-400 text-white"
                }`}>
                  {idx + 1}
                </span>
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900 leading-relaxed">{q.prompt}</p>
                  <div className="flex items-center gap-2 mt-1">
                    {q.difficulty && (
                      <span className={`text-xs px-2 py-0.5 rounded-full ${DIFFICULTY_COLORS[q.difficulty] ?? "bg-gray-100 text-gray-500"}`}>
                        {q.difficulty}
                      </span>
                    )}
                    {q.outcome_ref && (
                      <span className="text-xs text-gray-400 italic">{q.outcome_ref}</span>
                    )}
                    <span className={`ml-auto text-xs font-semibold ${isCorrect ? "text-green-600" : "text-red-500"}`}>
                      {isCorrect ? "✓ Correct" : "✗ Incorrect"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Options */}
              <div className="flex flex-col gap-2 ml-10">
                {OPTION_KEYS.filter((k) => q.options[k]).map((key) => {
                  const isUserPick = userAnswer === key;
                  const isRightAnswer = q.answer_key === key;

                  let style = "border-gray-100 bg-white text-gray-600";
                  let dotStyle = "border-gray-200 bg-white text-gray-400";
                  let label: string | null = null;

                  if (isRightAnswer && isUserPick) {
                    // User chose correctly
                    style = "border-green-300 bg-green-50 text-green-900";
                    dotStyle = "border-green-500 bg-green-500 text-white";
                    label = "✓ Your answer";
                  } else if (isRightAnswer && !isUserPick) {
                    // Correct answer user missed
                    style = "border-green-300 bg-green-50 text-green-900";
                    dotStyle = "border-green-500 bg-white text-green-600";
                    label = "✓ Correct answer";
                  } else if (isUserPick && !isRightAnswer) {
                    // Wrong answer user chose
                    style = "border-red-300 bg-red-50 text-red-900";
                    dotStyle = "border-red-400 bg-red-400 text-white";
                    label = "✗ Your answer";
                  }

                  return (
                    <div
                      key={key}
                      className={`flex items-center gap-3 px-4 py-2.5 rounded-lg border text-sm ${style}`}
                    >
                      <span className={`w-6 h-6 rounded-full border-2 flex items-center justify-center text-xs font-bold shrink-0 ${dotStyle}`}>
                        {key.toUpperCase()}
                      </span>
                      <span className="flex-1">{q.options[key]}</span>
                      {label && (
                        <span className={`text-xs font-semibold shrink-0 ${
                          label.startsWith("✓") ? "text-green-700" : "text-red-600"
                        }`}>
                          {label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="mt-8 flex gap-3">
        <button
          onClick={onBack}
          className="border border-gray-300 text-gray-700 text-sm px-5 py-2.5 rounded-lg hover:bg-gray-50"
        >
          ← Back to Assessments
        </button>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function TakeAssessmentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [mode, setMode] = useState<"loading" | "taking" | "review">("loading");
  const [questions, setQuestions] = useState<QuestionForTaking[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [current, setCurrent] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [reviewData, setReviewData] = useState<ReviewData | null>(null);

  // Timer
  const [timeLimitMin, setTimeLimitMin] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    // Try to load existing result first (already submitted → review mode)
    api.get(`/employee/assessments/${id}/result`)
      .then((r) => {
        setReviewData(r.data);
        setMode("review");
      })
      .catch(() => {
        // Not submitted yet — load questions for taking
        api.get(`/employee/assessments/${id}/questions`)
          .then((r) => {
            setQuestions(r.data);
            setMode("taking");
          })
          .catch(() => router.push("/employee/assessments"));
      });

    // Also fetch assessment meta for time limit
    api.get("/employee/assessments")
      .then((r) => {
        const a = r.data.find((x: { assessment_id: string }) => x.assessment_id === id);
        if (a?.time_limit_min) {
          setTimeLimitMin(a.time_limit_min);
          setSecondsLeft(a.time_limit_min * 60);
        }
      })
      .catch(() => {});
  }, [id]);

  // Start countdown once in taking mode
  useEffect(() => {
    if (mode !== "taking" || secondsLeft === null) return;
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s === null || s <= 1) {
          clearInterval(timerRef.current!);
          autoSubmit();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [mode]);

  async function autoSubmit() {
    if (submitting) return;
    setSubmitting(true);
    try {
      await api.post(`/employee/assessments/${id}/submit`, { answers });
      const r = await api.get(`/employee/assessments/${id}/result`);
      setReviewData(r.data);
      setMode("review");
    } catch {
      // already submitted → just load result
      try {
        const r = await api.get(`/employee/assessments/${id}/result`);
        setReviewData(r.data);
        setMode("review");
      } catch { router.push("/employee/assessments"); }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit() {
    if (Object.keys(answers).length < questions.length) {
      setError(`Please answer all ${questions.length - Object.keys(answers).length} remaining question(s).`);
      return;
    }
    setError("");
    if (timerRef.current) clearInterval(timerRef.current);
    await autoSubmit();
  }

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (mode === "loading") {
    return <div className="text-gray-400 text-sm p-6">Loading…</div>;
  }

  // ── Review ───────────────────────────────────────────────────────────────────
  if (mode === "review" && reviewData) {
    return (
      <ReviewScreen
        data={reviewData}
        onBack={() => router.push("/employee/assessments")}
      />
    );
  }

  // ── Taking ───────────────────────────────────────────────────────────────────
  const q = questions[current];
  const answered = Object.keys(answers).length;
  const progress = questions.length > 0 ? (answered / questions.length) * 100 : 0;

  const timerWarning = secondsLeft !== null && secondsLeft < 120;
  const timerDisplay = secondsLeft !== null
    ? `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`
    : null;

  return (
    <div className="max-w-2xl">
      {/* Header: progress + timer */}
      <div className="mb-6">
        <div className="flex items-center justify-between text-xs text-gray-500 mb-1.5">
          <span>Question {current + 1} of {questions.length}</span>
          <div className="flex items-center gap-3">
            <span>{answered} answered</span>
            {timerDisplay && (
              <span className={`font-mono font-semibold px-2 py-0.5 rounded ${
                timerWarning ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-600"
              }`}>
                ⏱ {timerDisplay}
              </span>
            )}
          </div>
        </div>
        <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {/* Question dots nav */}
      <div className="flex flex-wrap gap-1.5 mb-6">
        {questions.map((qq, i) => (
          <button
            key={qq.id}
            onClick={() => setCurrent(i)}
            className={`w-7 h-7 rounded-full text-xs font-medium transition ${
              i === current
                ? "bg-blue-600 text-white"
                : answers[qq.id]
                ? "bg-green-500 text-white"
                : "bg-gray-100 text-gray-500 hover:bg-gray-200"
            }`}
          >
            {i + 1}
          </button>
        ))}
      </div>

      {/* Question card */}
      {q && (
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
                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: key }))}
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
      )}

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
            {error && <p className="text-red-500 text-xs max-w-xs text-right">{error}</p>}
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
