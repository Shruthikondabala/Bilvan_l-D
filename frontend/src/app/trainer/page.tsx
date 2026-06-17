"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Link from "next/link";

export default function TrainerDashboard() {
  const [courses, setCourses] = useState<any[]>([]);

  useEffect(() => {
    api.get("/trainer/courses").then((r) => setCourses(r.data)).catch(() => {});
  }, []);

  const draft = courses.filter((c) => c.status === "draft").length;
  const inReview = courses.filter((c) => c.status === "in_review").length;
  const published = courses.filter((c) => ["published", "ongoing", "completed"].includes(c.status)).length;

  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Trainer Dashboard</h1>
      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="border border-gray-200 rounded-xl p-5">
          <div className="text-2xl font-bold text-gray-800 mb-1">{draft}</div>
          <div className="text-sm text-gray-500">Drafts</div>
        </div>
        <div className="border border-yellow-200 rounded-xl p-5">
          <div className="text-2xl font-bold text-yellow-600 mb-1">{inReview}</div>
          <div className="text-sm text-gray-500">In Review</div>
        </div>
        <div className="border border-green-200 rounded-xl p-5">
          <div className="text-2xl font-bold text-green-600 mb-1">{published}</div>
          <div className="text-sm text-gray-500">Published</div>
        </div>
      </div>
      <Link
        href="/trainer/courses/new"
        className="inline-block bg-blue-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-blue-700"
      >
        + Create New Course
      </Link>
    </div>
  );
}
