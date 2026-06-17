"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface FeedbackRow {
  course_id: string;
  course_title: string;
  sentiment: string | null;
  themes: { themes: string[]; quotes: string[] } | null;
  strengths: string | null;
  improvements: string | null;
  generated_at: string;
}

export default function AdminFeedbackPage() {
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/admin/feedback")
      .then((r) => setRows(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-bold mb-2">Feedback Summaries</h1>
      <p className="text-xs text-gray-400 mb-6">AI-synthesized anonymous employee feedback per course.</p>

      {loading && <p className="text-gray-400 text-sm">Loading…</p>}

      {!loading && rows.length === 0 && (
        <p className="text-gray-400 text-sm">No feedback summaries yet. They appear here after employees submit feedback for completed courses.</p>
      )}

      <div className="flex flex-col gap-4">
        {rows.map((row) => (
          <div key={row.course_id} className="border border-gray-200 rounded-xl p-4">
            <p className="text-sm font-semibold text-gray-900 mb-3">{row.course_title}</p>

            <div className="flex flex-col gap-3 text-xs">
              {row.sentiment && (
                <div className="bg-blue-50 rounded-lg px-3 py-2">
                  <span className="font-semibold text-blue-700">Sentiment: </span>
                  <span className="text-blue-800">{row.sentiment}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                {row.strengths && (
                  <div className="bg-green-50 rounded-lg px-3 py-2">
                    <p className="font-semibold text-green-700 mb-1">Strengths</p>
                    <p className="text-gray-600 leading-relaxed">{row.strengths}</p>
                  </div>
                )}
                {row.improvements && (
                  <div className="bg-orange-50 rounded-lg px-3 py-2">
                    <p className="font-semibold text-orange-600 mb-1">Improvements</p>
                    <p className="text-gray-600 leading-relaxed">{row.improvements}</p>
                  </div>
                )}
              </div>

              {(row.themes?.themes ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {(row.themes?.themes ?? []).map((t, i) => (
                    <span key={i} className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">{t}</span>
                  ))}
                </div>
              )}

              <p className="text-gray-300 text-right">
                {new Date(row.generated_at).toLocaleDateString()}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
