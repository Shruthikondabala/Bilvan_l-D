"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface SessionData {
  title: string;
  objectives: string;
  duration_min: number;
  order: number;
}

interface ModuleData {
  title: string;
  order: number;
  sessions: SessionData[];
}

interface CurriculumData {
  timeline_summary: string;
  modules: ModuleData[];
}

function extractCurriculum(text: string): CurriculumData | null {
  try {
    // Try direct parse
    const trimmed = text.trim();
    if (trimmed.startsWith("{")) return JSON.parse(trimmed);
    // Try extracting from code fence
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenceMatch) return JSON.parse(fenceMatch[1].trim());
    // Try finding JSON object inline
    const objMatch = trimmed.match(/\{[\s\S]*"modules"[\s\S]*\}/);
    if (objMatch) return JSON.parse(objMatch[0]);
  } catch {}
  return null;
}

// ── Curriculum outline component ──────────────────────────────────────────────
function CurriculumOutline({
  curriculum,
  onChange,
}: {
  curriculum: CurriculumData;
  onChange: (c: CurriculumData) => void;
}) {
  function updateSessionField(mi: number, si: number, field: keyof SessionData, value: string | number) {
    const mods = curriculum.modules.map((m, mIdx) =>
      mIdx !== mi ? m : {
        ...m,
        sessions: m.sessions.map((s, sIdx) =>
          sIdx !== si ? s : { ...s, [field]: value }
        ),
      }
    );
    onChange({ ...curriculum, modules: mods });
  }

  function updateModuleTitle(mi: number, value: string) {
    const mods = curriculum.modules.map((m, mIdx) =>
      mIdx !== mi ? m : { ...m, title: value }
    );
    onChange({ ...curriculum, modules: mods });
  }

  return (
    <div className="flex flex-col gap-4">
      {curriculum.timeline_summary && (
        <div className="text-xs text-blue-600 bg-blue-50 rounded-lg px-3 py-2">
          {curriculum.timeline_summary}
        </div>
      )}

      {curriculum.modules.map((mod, mi) => (
        <div key={mi} className="border border-gray-200 rounded-lg overflow-hidden">
          {/* Module header */}
          <div className="bg-gray-50 border-b border-gray-200 px-3 py-2 flex items-center gap-2">
            <span className="text-xs font-bold text-gray-400 shrink-0">M{mi + 1}</span>
            <input
              className="flex-1 text-sm font-semibold text-gray-800 bg-white border border-gray-200 rounded px-2 py-1 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              value={mod.title}
              onChange={(e) => updateModuleTitle(mi, e.target.value)}
            />
          </div>

          {/* Sessions */}
          <div className="divide-y divide-gray-100">
            {mod.sessions.map((s, si) => (
              <div key={si} className="px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <span className="text-xs text-gray-400 mt-1 shrink-0">S{si + 1}</span>
                  <div className="flex-1 flex flex-col gap-1.5">
                    <input
                      className="w-full text-sm font-medium text-gray-800 bg-white border border-gray-200 rounded px-2 py-1 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                      value={s.title}
                      onChange={(e) => updateSessionField(mi, si, "title", e.target.value)}
                    />
                    <input
                      className="w-full text-xs text-gray-500 bg-white border border-gray-200 rounded px-2 py-1 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                      value={s.objectives ?? ""}
                      onChange={(e) => updateSessionField(mi, si, "objectives", e.target.value)}
                      placeholder="Objectives…"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        className="w-16 text-xs text-blue-600 bg-white border border-gray-200 rounded px-2 py-1 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                        value={s.duration_min ?? 0}
                        onChange={(e) => updateSessionField(mi, si, "duration_min", parseInt(e.target.value) || 0)}
                      />
                      <span className="text-xs text-gray-400">min</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function NewCoursePage() {
  const router = useRouter();
  const [step, setStep] = useState<"details" | "curriculum">("details");
  const [courseId, setCourseId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [technology, setTechnology] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [curriculum, setCurriculum] = useState<CurriculumData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Debounced auto-save — uses a ref so typing never triggers extra re-renders
  const scheduleSave = useCallback((c: CurriculumData, id: string) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveStatus("saving");
    saveTimerRef.current = setTimeout(async () => {
      try {
        await api.post(`/trainer/courses/${id}/curriculum/save`, { modules: c.modules });
        setSaveStatus("saved");
      } catch {
        setSaveStatus("idle");
      }
    }, 800);
  }, []);

  async function handleCreateCourse() {
    const res = await api.post("/trainer/courses", { title, description, technology });
    const id = res.data.id;
    setCourseId(id);
    setStep("curriculum");
    const first: ChatMessage = {
      role: "user",
      content: `I want to build a course titled "${title}". ${description}`,
    };
    setMessages([first]);
    await sendToAgent([first], id);
  }

  async function sendToAgent(conversation: ChatMessage[], cid?: string) {
    setLoading(true);
    try {
      const res = await api.post(`/trainer/courses/${cid || courseId}/curriculum/chat`, { conversation });
      const reply = res.data.message as string;
      const parsed = extractCurriculum(reply);

      const assistantMsg: ChatMessage = {
        role: "assistant",
        content: parsed ? "Here's your generated curriculum! You can edit any field on the right before submitting." : reply,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (parsed) {
        setCurriculum(parsed);
        const id = cid || courseId;
        if (id) scheduleSave(parsed, id);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleSend() {
    if (!input.trim() || loading) return;
    const userMsg: ChatMessage = { role: "user", content: input };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    await sendToAgent(updated);
  }

  async function handleRegenerate() {
    setCurriculum(null);
    const reset: ChatMessage[] = [
      { role: "user", content: `I want to build a course titled "${title}". ${description}` },
    ];
    setMessages(reset);
    await sendToAgent(reset);
  }

  async function handleSubmit() {
    if (!curriculum || !courseId) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await api.post(`/trainer/courses/${courseId}/curriculum/save`, { modules: curriculum.modules });
      await api.post(`/trainer/courses/${courseId}/submit`);
      router.push("/trainer/courses");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setSubmitError(msg || "Submission failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // ── Step 1: Course details ─────────────────────────────────────────────────
  if (step === "details") {
    return (
      <div className="max-w-lg">
        <div className="flex items-center gap-3 mb-6">
          <button onClick={() => router.back()} className="text-gray-400 hover:text-gray-600 text-sm">← Back</button>
          <h1 className="text-xl font-bold">New Course</h1>
        </div>

        <div className="flex flex-col gap-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Course Title</label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. React Fundamentals"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What will this course cover? Who is it for? The AI will use this to start building the curriculum."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Technology / Category</label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={technology}
              onChange={(e) => setTechnology(e.target.value)}
              placeholder="e.g. React, Python, AWS, Data Science"
            />
          </div>

          <button
            onClick={handleCreateCourse}
            disabled={!title.trim() || !description.trim()}
            className="bg-blue-600 text-white px-4 py-2.5 rounded-lg text-sm font-medium disabled:opacity-40 hover:bg-blue-700 transition"
          >
            Continue to Curriculum Builder →
          </button>
        </div>
      </div>
    );
  }

  // ── Step 2: Curriculum builder ─────────────────────────────────────────────
  return (
    <div className="flex flex-col h-[calc(100vh-6rem)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 shrink-0">
        <div>
          <h1 className="text-lg font-bold text-gray-900">{title}</h1>
          <p className="text-xs text-gray-400">
            {technology}
            {saveStatus === "saving" && <span className="ml-2 text-gray-400 italic">Saving…</span>}
            {saveStatus === "saved" && <span className="ml-2 text-green-500">✓ Saved</span>}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex gap-2">
            <button
              onClick={handleRegenerate}
              disabled={loading}
              className="border border-gray-300 text-gray-600 text-sm px-4 py-2 rounded-lg hover:bg-gray-50 disabled:opacity-40"
            >
              Regenerate
            </button>
            <button
              onClick={handleSubmit}
              disabled={!curriculum || submitting}
              className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-40"
            >
              {submitting ? "Submitting…" : "Submit for Review"}
            </button>
          </div>
          {submitError && (
            <p className="text-xs text-red-600">{submitError}</p>
          )}
        </div>
      </div>

      <div className="flex gap-4 flex-1 min-h-0">
        {/* Left: AI Chat */}
        <div className="flex flex-col w-[45%] border border-gray-200 rounded-xl overflow-hidden">
          <div className="bg-purple-50 border-b border-gray-200 px-4 py-2.5 flex items-center gap-2 shrink-0">
            <span className="w-2 h-2 rounded-full bg-purple-400"></span>
            <span className="text-sm font-semibold text-purple-800">AI Curriculum Agent</span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-blue-600 text-white rounded-br-sm"
                      : "bg-gray-100 text-gray-800 rounded-bl-sm"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-gray-100 rounded-2xl rounded-bl-sm px-4 py-2.5">
                  <span className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:0ms]"></span>
                    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:150ms]"></span>
                    <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:300ms]"></span>
                  </span>
                </div>
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          <div className="border-t border-gray-200 p-3 flex gap-2 shrink-0">
            <input
              className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
              placeholder="Answer the agent's question…"
              disabled={loading || !!curriculum}
            />
            <button
              onClick={handleSend}
              disabled={loading || !input.trim() || !!curriculum}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-40"
            >
              Send
            </button>
          </div>
        </div>

        {/* Right: Generated Curriculum */}
        <div className="flex flex-col flex-1 border border-gray-200 rounded-xl overflow-hidden">
          <div className="bg-blue-50 border-b border-gray-200 px-4 py-2.5 flex items-center gap-2 shrink-0">
            <span className="w-2 h-2 rounded-full bg-blue-400"></span>
            <span className="text-sm font-semibold text-blue-800">Generated Curriculum</span>
            {curriculum && (
              <span className="ml-auto text-xs text-blue-500">Click any field to edit</span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {curriculum ? (
              <CurriculumOutline
                curriculum={curriculum}
                onChange={(c) => {
                  setCurriculum(c);
                  if (courseId) scheduleSave(c, courseId);
                }}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-gray-400">
                <svg width="40" height="40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} className="opacity-30">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-3-3v6M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-sm">Answer the agent's questions to generate the curriculum.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
