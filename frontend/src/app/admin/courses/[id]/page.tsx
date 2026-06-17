"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { CurriculumView } from "@/components/ui/CurriculumView";

interface Course {
  id: string;
  title: string;
  description: string;
  technology: string;
  status: string;
  trainer_name: string;
  trainer_email: string;
  modules: any[];
  review_comments: { id: string; body: string; created_at: string }[];
}

interface Group {
  id: string;
  name: string;
  member_count: number;
}

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  in_review: "bg-yellow-100 text-yellow-700",
  approved: "bg-blue-100 text-blue-700",
  published: "bg-green-100 text-green-700",
};

export default function AdminCourseReviewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [course, setCourse] = useState<Course | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [comment, setComment] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("");
  const [action, setAction] = useState<"idle" | "loading" | "done">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    api.get(`/admin/courses/${id}`).then((r) => {
      setCourse(r.data);
      // Pre-fill comment with AI draft if present
      const aiDraft = r.data.review_comments.find((c: any) => c.body.startsWith("[AI Review Draft]"));
      if (aiDraft) setComment(aiDraft.body.replace("[AI Review Draft]\n", ""));
    }).catch(() => router.push("/admin/courses"));

    api.get("/admin/groups").then((r) => setGroups(r.data)).catch(() => {});
  }, [id]);

  async function handleApprove() {
    setError("");
    setAction("loading");
    try {
      await api.post(`/admin/courses/${id}/review`, { action: "approve" });
      setCourse((prev) => prev ? { ...prev, status: "approved" } : prev);
    } catch {
      setError("Failed to approve. Please try again.");
    } finally {
      setAction("idle");
    }
  }

  async function handleRequestChanges() {
    if (!comment.trim()) { setError("Please add a comment before requesting changes."); return; }
    setError("");
    setAction("loading");
    try {
      await api.post(`/admin/courses/${id}/review`, { action: "request_changes", comment: comment.trim() });
      setCourse((prev) => prev ? { ...prev, status: "draft" } : prev);
    } catch {
      setError("Failed to send feedback. Please try again.");
    } finally {
      setAction("idle");
    }
  }

  async function handleAssign() {
    if (!selectedGroup) { setError("Please select a group."); return; }
    setError("");
    setAction("loading");
    try {
      await api.post(`/admin/courses/${id}/assign`, { group_id: selectedGroup });
      setCourse((prev) => prev ? { ...prev, status: "published" } : prev);
    } catch {
      setError("Failed to assign group. Please try again.");
    } finally {
      setAction("idle");
    }
  }

  if (!course) {
    return <div className="text-gray-400 text-sm p-6">Loading…</div>;
  }

  const isInReview = course.status === "in_review";
  const isApproved = course.status === "approved";
  const isPublished = ["published", "ongoing", "completed"].includes(course.status);

  return (
    <div>
      {/* Header */}
      <button onClick={() => router.push("/admin/courses")} className="text-sm text-gray-400 hover:text-gray-600 mb-4 block">
        ← Course Review Queue
      </button>

      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{course.title}</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {course.technology && <span className="mr-3">{course.technology}</span>}
            <span>Trainer: {course.trainer_name}</span>
          </p>
        </div>
        <span className={`text-xs font-medium px-3 py-1 rounded-full ${STATUS_STYLES[course.status] || "bg-gray-100 text-gray-600"}`}>
          {course.status.replace("_", " ")}
        </span>
      </div>

      {/* Description */}
      {course.description && (
        <p className="text-sm text-gray-600 mb-6 leading-relaxed">{course.description}</p>
      )}

      <div className="flex gap-6 items-start">
        {/* Left — Curriculum */}
        <div className="flex-1 min-w-0">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Curriculum</h2>
          <CurriculumView modules={course.modules} />
        </div>

        {/* Right — Review panel */}
        <div className="w-80 shrink-0 flex flex-col gap-4">

          {/* AI Draft notice */}
          {course.review_comments.some((c) => c.body.startsWith("[AI Review Draft]")) && (
            <div className="bg-purple-50 border border-purple-200 rounded-xl p-3">
              <p className="text-xs font-semibold text-purple-700 mb-1">AI Review Assistant</p>
              <p className="text-xs text-purple-600">
                Pre-filled the comment below based on curriculum coverage analysis. Edit before sending.
              </p>
            </div>
          )}

          {/* Published state */}
          {isPublished && (
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
              <p className="text-green-700 font-semibold text-sm">Course Published</p>
              <p className="text-xs text-green-600 mt-1">Invitations sent to all group members.</p>
            </div>
          )}

          {/* In-review actions */}
          {isInReview && (
            <div className="border border-gray-200 rounded-xl p-4 flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-gray-800">Review</h3>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Comment to trainer</label>
                <textarea
                  rows={5}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Add feedback or notes for the trainer…"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>

              {error && <p className="text-red-500 text-xs">{error}</p>}

              <div className="flex gap-2">
                <button
                  onClick={handleRequestChanges}
                  disabled={action === "loading"}
                  className="flex-1 border border-orange-400 text-orange-600 text-sm py-2 rounded-lg hover:bg-orange-50 disabled:opacity-50 transition"
                >
                  Request Changes
                </button>
                <button
                  onClick={handleApprove}
                  disabled={action === "loading"}
                  className="flex-1 bg-green-600 text-white text-sm py-2 rounded-lg hover:bg-green-700 disabled:opacity-50 transition"
                >
                  {action === "loading" ? "…" : "Approve"}
                </button>
              </div>
            </div>
          )}

          {/* Approved — assign to group */}
          {isApproved && (
            <div className="border border-blue-200 bg-blue-50 rounded-xl p-4 flex flex-col gap-3">
              <div>
                <p className="text-sm font-semibold text-blue-800">Course Approved ✓</p>
                <p className="text-xs text-blue-600 mt-0.5">Now assign it to a group to publish and send invitations.</p>
              </div>

              {groups.length === 0 ? (
                <div className="text-xs text-gray-500">
                  No groups yet.{" "}
                  <button onClick={() => router.push("/admin/groups")} className="text-blue-600 underline">
                    Create a group first →
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Assign to group</label>
                    <select
                      value={selectedGroup}
                      onChange={(e) => setSelectedGroup(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    >
                      <option value="">Select a group…</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} ({g.member_count} members)
                        </option>
                      ))}
                    </select>
                  </div>

                  {error && <p className="text-red-500 text-xs">{error}</p>}

                  <button
                    onClick={handleAssign}
                    disabled={!selectedGroup || action === "loading"}
                    className="w-full bg-blue-600 text-white text-sm py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition"
                  >
                    {action === "loading" ? "Publishing…" : "Publish & Send Invitations"}
                  </button>
                </>
              )}
            </div>
          )}

          {/* Previous comments */}
          {course.review_comments.filter((c) => !c.body.startsWith("[AI Review Draft]")).length > 0 && (
            <div className="border border-gray-200 rounded-xl p-4">
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Previous Comments</h3>
              <div className="flex flex-col gap-2">
                {course.review_comments
                  .filter((c) => !c.body.startsWith("[AI Review Draft]"))
                  .map((c) => (
                    <div key={c.id} className="text-xs text-gray-600 bg-gray-50 rounded-lg p-2 whitespace-pre-wrap">
                      {c.body}
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
