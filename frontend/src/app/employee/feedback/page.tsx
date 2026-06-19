"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Training {
  enrollment_id: string;
  course_id: string;
  course_title: string;
  technology: string;
  status: string;
}

interface ScorePoint {
  assessment_id: string;
  title: string;
  score: number;
  submitted_at: string | null;
}

// ── Star rating ───────────────────────────────────────────────────────────────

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

// ── SVG line chart ────────────────────────────────────────────────────────────

function LineChart({ data }: { data: ScorePoint[] }) {
  const W = 560, H = 200;
  const PAD = { top: 28, right: 24, bottom: 44, left: 44 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top - PAD.bottom;

  if (data.length === 0) return null;

  const xPos = (i: number) =>
    data.length === 1 ? cW / 2 : (i / (data.length - 1)) * cW;
  const yPos = (score: number) => cH - (score / 100) * cH;

  const pts = data.map((d, i) => ({ x: xPos(i), y: yPos(d.score), ...d }));
  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath =
    linePath +
    ` L ${pts[pts.length - 1].x.toFixed(1)} ${cH} L ${pts[0].x.toFixed(1)} ${cH} Z`;

  const formatDate = (dt: string | null) => {
    if (!dt) return "";
    try {
      return new Date(dt).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    } catch { return ""; }
  };

  const showEvery = data.length <= 8 ? 1 : Math.ceil(data.length / 8);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      style={{ height: H, maxHeight: H }}
    >
      <defs>
        <linearGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
        </linearGradient>
      </defs>

      <g transform={`translate(${PAD.left},${PAD.top})`}>
        {/* Gridlines + Y labels */}
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line
              x1={0} y1={yPos(v)} x2={cW} y2={yPos(v)}
              stroke="#e2e8f0" strokeWidth={1}
            />
            <text x={-6} y={yPos(v) + 4} fontSize={10} fill="#94a3b8" textAnchor="end">
              {v}%
            </text>
          </g>
        ))}

        {/* Area fill */}
        <path d={areaPath} fill="url(#lineGrad)" />

        {/* Line */}
        <path
          d={linePath}
          fill="none"
          stroke="#6366f1"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Dots + score labels + x labels */}
        {pts.map((p, i) => {
          const passed = p.score >= 70;
          const prevScore = i > 0 ? data[i - 1].score : p.score;
          const up = p.score >= prevScore;
          return (
            <g key={p.assessment_id}>
              {/* Score label above dot */}
              <text
                x={p.x}
                y={p.y - 10}
                fontSize={10}
                fill={passed ? "#16a34a" : "#ea580c"}
                textAnchor="middle"
                fontWeight="700"
              >
                {p.score}%
              </text>

              {/* Trend arrow (skip first point) */}
              {i > 0 && (
                <text
                  x={p.x + 8}
                  y={p.y - 2}
                  fontSize={9}
                  fill={up ? "#16a34a" : "#dc2626"}
                  textAnchor="start"
                >
                  {up ? "↑" : "↓"}
                </text>
              )}

              {/* Dot */}
              <circle
                cx={p.x}
                cy={p.y}
                r={5}
                fill={passed ? "#22c55e" : "#f97316"}
                stroke="white"
                strokeWidth={2}
              />

              {/* X label (every nth) */}
              {i % showEvery === 0 && (
                <text
                  x={p.x}
                  y={cH + 18}
                  fontSize={9}
                  fill="#94a3b8"
                  textAnchor="middle"
                >
                  {formatDate(p.submitted_at)}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

// ── Progress tab ──────────────────────────────────────────────────────────────

function ProgressTab() {
  const [scores, setScores] = useState<ScorePoint[]>([]);
  const [aiComment, setAiComment] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/employee/progress")
      .then((r) => {
        setScores(r.data.scores ?? []);
        setAiComment(r.data.ai_comment ?? null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="text-gray-400 text-sm animate-pulse py-8">Loading progress…</div>;
  }

  if (scores.length === 0) {
    return (
      <div className="text-center py-16 text-gray-400">
        <div className="text-4xl mb-3">📊</div>
        <p className="text-sm">No assessments completed yet. Your progress chart will appear here after you submit your first assessment.</p>
      </div>
    );
  }

  const latest = scores[scores.length - 1];
  const best = Math.max(...scores.map((s) => s.score));
  const avg = Math.round(scores.reduce((a, s) => a + s.score, 0) / scores.length);
  const trend = scores.length >= 2
    ? scores[scores.length - 1].score - scores[scores.length - 2].score
    : null;

  return (
    <div className="space-y-6">
      {/* Stat pills */}
      <div className="flex gap-3 flex-wrap">
        <div className="flex-1 min-w-[100px] bg-white border border-gray-200 rounded-xl px-4 py-3 text-center">
          <p className="text-xs text-gray-400 mb-1">Latest</p>
          <p className={`text-2xl font-bold ${latest.score >= 70 ? "text-green-600" : "text-orange-500"}`}>
            {latest.score}%
          </p>
        </div>
        <div className="flex-1 min-w-[100px] bg-white border border-gray-200 rounded-xl px-4 py-3 text-center">
          <p className="text-xs text-gray-400 mb-1">Best</p>
          <p className="text-2xl font-bold text-indigo-600">{best}%</p>
        </div>
        <div className="flex-1 min-w-[100px] bg-white border border-gray-200 rounded-xl px-4 py-3 text-center">
          <p className="text-xs text-gray-400 mb-1">Average</p>
          <p className={`text-2xl font-bold ${avg >= 70 ? "text-green-600" : "text-orange-500"}`}>{avg}%</p>
        </div>
        {trend !== null && (
          <div className={`flex-1 min-w-[100px] rounded-xl px-4 py-3 text-center border ${
            trend >= 0 ? "bg-green-50 border-green-200" : "bg-red-50 border-red-200"
          }`}>
            <p className="text-xs text-gray-400 mb-1">Trend</p>
            <p className={`text-2xl font-bold ${trend >= 0 ? "text-green-600" : "text-red-500"}`}>
              {trend >= 0 ? "↑" : "↓"} {Math.abs(trend)}%
            </p>
          </div>
        )}
      </div>

      {/* Line chart */}
      <div className="border border-gray-200 rounded-xl p-4 bg-white">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-4">
          Assessment Scores Over Time
        </p>
        <LineChart data={scores} />
        <div className="flex items-center gap-4 mt-3 text-xs text-gray-400">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-green-500 inline-block"></span>Passed (≥70%)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-orange-400 inline-block"></span>Needs improvement
          </span>
        </div>
      </div>

      {/* AI comment */}
      {aiComment && (
        <div className="border border-indigo-200 bg-indigo-50 rounded-xl px-5 py-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-base">🤖</span>
            <span className="text-xs font-bold text-indigo-700 uppercase tracking-wide">AI Learning Coach</span>
          </div>
          <p className="text-sm text-indigo-900 leading-relaxed">{aiComment}</p>
        </div>
      )}
    </div>
  );
}

// ── Course feedback form ──────────────────────────────────────────────────────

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
      .then((r) => setTrainings(r.data))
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
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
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
          <button onClick={resetForm} className="text-blue-600 text-sm underline">Submit another</button>
          <button onClick={() => router.push("/employee")} className="text-gray-500 text-sm underline">
            Back to trainings
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg">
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
                  {t.course_title}{t.status !== "registered" ? ` (${t.status})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="border border-gray-200 rounded-xl p-4 flex flex-col gap-4">
            {(["overall", "content", "trainer"] as const).map((key) => (
              <div key={key} className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700 capitalize">
                  {key === "overall" ? "Overall" : key === "content" ? "Content quality" : "Trainer"}
                </label>
                <StarRating
                  value={ratings[key]}
                  onChange={(v) => setRatings((prev) => ({ ...prev, [key]: v }))}
                  disabled={submitting}
                />
              </div>
            ))}
          </div>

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

// ── Page ──────────────────────────────────────────────────────────────────────

function FeedbackPageInner() {
  const [tab, setTab] = useState<"feedback" | "progress">("feedback");

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl font-bold mb-1">Feedback</h1>

      <div className="flex gap-1 mt-4 mb-6 border-b border-gray-200">
        {(["feedback", "progress"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-5 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
              tab === t
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {t === "feedback" ? "Course Feedback" : "My Progress"}
          </button>
        ))}
      </div>

      {tab === "feedback" ? <FeedbackForm /> : <ProgressTab />}
    </div>
  );
}

export default function EmployeeFeedbackPage() {
  return (
    <Suspense fallback={<div className="text-gray-400 text-sm p-6">Loading…</div>}>
      <FeedbackPageInner />
    </Suspense>
  );
}
