"use client";

import { useState, useEffect, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "@/lib/api";

interface Employee {
  id: string;
  name: string;
  email: string;
}

interface SessionItem {
  id: string;
  title: string;
  order: number;
  is_active: boolean;
  qr_token: string | null;
  google_form_url: string | null;
  present_count: number;
  absent_count: number;
  enrolled_count: number;
}

interface ModuleItem {
  id: string;
  title: string;
  order: number;
  sessions: SessionItem[];
}

interface CourseItem {
  id: string;
  title: string;
  technology: string | null;
  status: string;
  modules: ModuleItem[];
}

interface AttendanceDetail {
  session: { id: string; title: string; is_active: boolean };
  present: Employee[];
  absent: Employee[];
}

const STATUS_COLORS: Record<string, string> = {
  ongoing: "bg-green-100 text-green-700",
  published: "bg-blue-100 text-blue-700",
  completed: "bg-gray-100 text-gray-600",
  draft: "bg-yellow-100 text-yellow-700",
  in_review: "bg-orange-100 text-orange-700",
  approved: "bg-teal-100 text-teal-700",
};

function getSessionStatus(session: SessionItem): "not_started" | "active" | "completed" {
  if (session.is_active) return "active";
  if (session.qr_token) return "completed";
  return "not_started";
}

function canStartSession(course: CourseItem, sessionId: string): boolean {
  const allSessions: SessionItem[] = [];
  const sortedModules = [...course.modules].sort((a, b) => a.order - b.order);
  for (const mod of sortedModules) {
    allSessions.push(...[...mod.sessions].sort((a, b) => a.order - b.order));
  }
  const idx = allSessions.findIndex((s) => s.id === sessionId);
  if (idx === -1) return false;
  if (allSessions.some((s) => s.is_active && s.id !== sessionId)) return false;
  for (let i = 0; i < idx; i++) {
    if (getSessionStatus(allSessions[i]) !== "completed") return false;
  }
  return true;
}

interface TranscriptResult {
  question_count: number;
  time_limit_min: number;
  available_until: string;
}

export default function AttendancePage() {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedCourses, setExpandedCourses] = useState<Set<string>>(new Set());
  const [startingSession, setStartingSession] = useState<string | null>(null);
  const [googleFormInput, setGoogleFormInput] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [qrOrigin, setQrOrigin] = useState("");
  const [modal, setModal] = useState<{ type: "present" | "absent"; data: AttendanceDetail } | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [transcriptFiles, setTranscriptFiles] = useState<Record<string, File | null>>({});
  const [uploadingTranscript, setUploadingTranscript] = useState<string | null>(null);
  const [transcriptResults, setTranscriptResults] = useState<Record<string, TranscriptResult>>({});
  const [transcriptErrors, setTranscriptErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setQrOrigin(window.location.origin);
    loadAttendance();
  }, []);

  const loadAttendance = useCallback(async () => {
    try {
      const res = await api.get("/trainer/attendance");
      setCourses(res.data);
    } catch {
      // handled by api interceptor
    } finally {
      setLoading(false);
    }
  }, []);

  const toggleCourse = (id: string) => {
    setExpandedCourses((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleStartSession = async (sessionId: string) => {
    setActionLoading(sessionId);
    try {
      await api.post(`/trainer/sessions/${sessionId}/start`, {
        google_form_url: googleFormInput.trim() || null,
      });
      setStartingSession(null);
      setGoogleFormInput("");
      await loadAttendance();
    } catch {
      // handled by api interceptor
    } finally {
      setActionLoading(null);
    }
  };

  const handleEndSession = async (sessionId: string) => {
    setActionLoading(sessionId);
    try {
      await api.post(`/trainer/sessions/${sessionId}/end`);
      await loadAttendance();
    } catch {
      // handled by api interceptor
    } finally {
      setActionLoading(null);
    }
  };

  const openModal = async (sessionId: string, type: "present" | "absent") => {
    setModalLoading(true);
    setModal(null);
    try {
      const res = await api.get(`/trainer/sessions/${sessionId}/attendance`);
      setModal({ type, data: res.data });
    } catch {
      // handled by api interceptor
    } finally {
      setModalLoading(false);
    }
  };

  const handleTranscriptFileChange = (sessionId: string, file: File | null) => {
    setTranscriptFiles((prev) => ({ ...prev, [sessionId]: file }));
    setTranscriptErrors((prev) => ({ ...prev, [sessionId]: "" }));
    setTranscriptResults((prev) => {
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
  };

  const handleUploadTranscript = async (sessionId: string) => {
    const file = transcriptFiles[sessionId];
    if (!file) return;
    setUploadingTranscript(sessionId);
    setTranscriptErrors((prev) => ({ ...prev, [sessionId]: "" }));
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await api.post(`/trainer/sessions/${sessionId}/transcript`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setTranscriptResults((prev) => ({ ...prev, [sessionId]: res.data }));
      setTranscriptFiles((prev) => ({ ...prev, [sessionId]: null }));
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setTranscriptErrors((prev) => ({
        ...prev,
        [sessionId]: msg || "Upload failed. Please try again.",
      }));
    } finally {
      setUploadingTranscript(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-gray-400">
        Loading attendance...
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Attendance</h1>

      {courses.length === 0 && (
        <div className="text-center py-16 text-gray-400">No courses found.</div>
      )}

      <div className="space-y-4">
        {courses.map((course) => (
          <div key={course.id} className="border border-gray-200 rounded-xl overflow-hidden shadow-sm">
            {/* Course header */}
            <button
              className="w-full flex items-center justify-between px-5 py-4 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
              onClick={() => toggleCourse(course.id)}
            >
              <div className="flex items-center gap-3 flex-wrap">
                <span className="font-semibold text-gray-900">{course.title}</span>
                {course.technology && (
                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                    {course.technology}
                  </span>
                )}
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${
                    STATUS_COLORS[course.status] ?? "bg-gray-100 text-gray-600"
                  }`}
                >
                  {course.status}
                </span>
              </div>
              <span className="text-gray-400 text-sm ml-4">
                {expandedCourses.has(course.id) ? "▲" : "▼"}
              </span>
            </button>

            {/* Modules & Sessions */}
            {expandedCourses.has(course.id) && (
              <div className="px-5 py-4 space-y-6 bg-white">
                {course.modules.length === 0 && (
                  <p className="text-sm text-gray-400">No modules in this course yet.</p>
                )}

                {course.modules.map((mod) => (
                  <div key={mod.id}>
                    <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-3">
                      Module {mod.order + 1}: {mod.title}
                    </h3>

                    <div className="space-y-3">
                      {mod.sessions.map((session) => (
                        <div
                          key={session.id}
                          className={`rounded-lg border p-4 ${
                            session.is_active
                              ? "border-green-300 bg-green-50"
                              : "border-gray-200 bg-white"
                          }`}
                        >
                          {/* Session top row */}
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <span className="font-medium text-gray-900">{session.title}</span>
                                {session.is_active && (
                                  <span className="text-xs bg-green-500 text-white px-2 py-0.5 rounded-full animate-pulse">
                                    LIVE
                                  </span>
                                )}
                              </div>

                              {/* Present / Absent hyperlinks */}
                              <div className="flex items-center gap-3 text-sm flex-wrap">
                                <button
                                  className="text-green-600 hover:text-green-800 underline underline-offset-2 font-medium"
                                  onClick={() => openModal(session.id, "present")}
                                >
                                  Present ({session.present_count})
                                </button>
                                <span className="text-gray-300">|</span>
                                <button
                                  className="text-red-500 hover:text-red-700 underline underline-offset-2 font-medium"
                                  onClick={() => openModal(session.id, "absent")}
                                >
                                  Absent ({session.absent_count})
                                </button>
                                <span className="text-gray-400 text-xs">
                                  / {session.enrolled_count} enrolled
                                </span>
                              </div>
                            </div>

                            {/* Action button */}
                            <div className="flex-shrink-0">
                              {getSessionStatus(session) === "active" ? (
                                <button
                                  className="text-sm bg-red-600 text-white px-4 py-1.5 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                                  onClick={() => handleEndSession(session.id)}
                                  disabled={actionLoading === session.id}
                                >
                                  {actionLoading === session.id ? "Ending…" : "End Session"}
                                </button>
                              ) : getSessionStatus(session) === "completed" ? (
                                <span className="text-xs text-gray-400 px-2 py-1.5">Completed</span>
                              ) : startingSession === session.id ? (
                                <div className="flex flex-col gap-2">
                                  <input
                                    type="url"
                                    placeholder="Google Form URL (optional)"
                                    value={googleFormInput}
                                    onChange={(e) => setGoogleFormInput(e.target.value)}
                                    className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 w-72 focus:outline-none focus:ring-2 focus:ring-blue-400"
                                  />
                                  <div className="flex gap-2">
                                    <button
                                      className="flex-1 text-sm bg-green-600 text-white px-3 py-1.5 rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
                                      onClick={() => handleStartSession(session.id)}
                                      disabled={actionLoading === session.id}
                                    >
                                      {actionLoading === session.id ? "Starting…" : "Start"}
                                    </button>
                                    <button
                                      className="text-sm border border-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-50 transition-colors"
                                      onClick={() => {
                                        setStartingSession(null);
                                        setGoogleFormInput("");
                                      }}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (() => {
                                const startable = canStartSession(course, session.id);
                                return (
                                  <button
                                    className={`text-sm px-4 py-1.5 rounded-lg transition-colors ${
                                      startable
                                        ? "bg-blue-600 text-white hover:bg-blue-700"
                                        : "bg-gray-100 text-gray-400 cursor-not-allowed"
                                    }`}
                                    onClick={() => startable && setStartingSession(session.id)}
                                    title={!startable ? "Complete previous sessions first" : undefined}
                                  >
                                    Start Session
                                  </button>
                                );
                              })()}
                            </div>
                          </div>

                          {/* QR Code + info + transcript upload */}
                          {session.is_active && session.qr_token && qrOrigin && (
                            <>
                            <div className="mt-4 flex items-start gap-6 pt-4 border-t border-green-200">
                              <div className="flex flex-col items-center flex-shrink-0">
                                <div className="p-2 bg-white rounded-lg shadow-sm border border-green-200">
                                  <QRCodeSVG
                                    value={`${qrOrigin}/attend/${session.qr_token}`}
                                    size={152}
                                    bgColor="#ffffff"
                                    fgColor="#111827"
                                    level="M"
                                  />
                                </div>
                                <p className="text-xs text-gray-500 mt-2 text-center max-w-[9rem]">
                                  Scan to mark attendance
                                </p>
                              </div>

                              <div className="flex-1 text-sm space-y-3">
                                <div>
                                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                                    Attendance URL
                                  </p>
                                  <p className="font-mono text-xs bg-white border border-gray-200 p-2 rounded-lg break-all text-gray-700">
                                    {qrOrigin}/attend/{session.qr_token}
                                  </p>
                                </div>

                                {session.google_form_url && (
                                  <div>
                                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
                                      Google Form
                                    </p>
                                    <a
                                      href={session.google_form_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-blue-600 hover:text-blue-800 underline text-xs break-all"
                                    >
                                      {session.google_form_url}
                                    </a>
                                  </div>
                                )}

                                <p className="text-xs text-gray-400">
                                  Share this QR code or URL with attendees. Anyone who scans it will
                                  be redirected to the form and marked as present.
                                </p>
                              </div>
                            </div>

                            {/* Transcript upload */}
                            <div className="mt-4 pt-4 border-t border-green-200">
                              <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1">
                                Upload Session Transcript
                              </p>
                              <p className="text-xs text-gray-400 mb-3">
                                Upload the session recording transcript (.vtt or .docx) and the AI will
                                generate a personalised MCQ assessment for attendees (available 24 hours).
                              </p>
                              {transcriptResults[session.id] ? (
                                <div className="text-xs text-green-700 bg-green-100 rounded-lg px-3 py-2 flex items-center gap-2">
                                  <span>✓</span>
                                  <span>
                                    Assessment created — {transcriptResults[session.id].question_count} questions ·{" "}
                                    {transcriptResults[session.id].time_limit_min} min limit · available for 24 h
                                  </span>
                                </div>
                              ) : (
                                <div className="flex items-center gap-3 flex-wrap">
                                  <input
                                    type="file"
                                    accept=".vtt,.docx"
                                    key={transcriptFiles[session.id] ? "has-file" : "empty"}
                                    onChange={(e) =>
                                      handleTranscriptFileChange(session.id, e.target.files?.[0] ?? null)
                                    }
                                    className="text-xs text-gray-600 file:text-xs file:bg-purple-50 file:text-purple-700 file:border-0 file:rounded file:px-2 file:py-1 file:mr-2 cursor-pointer"
                                  />
                                  {transcriptFiles[session.id] && (
                                    <button
                                      onClick={() => handleUploadTranscript(session.id)}
                                      disabled={uploadingTranscript === session.id}
                                      className="text-xs bg-purple-600 text-white px-3 py-1.5 rounded-lg hover:bg-purple-700 disabled:opacity-50 transition-colors"
                                    >
                                      {uploadingTranscript === session.id
                                        ? "Generating assessment…"
                                        : "Generate Assessment"}
                                    </button>
                                  )}
                                </div>
                              )}
                              {transcriptErrors[session.id] && (
                                <p className="mt-2 text-xs text-red-600">{transcriptErrors[session.id]}</p>
                              )}
                            </div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Attendance Detail Modal */}
      {(modal || modalLoading) && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={(e) => e.target === e.currentTarget && setModal(null)}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[80vh] flex flex-col">
            {modalLoading ? (
              <div className="flex items-center justify-center py-16 text-gray-400">
                Loading…
              </div>
            ) : modal ? (
              <>
                <div className="flex items-center justify-between px-5 py-4 border-b">
                  <h2 className="text-base font-semibold text-gray-900">
                    {modal.type === "present" ? (
                      <span className="text-green-700">Present</span>
                    ) : (
                      <span className="text-red-600">Absent</span>
                    )}
                    {" — "}
                    <span className="text-gray-600 font-normal">{modal.data.session.title}</span>
                  </h2>
                  <button
                    className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
                    onClick={() => setModal(null)}
                  >
                    ×
                  </button>
                </div>

                <div className="overflow-y-auto flex-1 px-5 py-4">
                  {(() => {
                    const list =
                      modal.type === "present" ? modal.data.present : modal.data.absent;
                    if (list.length === 0) {
                      return (
                        <p className="text-center text-gray-400 py-10 text-sm">
                          No employees {modal.type === "present" ? "present" : "absent"} yet.
                        </p>
                      );
                    }
                    return (
                      <ul className="space-y-3">
                        {list.map((emp) => (
                          <li key={emp.id} className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0 ${
                                modal.type === "present" ? "bg-green-500" : "bg-red-400"
                              }`}
                            >
                              {emp.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="text-sm font-medium text-gray-900">{emp.name}</p>
                              <p className="text-xs text-gray-500">{emp.email}</p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    );
                  })()}
                </div>

                <div className="px-5 py-3 border-t text-xs text-gray-400 text-right">
                  {modal.type === "present"
                    ? `${modal.data.present.length} present`
                    : `${modal.data.absent.length} absent`}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
