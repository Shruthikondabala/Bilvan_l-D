"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface Course {
  id: string;
  title: string;
  technology: string;
  status: string;
  has_review_comments: boolean;
}

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  in_review: "bg-yellow-100 text-yellow-700",
  approved: "bg-blue-100 text-blue-700",
  published: "bg-green-100 text-green-700",
  ongoing: "bg-green-100 text-green-700",
  completed: "bg-purple-100 text-purple-700",
};

export default function MyCoursesPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);

  useEffect(() => {
    api.get("/trainer/courses").then((r) => setCourses(r.data)).catch(() => {});
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold">My Courses</h1>
        <button
          onClick={() => router.push("/trainer/courses/new")}
          className="bg-blue-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-blue-700"
        >
          + Create Course
        </button>
      </div>

      {courses.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="mb-4">No courses yet.</p>
          <button
            onClick={() => router.push("/trainer/courses/new")}
            className="text-blue-600 underline text-sm"
          >
            Create your first course →
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {courses.map((c) => (
            <div
              key={c.id}
              onClick={() => router.push(`/trainer/courses/${c.id}`)}
              className="border border-gray-200 rounded-xl px-5 py-4 flex items-center justify-between hover:shadow-sm cursor-pointer transition"
            >
              <div>
                <div className="font-medium text-gray-900">{c.title}</div>
                <div className="text-sm text-gray-400 mt-0.5">{c.technology}</div>
              </div>
              {c.status === "draft" && c.has_review_comments ? (
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-orange-100 text-orange-700">
                  Changes Requested
                </span>
              ) : (
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${STATUS_STYLES[c.status] || "bg-gray-100 text-gray-600"}`}>
                  {c.status.replace("_", " ")}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
