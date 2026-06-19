"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface FeedbackEntry {
  ratings: Record<string, number>;
  comments: string | null;
  submitted_at: string;
}

interface AISummary {
  sentiment: string | null;
  themes: { themes: string[]; quotes: string[] } | null;
  strengths: string | null;
  improvements: string | null;
  generated_at: string;
}

interface CourseFeedback {
  course_id: string;
  course_title: string;
  feedback_count: number;
  avg_ratings: Record<string, number>;
  entries: FeedbackEntry[];
  ai_summary: AISummary | null;
}

const RATING_LABELS: Record<string, string> = {
  overall: "Overall",
  content: "Content quality",
  trainer: "Trainer",
};

function Stars({ value }: { value: number }) {
  return (
    <span className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <span key={s} className={`text-base leading-none ${s <= Math.round(value) ? "text-yellow-400" : "text-gray-200"}`}>
          ★
        </span>
      ))}
    </span>
  );
}

function RatingBar({ label, value }: { label: string; value: number }) {
  const pct = (value / 5) * 100;
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-gray-500 w-28 shrink-0">{label}</span>
      <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-yellow-400 rounded-full"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs font-semibold text-gray-700 w-6 text-right">{value}</span>
    </div>
  );
}

function CourseCard({ course }: { course: CourseFeedback }) {
  const [open, setOpen] = useState(false);

  const hasRaw = course.entries.length > 0;
  const hasAI = !!course.ai_summary;

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      {/* Header */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-5 py-4 bg-white hover:bg-gray-50 transition text-left"
      >
        <div className="flex items-center gap-3">
          <span className="text-base font-semibold text-gray-900">{course.course_title}</span>
          {hasAI && (
            <span className="text-[10px] font-semibold bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">
              AI Summary
            </span>
          )}
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <span className="text-xs text-gray-400">
            {course.feedback_count} response{course.feedback_count !== 1 ? "s" : ""}
          </span>
          {Object.keys(course.avg_ratings).length > 0 && (
            <div className="flex items-center gap-1">
              <span className="text-yellow-400 text-sm">★</span>
              <span className="text-xs font-semibold text-gray-700">
                {course.avg_ratings["overall"] ?? "—"} / 5
              </span>
            </div>
          )}
          <span className="text-gray-400 text-sm">{open ? "▲" : "▼"}</span>
        </div>
      </button>

      {open && (
        <div className="border-t border-gray-100 bg-gray-50 p-5 flex flex-col gap-5">

          {/* Average ratings bar chart */}
          {Object.keys(course.avg_ratings).length > 0 && (
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Average Ratings
              </p>
              <div className="flex flex-col gap-2.5">
                {Object.entries(course.avg_ratings).map(([key, val]) => (
                  <RatingBar key={key} label={RATING_LABELS[key] ?? key} value={val} />
                ))}
              </div>
            </div>
          )}

          {/* AI Summary */}
          {hasAI && (
            <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-sm">🤖</span>
                <p className="text-xs font-semibold text-purple-700 uppercase tracking-wide">AI Feedback Summary</p>
                <span className="text-xs text-purple-400 ml-auto">
                  {new Date(course.ai_summary!.generated_at).toLocaleDateString()}
                </span>
              </div>

              {course.ai_summary!.sentiment && (
                <div className="mb-3 inline-block bg-white border border-purple-200 rounded-full px-3 py-0.5">
                  <span className="text-xs font-medium text-purple-800">
                    Sentiment: {course.ai_summary!.sentiment}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 mb-3">
                {course.ai_summary!.strengths && (
                  <div className="bg-green-50 border border-green-100 rounded-lg p-3">
                    <p className="text-xs font-semibold text-green-700 mb-1">Strengths</p>
                    <p className="text-xs text-gray-600 leading-relaxed">{course.ai_summary!.strengths}</p>
                  </div>
                )}
                {course.ai_summary!.improvements && (
                  <div className="bg-orange-50 border border-orange-100 rounded-lg p-3">
                    <p className="text-xs font-semibold text-orange-600 mb-1">Improvements</p>
                    <p className="text-xs text-gray-600 leading-relaxed">{course.ai_summary!.improvements}</p>
                  </div>
                )}
              </div>

              {(course.ai_summary!.themes?.themes ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {course.ai_summary!.themes!.themes.map((t, i) => (
                    <span key={i} className="bg-purple-100 text-purple-700 text-xs px-2 py-0.5 rounded-full">
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Individual anonymous entries */}
          {hasRaw && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Individual Responses — Anonymous
              </p>
              <div className="flex flex-col gap-3">
                {course.entries.map((entry, idx) => (
                  <div key={idx} className="bg-white border border-gray-200 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs text-gray-400 font-medium">Response #{idx + 1}</span>
                      <span className="text-xs text-gray-300">
                        {new Date(entry.submitted_at).toLocaleDateString()}
                      </span>
                    </div>

                    {/* Ratings per category */}
                    <div className="flex flex-col gap-1.5 mb-3">
                      {Object.entries(entry.ratings).map(([key, val]) => (
                        <div key={key} className="flex items-center justify-between">
                          <span className="text-xs text-gray-500">
                            {RATING_LABELS[key] ?? key}
                          </span>
                          <div className="flex items-center gap-2">
                            <Stars value={val} />
                            <span className="text-xs text-gray-400 w-4">{val}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Comment */}
                    {entry.comments ? (
                      <div className="border-t border-gray-100 pt-3">
                        <p className="text-xs text-gray-400 mb-1">Comment</p>
                        <p className="text-sm text-gray-700 leading-relaxed">{entry.comments}</p>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-300 italic border-t border-gray-100 pt-3">No comment provided.</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!hasRaw && !hasAI && (
            <p className="text-sm text-gray-400 text-center py-4">No feedback data available.</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminFeedbackPage() {
  const [data, setData] = useState<CourseFeedback[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/admin/feedback")
      .then((r) => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const totalResponses = data.reduce((s, c) => s + c.feedback_count, 0);

  return (
    <div>
      <h1 className="text-xl font-bold mb-1">Feedback</h1>
      <p className="text-xs text-gray-400 mb-5">
        Anonymous employee feedback per course. Individual responses are never linked to a specific person.
      </p>

      {/* Summary chips */}
      {!loading && data.length > 0 && (
        <div className="flex gap-3 mb-6">
          <div className="border border-gray-200 bg-gray-50 rounded-xl px-5 py-3">
            <div className="text-2xl font-bold text-gray-700">{data.length}</div>
            <div className="text-xs text-gray-500 mt-0.5">Courses with feedback</div>
          </div>
          <div className="border border-yellow-200 bg-yellow-50 rounded-xl px-5 py-3">
            <div className="text-2xl font-bold text-yellow-700">{totalResponses}</div>
            <div className="text-xs text-yellow-600 mt-0.5">Total responses</div>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : data.length === 0 ? (
        <div className="border border-dashed border-gray-300 rounded-xl p-10 text-center">
          <p className="text-gray-400 text-sm">
            No feedback yet. Responses appear here after employees rate their courses.
          </p>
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
