"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface FeedbackSummary {
  sentiment: string | null;
  themes: { themes: string[]; quotes: string[] } | null;
  strengths: string | null;
  improvements: string | null;
  generated_at: string;
}

interface CourseRow {
  id: string;
  title: string;
  technology: string;
  status: string;
  summary: FeedbackSummary | null;
  loading: boolean;
}

export default function TrainerFeedbackPage() {
  const [rows, setRows] = useState<CourseRow[]>([]);

  useEffect(() => {
    api.get("/trainer/courses").then(async (r) => {
      const published = r.data.filter((c: any) =>
        ["published", "ongoing", "completed"].includes(c.status)
      );

      const initial: CourseRow[] = published.map((c: any) => ({
        id: c.id, title: c.title, technology: c.technology, status: c.status,
        summary: null, loading: true,
      }));
      setRows(initial);

      await Promise.all(
        published.map(async (c: any) => {
          try {
            const res = await api.get(`/trainer/courses/${c.id}/feedback-summary`);
            setRows((prev) =>
              prev.map((r) => r.id === c.id ? { ...r, summary: res.data, loading: false } : r)
            );
          } catch {
            setRows((prev) =>
              prev.map((r) => r.id === c.id ? { ...r, loading: false } : r)
            );
          }
        })
      );
    }).catch(() => {});
  }, []);

  if (rows.length === 0) {
    return (
      <div className="max-w-2xl">
        <h1 className="text-xl font-bold mb-6">Feedback</h1>
        <p className="text-gray-400 text-sm">No published courses yet. Feedback summaries appear here once employees complete courses.</p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl font-bold mb-2">Feedback</h1>
      <p className="text-xs text-gray-400 mb-6">AI-synthesized summaries of anonymous employee feedback.</p>

      <div className="flex flex-col gap-4">
        {rows.map((row) => (
          <div key={row.id} className="border border-gray-200 rounded-xl p-4">
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="text-sm font-semibold text-gray-900">{row.title}</p>
                <p className="text-xs text-gray-400">{row.technology}</p>
              </div>
            </div>

            {row.loading ? (
              <p className="text-xs text-gray-400 animate-pulse">Loading feedback…</p>
            ) : !row.summary ? (
              <p className="text-xs text-gray-400 italic">No feedback submitted yet.</p>
            ) : (
              <div className="flex flex-col gap-3 text-xs">
                {row.summary.sentiment && (
                  <div className="bg-blue-50 rounded-lg px-3 py-2">
                    <span className="font-semibold text-blue-700">Overall sentiment: </span>
                    <span className="text-blue-800">{row.summary.sentiment}</span>
                  </div>
                )}

                {row.summary.strengths && (
                  <div>
                    <p className="font-semibold text-green-700 mb-1">Strengths</p>
                    <p className="text-gray-600 leading-relaxed">{row.summary.strengths}</p>
                  </div>
                )}

                {row.summary.improvements && (
                  <div>
                    <p className="font-semibold text-orange-600 mb-1">Areas to improve</p>
                    <p className="text-gray-600 leading-relaxed">{row.summary.improvements}</p>
                  </div>
                )}

                {(row.summary.themes?.themes ?? []).length > 0 && (
                  <div>
                    <p className="font-semibold text-gray-600 mb-1">Common themes</p>
                    <div className="flex flex-wrap gap-1">
                      {(row.summary.themes?.themes ?? []).map((t, i) => (
                        <span key={i} className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">{t}</span>
                      ))}
                    </div>
                  </div>
                )}

                <p className="text-gray-300 text-right">
                  Generated {new Date(row.summary.generated_at).toLocaleDateString()}
                </p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
