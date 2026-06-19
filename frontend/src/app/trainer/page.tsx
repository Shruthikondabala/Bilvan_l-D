"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Link from "next/link";
import { FileText, Clock, CheckCircle, AlertTriangle, PlusCircle, BookOpen, ArrowRight } from "lucide-react";

export default function TrainerDashboard() {
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/trainer/courses").then((r) => {
      setCourses(r.data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const draft = courses.filter((c) => c.status === "draft" && !c.has_review_comments).length;
  const changesRequested = courses.filter((c) => c.status === "draft" && c.has_review_comments).length;
  const inReview = courses.filter((c) => c.status === "in_review").length;
  const published = courses.filter((c) => ["published", "ongoing", "completed"].includes(c.status)).length;

  const cards = [
    {
      label: "Drafts",
      value: draft,
      icon: FileText,
      gradient: "trainer-stat-slate",
      desc: "Not yet submitted",
    },
    {
      label: "Changes Requested",
      value: changesRequested,
      icon: AlertTriangle,
      gradient: "trainer-stat-amber",
      desc: "Admin sent back for edits",
    },
    {
      label: "In Review",
      value: inReview,
      icon: Clock,
      gradient: "trainer-stat-plum",
      desc: "Awaiting admin approval",
    },
    {
      label: "Published",
      value: published,
      icon: CheckCircle,
      gradient: "trainer-stat-teal",
      desc: "Live / ongoing / completed",
    },
  ];

  const recentCourses = courses.slice(0, 5);

  return (
    <div className="professional-dashboard max-w-6xl">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">Trainer Dashboard</h1>
        <p className="text-sm text-gray-500 mt-1">Track your courses and keep your curriculum up to date.</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} href="/trainer/courses" className="group block">
              <div className={`dashboard-stat-card ${c.gradient} rounded-2xl p-5 transition-all`}>
                <div className="stat-icon w-9 h-9 rounded-xl flex items-center justify-center mb-4">
                  <Icon size={18} />
                </div>
                <div className="text-2xl font-bold text-[#24384d] mb-0.5">
                  {loading ? "—" : c.value}
                </div>
                <div className="text-sm font-semibold text-[#35495c]">{c.label}</div>
                <div className="text-xs text-[#84909c] mt-1">{c.desc}</div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* CTA row */}
      <div className="flex flex-wrap gap-3 mb-10">
        <Link
          href="/trainer/courses/new"
          className="inline-flex items-center gap-2 bg-violet-600 text-white text-sm font-bold px-5 py-2.5 rounded-xl hover:bg-violet-700 shadow-sm hover:shadow-md transition-all"
        >
          <PlusCircle size={15} />
          Create New Course
        </Link>
        <Link
          href="/trainer/courses"
          className="inline-flex items-center gap-2 bg-white border border-gray-200 text-gray-700 text-sm font-bold px-5 py-2.5 rounded-xl hover:border-violet-300 hover:text-violet-700 shadow-sm transition-all"
        >
          <BookOpen size={15} />
          My Courses
        </Link>
      </div>

      {/* Recent courses */}
      {recentCourses.length > 0 && (
        <div>
          <h2 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-4">Recent Courses</h2>
          <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100 overflow-hidden shadow-sm">
            {recentCourses.map((c) => (
              <Link key={c.id} href={`/trainer/courses/${c.id}`} className="group flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50 transition">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-gray-800 truncate group-hover:text-violet-700 transition">{c.title}</div>
                  <div className="text-xs text-gray-400">{c.technology}</div>
                </div>
                {c.has_review_comments ? (
                  <span className="text-xs font-bold bg-orange-100 text-orange-700 px-2.5 py-0.5 rounded-full">Changes Requested</span>
                ) : (
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    c.status === "draft" ? "bg-gray-100 text-gray-600" :
                    c.status === "in_review" ? "bg-blue-100 text-blue-700" :
                    c.status === "approved" ? "bg-purple-100 text-purple-700" :
                    "bg-emerald-100 text-emerald-700"
                  }`}>{c.status.replace("_", " ")}</span>
                )}
                <ArrowRight size={14} className="text-gray-300 group-hover:text-violet-500 shrink-0 transition" />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
