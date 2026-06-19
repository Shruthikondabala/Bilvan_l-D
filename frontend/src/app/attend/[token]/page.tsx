"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";

type PageStatus = "loading" | "success" | "already" | "inactive" | "not_enrolled" | "not_auth" | "error";

export default function AttendPage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const [status, setStatus] = useState<PageStatus>("loading");
  const [googleFormUrl, setGoogleFormUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (!token) return;
    const accessToken = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
    if (!accessToken) {
      setStatus("not_auth");
      return;
    }
    markAttendance(accessToken);
  }, [token]);

  // Auto-redirect to Google Form once attendance is confirmed
  useEffect(() => {
    if ((status === "success" || status === "already") && googleFormUrl) {
      if (countdown <= 0) {
        window.location.href = googleFormUrl;
        return;
      }
      const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [status, googleFormUrl, countdown]);

  const markAttendance = async (accessToken: string) => {
    try {
      const res = await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/employee/attend/${token}`,
        {},
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      setGoogleFormUrl(res.data.google_form_url ?? null);
      setStatus(res.data.status === "already_marked" ? "already" : "success");
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: { detail?: string } } };
      const detail = axiosErr?.response?.data?.detail ?? "";
      const httpStatus = axiosErr?.response?.status;

      if (httpStatus === 401) {
        setStatus("not_auth");
      } else if (detail.toLowerCase().includes("no longer active")) {
        setStatus("inactive");
      } else if (httpStatus === 403) {
        setStatus("not_enrolled");
      } else {
        setErrorMsg(detail || "Something went wrong. Please try again.");
        setStatus("error");
      }
    }
  };

  /* ---- Render helpers ---- */

  if (status === "loading") {
    return (
      <Shell>
        <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-5" />
        <p className="text-gray-500 text-sm">Marking your attendance…</p>
      </Shell>
    );
  }

  if (status === "not_auth") {
    return (
      <Shell>
        <Emoji>🔐</Emoji>
        <Title>Login Required</Title>
        <Body>You need to be logged in to mark your attendance.</Body>
        <PrimaryButton onClick={() => router.push("/auth")}>Go to Login</PrimaryButton>
      </Shell>
    );
  }

  if (status === "inactive") {
    return (
      <Shell>
        <Emoji>⏰</Emoji>
        <Title>Session Ended</Title>
        <Body>This session is no longer active. Attendance cannot be marked.</Body>
      </Shell>
    );
  }

  if (status === "not_enrolled") {
    return (
      <Shell>
        <Emoji>🚫</Emoji>
        <Title>Not Enrolled</Title>
        <Body>You are not enrolled in this course and cannot mark attendance.</Body>
      </Shell>
    );
  }

  if (status === "error") {
    return (
      <Shell>
        <Emoji>❌</Emoji>
        <Title>Error</Title>
        <Body>{errorMsg}</Body>
      </Shell>
    );
  }

  /* success | already */
  return (
    <Shell>
      <div className="text-6xl mb-3">{status === "already" ? "ℹ️" : "✅"}</div>
      <Title>{status === "already" ? "Already Recorded" : "Attendance Marked!"}</Title>
      <Body>
        {status === "already"
          ? "Your attendance is already recorded as present for this session."
          : "You have been successfully marked as present."}
      </Body>

      {googleFormUrl ? (
        <div className="mt-2 flex flex-col gap-2">
          <p className="text-xs text-gray-400">
            Redirecting to attendance form in{" "}
            <span className="font-bold text-blue-600">{countdown}s</span>…
          </p>
          <a
            href={googleFormUrl}
            className="block w-full bg-blue-600 text-white text-center py-2.5 rounded-xl hover:bg-blue-700 font-medium transition-colors"
          >
            Open Form Now →
          </a>
        </div>
      ) : (
        <p className="text-xs text-gray-400 mt-1">No form attached to this session.</p>
      )}
    </Shell>
  );
}

/* ---- Small layout helpers (avoids repeating Tailwind) ---- */

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 max-w-sm w-full text-center space-y-3">
        {children}
      </div>
    </div>
  );
}

function Emoji({ children }: { children: React.ReactNode }) {
  return <div className="text-5xl">{children}</div>;
}

function Title({ children }: { children: React.ReactNode }) {
  return <h1 className="text-xl font-bold text-gray-900">{children}</h1>;
}

function Body({ children }: { children: React.ReactNode }) {
  return <p className="text-gray-500 text-sm">{children}</p>;
}

function PrimaryButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full bg-blue-600 text-white py-2.5 rounded-xl hover:bg-blue-700 font-medium transition-colors"
    >
      {children}
    </button>
  );
}
