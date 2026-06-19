"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { storeUser, roleHomePath } from "@/lib/auth";

type Tab = "signin" | "signup";

export default function AuthPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("signin");

  // Sign-in state
  const [siEmail, setSiEmail] = useState("");
  const [siLoading, setSiLoading] = useState(false);
  const [siError, setSiError] = useState("");

  // Sign-up state
  const [suName, setSuName] = useState("");
  const [suEmail, setSuEmail] = useState("");
  const [suLoading, setSuLoading] = useState(false);
  const [suError, setSuError] = useState("");

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setSiError("");
    setSiLoading(true);
    try {
      const res = await api.post("/auth/login", { email: siEmail });
      storeUser(res.data);
      router.replace(roleHomePath(res.data.role));
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      if (err?.response?.status === 404) {
        setSiError("No account found. Please sign up.");
      } else if (err?.response?.status === 403) {
        setSiError(detail || "Account deactivated.");
      } else {
        setSiError("Sign in failed. Please try again.");
      }
    } finally {
      setSiLoading(false);
    }
  }

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setSuError("");
    if (!suName.trim()) { setSuError("Please enter your full name."); return; }
    setSuLoading(true);
    try {
      const res = await api.post("/auth/signup", { name: suName.trim(), email: suEmail });
      storeUser(res.data);
      // New user → go to onboarding
      if (res.data.is_new) {
        localStorage.setItem("onboarding_pending", "true");
        router.replace("/onboarding");
      } else {
        router.replace(roleHomePath(res.data.role));
      }
    } catch (err: any) {
      if (err?.response?.status === 409) {
        setSuError("An account with this email already exists.");
      } else {
        setSuError("Sign up failed. Please try again.");
      }
    } finally {
      setSuLoading(false);
    }
  }

  return (
    <div className="auth-shell min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50">
      <div className="w-full max-w-sm">
        {/* Logo / brand */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-600 mb-4">
            <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Bilvantis L&D</h1>
          <p className="text-sm text-gray-500 mt-1">Your learning portal</p>
          <div className="auth-story">
            <h2>Upskill your team.<br /><span>Track every step.</span></h2>
            <p>Your organisation&apos;s central hub for training sessions, assessments, feedback, and attendance — all in one place.</p>
            <ul>
              <li>Register and attend training sessions</li>
              <li>Track attendance and learning progress</li>
              <li>Assessments with instant scoring</li>
              <li>AI-powered feedback summaries</li>
            </ul>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {/* Tabs */}
          <div className="flex border-b border-gray-100">
            {(["signin", "signup"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => { setTab(t); setSiError(""); setSuError(""); }}
                className={`flex-1 py-3.5 text-sm font-medium transition-colors ${
                  tab === t
                    ? "text-blue-600 border-b-2 border-blue-600 bg-blue-50/50"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {t === "signin" ? "Sign In" : "Sign Up"}
              </button>
            ))}
          </div>

          <div className="p-6">
            {tab === "signin" ? (
              <form onSubmit={handleSignIn} className="flex flex-col gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Work email
                  </label>
                  <input
                    type="email"
                    required
                    autoFocus
                    value={siEmail}
                    onChange={(e) => setSiEmail(e.target.value)}
                    placeholder="you@bilvantis.io"
                    className="w-full border border-gray-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                {siError && (
                  <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2.5">
                    <span className="mt-0.5">⚠</span>
                    <span>
                      {siError}
                      {siError.includes("sign up") && (
                        <button
                          type="button"
                          onClick={() => { setTab("signup"); setSuEmail(siEmail); setSiError(""); }}
                          className="ml-1 underline font-medium"
                        >
                          Create account →
                        </button>
                      )}
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={siLoading || !siEmail}
                  className="w-full bg-blue-600 text-white rounded-lg px-4 py-2.5 text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {siLoading ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Signing in…
                    </span>
                  ) : "Sign in"}
                </button>

                <p className="text-xs text-center text-gray-400">
                  New here?{" "}
                  <button
                    type="button"
                    onClick={() => setTab("signup")}
                    className="text-blue-600 underline"
                  >
                    Create an account
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="flex flex-col gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Full name
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={suName}
                    onChange={(e) => setSuName(e.target.value)}
                    placeholder="Jane Smith"
                    className="w-full border border-gray-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    Work email
                  </label>
                  <input
                    type="email"
                    required
                    value={suEmail}
                    onChange={(e) => setSuEmail(e.target.value)}
                    placeholder="you@bilvantis.io"
                    className="w-full border border-gray-300 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                {suError && (
                  <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2.5">
                    <span className="mt-0.5">⚠</span>
                    <span>
                      {suError}
                      {suError.includes("already exists") && (
                        <button
                          type="button"
                          onClick={() => { setTab("signin"); setSiEmail(suEmail); setSuError(""); }}
                          className="ml-1 underline font-medium"
                        >
                          Sign in instead →
                        </button>
                      )}
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={suLoading || !suName || !suEmail}
                  className="w-full bg-blue-600 text-white rounded-lg px-4 py-2.5 text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {suLoading ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Creating account…
                    </span>
                  ) : "Create account"}
                </button>

                <p className="text-xs text-center text-gray-400">
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => setTab("signin")}
                    className="text-blue-600 underline"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            )}
          </div>
        </div>

        <p className="text-xs text-center text-gray-400 mt-4">
          Admins and trainers are provisioned by the organisation.
        </p>
      </div>
    </div>
  );
}
