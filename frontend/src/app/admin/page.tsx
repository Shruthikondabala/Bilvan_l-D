"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Link from "next/link";

export default function AdminDashboard() {
  const [stats, setStats] = useState({ trainers: 0, courses_in_review: 0, courses_approved: 0 });

  useEffect(() => {
    Promise.all([
      api.get("/admin/trainers").catch(() => ({ data: [] })),
      api.get("/admin/courses").catch(() => ({ data: [] })),
    ]).then(([trainers, courses]) => {
      const inReview = courses.data.filter((c: any) => c.status === "in_review").length;
      setStats({ trainers: trainers.data.length, courses_in_review: inReview, courses_approved: 0 });
    });
  }, []);

  const cards = [
    { label: "Trainers", value: stats.trainers, href: "/admin/trainers", color: "blue" },
    { label: "Courses to Review", value: stats.courses_in_review, href: "/admin/courses", color: "yellow" },
    { label: "Groups", value: "—", href: "/admin/groups", color: "green" },
  ];

  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Admin Dashboard</h1>
      <div className="grid grid-cols-3 gap-4 mb-8">
        {cards.map((c) => (
          <Link key={c.label} href={c.href}>
            <div className="border border-gray-200 rounded-xl p-5 hover:shadow-sm transition cursor-pointer">
              <div className="text-2xl font-bold text-gray-800 mb-1">{c.value}</div>
              <div className="text-sm text-gray-500">{c.label}</div>
            </div>
          </Link>
        ))}
      </div>
      <div className="text-sm text-gray-500">
        Use the sidebar to manage trainers, review courses, and configure groups.
      </div>
    </div>
  );
}
