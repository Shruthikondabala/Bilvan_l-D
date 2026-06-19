"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Link from "next/link";
import { Users, BookOpen, UserCheck, ArrowRight, ClipboardCheck, Settings2 } from "lucide-react";

export default function AdminDashboard() {
  const [stats, setStats] = useState({ trainers: 0, courses_in_review: 0, groups: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get("/admin/trainers").catch(() => ({ data: [] })),
      api.get("/admin/courses").catch(() => ({ data: [] })),
      api.get("/admin/groups").catch(() => ({ data: [] })),
    ]).then(([trainers, courses, groups]) => {
      const inReview = courses.data.filter((c: any) => c.status === "in_review").length;
      setStats({ trainers: trainers.data.length, courses_in_review: inReview, groups: groups.data.length });
      setLoading(false);
    });
  }, []);

  const cards = [
    {
      label: "Trainers",
      value: stats.trainers,
      href: "/admin/trainers",
      icon: UserCheck,
      gradient: "admin-stat-plum",
      light: "bg-blue-50 text-blue-700",
      description: "Active trainers on platform",
    },
    {
      label: "Courses to Review",
      value: stats.courses_in_review,
      href: "/admin/courses",
      icon: BookOpen,
      gradient: "admin-stat-amber",
      light: "bg-amber-50 text-amber-700",
      description: "Awaiting your approval",
    },
    {
      label: "Groups",
      value: stats.groups,
      href: "/admin/groups",
      icon: Users,
      gradient: "admin-stat-teal",
      light: "bg-emerald-50 text-emerald-700",
      description: "Employee groups configured",
    },
  ];

  const quickActions = [
    { label: "Review Courses", href: "/admin/courses", icon: ClipboardCheck, desc: "Approve or request changes" },
    { label: "Manage Trainers", href: "/admin/trainers", icon: UserCheck, desc: "Add or view trainers" },
    { label: "Manage Groups", href: "/admin/groups", icon: Users, desc: "Configure employee groups" },
    { label: "Mandatory Trainings", href: "/admin/mandatory-trainings", icon: Settings2, desc: "Set required trainings" },
  ];

  return (
    <div className="professional-dashboard max-w-6xl">
      {/* Welcome header */}
      <div className="mb-8">
        <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">Admin Dashboard</h1>
        <p className="text-sm text-gray-500 mt-1">Overview of platform activity and pending actions.</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-10">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} href={c.href} className="group block">
              <div className={`dashboard-stat-card ${c.gradient} rounded-2xl p-5 transition-all`}>
                <div className="flex items-start justify-between mb-4">
                  <div className="stat-icon w-10 h-10 rounded-xl flex items-center justify-center">
                    <Icon size={19} />
                  </div>
                  <ArrowRight size={16} className="text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div className="text-2xl font-bold text-[#24384d] mb-0.5">
                  {loading ? "—" : c.value}
                </div>
                <div className="text-sm font-semibold text-[#35495c]">{c.label}</div>
                <div className="text-xs text-[#84909c] mt-1">{c.description}</div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Quick actions */}
      <div className="mb-3">
        <h2 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {quickActions.map((a) => {
            const Icon = a.icon;
            return (
              <Link key={a.label} href={a.href} className="group flex items-center gap-4 bg-white border border-gray-200 rounded-xl px-5 py-4 hover:border-indigo-300 hover:shadow-sm transition-all">
                <div className="w-9 h-9 bg-indigo-50 rounded-xl flex items-center justify-center shrink-0 group-hover:bg-indigo-100 transition">
                  <Icon size={17} className="text-indigo-600" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-gray-800 group-hover:text-indigo-700 transition">{a.label}</div>
                  <div className="text-xs text-gray-400">{a.desc}</div>
                </div>
                <ArrowRight size={14} className="text-gray-300 group-hover:text-indigo-500 ml-auto shrink-0 transition" />
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
