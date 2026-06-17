"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getStoredUser } from "@/lib/auth";

const STEPS = [
  {
    id: "welcome",
    icon: (
      <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center">
        <svg className="w-10 h-10 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.182 15.182a4.5 4.5 0 01-6.364 0M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.75 9.75c0 .414-.168.75-.375.75S9 10.164 9 9.75 9.168 9 9.375 9s.375.336.375.75zm-.375 0h.008v.015h-.008V9.75zm5.625 0c0 .414-.168.75-.375.75s-.375-.336-.375-.75.168-.75.375-.75.375.336.375.75zm-.375 0h.008v.015h-.008V9.75z" />
        </svg>
      </div>
    ),
    heading: (name: string) => `Welcome, ${name.split(" ")[0]}!`,
    body: "You've joined the Bilvantis Learning & Development portal. This is your personal space to grow, track progress, and build new skills.",
    cta: "Let's take a quick tour →",
  },
  {
    id: "features",
    icon: (
      <div className="w-20 h-20 bg-purple-100 rounded-full flex items-center justify-center">
        <svg className="w-10 h-10 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
        </svg>
      </div>
    ),
    heading: () => "Everything in one place",
    body: "",
    features: [
      {
        icon: "📚",
        title: "My Trainings",
        desc: "View and track all courses assigned to you by your team.",
      },
      {
        icon: "📝",
        title: "Notes",
        desc: "Upload your study notes and let AI generate a clean, structured version.",
      },
      {
        icon: "✅",
        title: "Assessments",
        desc: "Take knowledge checks after each course and see your scores instantly.",
      },
      {
        icon: "⭐",
        title: "Feedback",
        desc: "Share what you thought — your input shapes future training content.",
      },
    ],
    cta: "Got it →",
  },
  {
    id: "howit",
    icon: (
      <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center">
        <svg className="w-10 h-10 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
    ),
    heading: () => "How it works",
    body: "",
    steps: [
      { num: "1", text: "Admin enrolls you in a course" },
      { num: "2", text: "You study the curriculum at your own pace" },
      { num: "3", text: "Take the assessment to test your knowledge" },
      { num: "4", text: "Submit feedback to help improve future courses" },
    ],
    cta: "Go to my dashboard",
  },
] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("there");

  useEffect(() => {
    const user = getStoredUser();
    if (!user) { router.replace("/auth"); return; }
    if (user.role !== "employee") { router.replace("/auth"); return; }
    setName(user.name || "there");
    // If somehow landed here without pending flag, still allow going through
  }, [router]);

  function advance() {
    if (step < STEPS.length - 1) {
      setStep((s) => s + 1);
    } else {
      localStorage.removeItem("onboarding_pending");
      router.replace("/employee");
    }
  }

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Progress dots */}
        <div className="flex justify-center gap-2 mb-8">
          {STEPS.map((_, i) => (
            <div
              key={i}
              className={`rounded-full transition-all duration-300 ${
                i === step
                  ? "w-6 h-2 bg-blue-600"
                  : i < step
                  ? "w-2 h-2 bg-blue-300"
                  : "w-2 h-2 bg-gray-200"
              }`}
            />
          ))}
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
          {/* Icon */}
          <div className="flex justify-center mb-6">{current.icon}</div>

          {/* Heading */}
          <h2 className="text-xl font-bold text-gray-900 text-center mb-3">
            {current.heading(name)}
          </h2>

          {/* Body */}
          {current.body && (
            <p className="text-gray-500 text-sm text-center leading-relaxed mb-6">
              {current.body}
            </p>
          )}

          {/* Features grid (step 2) */}
          {"features" in current && (
            <div className="grid grid-cols-2 gap-3 mb-6">
              {current.features.map((f) => (
                <div
                  key={f.title}
                  className="bg-gray-50 rounded-xl p-3 flex flex-col gap-1"
                >
                  <span className="text-xl">{f.icon}</span>
                  <p className="text-xs font-semibold text-gray-800">{f.title}</p>
                  <p className="text-xs text-gray-500 leading-snug">{f.desc}</p>
                </div>
              ))}
            </div>
          )}

          {/* How it works steps (step 3) */}
          {"steps" in current && (
            <div className="flex flex-col gap-3 mb-6">
              {current.steps.map((s, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {s.num}
                  </div>
                  <p className="text-sm text-gray-700">{s.text}</p>
                </div>
              ))}
            </div>
          )}

          {/* CTA button */}
          <button
            onClick={advance}
            className={`w-full py-3 rounded-xl text-sm font-semibold transition-colors ${
              isLast
                ? "bg-green-600 text-white hover:bg-green-700"
                : "bg-blue-600 text-white hover:bg-blue-700"
            }`}
          >
            {current.cta}
          </button>

          {/* Skip (not on last step) */}
          {!isLast && (
            <button
              onClick={() => {
                localStorage.removeItem("onboarding_pending");
                router.replace("/employee");
              }}
              className="w-full mt-3 py-2 text-xs text-gray-400 hover:text-gray-600"
            >
              Skip tour
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
