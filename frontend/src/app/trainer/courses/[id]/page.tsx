"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface Session {
  id: string;
  title: string;
  objectives: string;
  duration_min: number;
  scheduled_at: string | null;
  order: number;
}

interface Module {
  id: string;
  title: string;
  order: number;
  sessions: Session[];
}

interface Course {
  id: string;
  title: string;
  description: string;
  technology: string;
  status: string;
  modules: Module[];
  review_comments: { body: string; created_at: string }[];
}

interface CourseNote {
  id: string;
  title: string;
  original_filename: string;
  url: string;
  uploaded_at: string;
}

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  in_review: "bg-yellow-100 text-yellow-700",
  approved: "bg-blue-100 text-blue-700",
  published: "bg-green-100 text-green-700",
  ongoing: "bg-green-100 text-green-700",
  completed: "bg-purple-100 text-purple-700",
};

export default function CourseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [course, setCourse] = useState<Course | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [notes, setNotes] = useState<CourseNote[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.get(`/trainer/courses/${id}`).then((r) => setCourse(r.data)).catch(() => router.push("/trainer/courses"));
    api.get(`/trainer/courses/${id}/notes`).then((r) => setNotes(r.data)).catch(() => {});
  }, [id]);

  async function handleSubmit() {
    setSubmitting(true);
    try {
      await api.post(`/trainer/courses/${id}/submit`);
      setCourse((prev) => prev ? { ...prev, status: "in_review" } : prev);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleNoteUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      await api.post(`/trainer/courses/${id}/notes`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const list = await api.get(`/trainer/courses/${id}/notes`);
      setNotes(list.data);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleNoteDelete(noteId: string) {
    await api.delete(`/trainer/courses/${id}/notes/${noteId}`);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
  }

  if (!course) {
    return <div className="text-gray-400 text-sm p-6">Loading…</div>;
  }

  const canSubmit = course.status === "draft";
  const hasComments = course.review_comments.length > 0;

  return (
    <div className="max-w-3xl">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <button onClick={() => router.push("/trainer/courses")} className="text-sm text-gray-400 hover:text-gray-600 mb-2 block">
            ← My Courses
          </button>
          <h1 className="text-xl font-bold text-gray-900">{course.title}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{course.technology}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`text-xs font-medium px-3 py-1 rounded-full ${STATUS_STYLES[course.status] || "bg-gray-100 text-gray-600"}`}>
            {course.status.replace("_", " ")}
          </span>
          {canSubmit && course.modules.length > 0 && (
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? "Submitting…" : "Submit for Review"}
            </button>
          )}
        </div>
      </div>

      {/* Admin review comments */}
      {hasComments && (
        <div className="mb-6 border border-orange-300 bg-orange-50 rounded-xl p-4">
          <p className="text-sm font-bold text-orange-700 mb-0.5">
            ⚠ Admin sent this curriculum back for changes
          </p>
          <p className="text-xs text-orange-600 mb-3">
            Please review the feedback below, update the curriculum, and resubmit.
          </p>
          {course.review_comments.map((c, i) => (
            <div key={i} className="text-sm text-orange-800 whitespace-pre-wrap mb-2 last:mb-0 pl-3 border-l-2 border-orange-300">
              {c.body}
            </div>
          ))}
        </div>
      )}

      {/* Description */}
      {course.description && (
        <p className="text-sm text-gray-600 mb-6 leading-relaxed">{course.description}</p>
      )}

      {/* Curriculum */}
      {course.modules.length === 0 ? (
        <div className="border border-dashed border-gray-300 rounded-xl p-8 text-center">
          <p className="text-gray-400 text-sm mb-3">No curriculum yet.</p>
          <button
            onClick={() => router.push("/trainer/courses/new")}
            className="text-blue-600 text-sm underline"
          >
            Build curriculum with AI →
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Curriculum</h2>
          {course.modules.map((mod) => (
            <div key={mod.id} className="border border-gray-200 rounded-xl overflow-hidden">
              <div className="bg-gray-50 border-b border-gray-200 px-4 py-2.5">
                <span className="text-xs text-gray-400 mr-2">Module {mod.order}</span>
                <span className="text-sm font-semibold text-gray-800">{mod.title}</span>
              </div>
              <div className="divide-y divide-gray-100">
                {mod.sessions.map((s) => (
                  <div key={s.id} className="px-4 py-3 flex items-start gap-3">
                    <span className="text-xs text-gray-400 w-4 shrink-0 mt-0.5">S{s.order}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-800">{s.title}</div>
                      {s.objectives && (
                        <div className="text-xs text-gray-500 mt-0.5 truncate">{s.objectives}</div>
                      )}
                    </div>
                    <div className="text-xs text-blue-600 shrink-0">{s.duration_min} min</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Course Notes */}
      <div className="mt-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Course Notes</h2>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {uploading ? "Uploading…" : "+ Upload Note"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleNoteUpload}
          />
        </div>

        {notes.length === 0 ? (
          <div className="border border-dashed border-gray-200 rounded-xl p-6 text-center">
            <p className="text-sm text-gray-400">No notes uploaded yet. Upload files for enrolled employees to access.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {notes.map((note) => (
              <div key={note.id} className="flex items-center justify-between border border-gray-200 rounded-xl px-4 py-3 bg-white">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-lg">📄</span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{note.original_filename}</p>
                    <p className="text-xs text-gray-400">{new Date(note.uploaded_at).toLocaleDateString()}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 ml-4">
                  <a
                    href={note.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-blue-600 hover:underline"
                  >
                    Download
                  </a>
                  <button
                    onClick={() => handleNoteDelete(note.id)}
                    className="text-xs text-red-500 hover:text-red-700"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
