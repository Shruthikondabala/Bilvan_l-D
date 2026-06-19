"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

interface Note {
  id: string;
  filename: string | null;
  technology: string | null;
  folder: string | null;
  source_url: string | null;
  generated_doc_url: string | null;
  content_md: string | null;
  status: string;
  created_at: string;
}

const STATUS_LABEL: Record<string, string> = {
  processing: "Enhancing…",
  ready: "Ready",
  failed: "Failed",
};

const STATUS_STYLE: Record<string, string> = {
  processing: "bg-yellow-100 text-yellow-700",
  ready: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-600",
};

// ── Minimal markdown renderer ─────────────────────────────────────────────────

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**"))
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`"))
      return (
        <code key={i} className="bg-gray-100 text-purple-700 text-xs px-1.5 py-0.5 rounded font-mono">
          {part.slice(1, -1)}
        </code>
      );
    return part;
  });
}

function MarkdownView({ md }: { md: string }) {
  const lines = md.split("\n");
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("# ")) {
      elements.push(
        <h1 key={i} className="text-xl font-bold text-gray-900 mt-5 mb-2 pb-1 border-b border-gray-200">
          {line.slice(2)}
        </h1>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <h2 key={i} className="text-base font-bold text-gray-800 mt-4 mb-1.5">
          {line.slice(3)}
        </h2>
      );
    } else if (line.startsWith("### ")) {
      elements.push(
        <h3 key={i} className="text-sm font-semibold text-gray-700 mt-3 mb-1">
          {line.slice(4)}
        </h3>
      );
    } else if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      elements.push(
        <pre
          key={`code-${i}`}
          className="bg-gray-900 text-green-300 text-xs rounded-xl p-4 my-3 overflow-x-auto font-mono leading-relaxed"
        >
          {lang && <div className="text-gray-500 text-xs mb-2 font-sans">{lang}</div>}
          {codeLines.join("\n")}
        </pre>
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      const items: string[] = [];
      while (i < lines.length && (lines[i].startsWith("- ") || lines[i].startsWith("* "))) {
        items.push(lines[i].slice(2));
        i++;
      }
      elements.push(
        <ul key={`ul-${i}`} className="list-none space-y-1 my-2 ml-1">
          {items.map((item, bi) => (
            <li key={bi} className="flex items-start gap-2 text-sm text-gray-700">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
              <span>{renderInline(item)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    } else if (/^\d+\.\s/.test(line)) {
      const items: { num: string; text: string }[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        const m = lines[i].match(/^(\d+)\.\s(.*)$/);
        if (m) items.push({ num: m[1], text: m[2] });
        i++;
      }
      elements.push(
        <ol key={`ol-${i}`} className="space-y-1 my-2 ml-1">
          {items.map((item, bi) => (
            <li key={bi} className="flex items-start gap-2 text-sm text-gray-700">
              <span className="shrink-0 w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-xs flex items-center justify-center font-semibold mt-0.5">
                {item.num}
              </span>
              <span>{renderInline(item.text)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    } else if (line.startsWith("---") || line.startsWith("===")) {
      elements.push(<hr key={i} className="border-gray-200 my-3" />);
    } else if (line.trim() === "") {
      elements.push(<div key={i} className="h-1.5" />);
    } else {
      elements.push(
        <p key={i} className="text-sm text-gray-700 leading-relaxed">
          {renderInline(line)}
        </p>
      );
    }
    i++;
  }

  return <div className="space-y-0.5">{elements}</div>;
}

// ── File download helpers ─────────────────────────────────────────────────────

function downloadBlob(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objectUrl);
}

// ── Notepad panel ─────────────────────────────────────────────────────────────

function NotepadPanel({ onClose, onSaved, onRefresh }: { onClose: () => void; onSaved: () => void; onRefresh: () => void }) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [savingSummary, setSavingSummary] = useState(false);
  const [summarySaved, setSummarySaved] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState("");

  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;

  const handleSave = async () => {
    if (!content.trim()) { setError("Write something before saving."); return; }
    setSaving(true);
    setError("");
    try {
      await api.post("/employee/notes/save", { title: title.trim() || "My Note", content });
      onSaved();
    } catch {
      setError("Save failed. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleSummarize = async () => {
    if (!content.trim()) { setError("Write something to summarize."); return; }
    setSummarizing(true);
    setSummary(null);
    setSummarySaved(false);
    setError("");
    try {
      const res = await api.post("/employee/notes/summarize", { content });
      setSummary(res.data.summary);
    } catch {
      setError("AI summary failed. Please try again.");
    } finally {
      setSummarizing(false);
    }
  };

  const handleSaveSummary = async () => {
    if (!summary) return;
    setSavingSummary(true);
    try {
      await api.post("/employee/notes/save", {
        title: `Summary – ${title.trim() || "My Note"}`,
        content: summary,
      });
      setSummarySaved(true);
      onRefresh();
    } catch {
      // silent — user can retry
    } finally {
      setSavingSummary(false);
    }
  };

  return (
    <div className="border border-blue-200 bg-blue-50/40 rounded-2xl p-5 mb-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-base">📝</span>
          <span className="text-sm font-semibold text-gray-800">New Note</span>
          {wordCount > 0 && (
            <span className="text-xs text-gray-400">{wordCount} word{wordCount !== 1 ? "s" : ""}</span>
          )}
        </div>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-xl leading-none w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100"
        >
          ×
        </button>
      </div>

      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Note title (optional)"
        className="w-full text-sm font-medium border border-gray-200 rounded-lg px-3 py-2 mb-3 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
      />

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Start writing your notes here…"
        rows={10}
        className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2.5 mb-4 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 resize-y font-mono leading-relaxed"
      />

      {error && <p className="text-red-500 text-xs mb-3">{error}</p>}

      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={handleSave}
          disabled={saving || !content.trim()}
          className="bg-blue-600 text-white text-sm px-5 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-40 font-medium"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          onClick={handleSummarize}
          disabled={summarizing || !content.trim()}
          className="bg-purple-600 text-white text-sm px-5 py-2 rounded-lg hover:bg-purple-700 disabled:opacity-40 font-medium flex items-center gap-2"
        >
          {summarizing ? (
            <>
              <span className="w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />
              Summarizing…
            </>
          ) : "✨ Summarize with AI"}
        </button>
      </div>

      {summary && (
        <div className="mt-5 border border-purple-200 bg-white rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span>✨</span>
              <span className="text-xs font-bold text-purple-700 uppercase tracking-wide">AI Summary</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigator.clipboard.writeText(summary)}
                className="text-xs text-purple-600 hover:text-purple-800 underline"
              >
                Copy
              </button>
              {summarySaved ? (
                <span className="text-xs text-green-600 font-medium">✓ Saved</span>
              ) : (
                <button
                  onClick={handleSaveSummary}
                  disabled={savingSummary}
                  className="text-xs text-blue-600 hover:text-blue-800 underline disabled:opacity-50"
                >
                  {savingSummary ? "Saving…" : "Save Summary"}
                </button>
              )}
            </div>
          </div>
          <MarkdownView md={summary} />
        </div>
      )}
    </div>
  );
}

// ── Inline note reader ────────────────────────────────────────────────────────

function NoteReader({ note, onClose }: { note: Note; onClose: () => void }) {
  return (
    <div className="mt-3 border-t border-gray-100 pt-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-indigo-700 uppercase tracking-wide flex items-center gap-1.5">
          <span>📖</span> Notes
        </span>
        <button
          onClick={onClose}
          className="text-xs text-gray-400 hover:text-gray-600 underline"
        >
          Close
        </button>
      </div>

      <div className="bg-white border border-indigo-100 rounded-xl px-5 py-4 max-h-[60vh] overflow-y-auto">
        {note.content_md ? (
          <MarkdownView md={note.content_md} />
        ) : (
          <p className="text-sm text-gray-400 italic">No content available for this note.</p>
        )}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function EmployeeNotesPage() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [showNotepad, setShowNotepad] = useState(false);
  const [expandedNote, setExpandedNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function fetchNotes() {
    api.get("/employee/notes").then((r) => setNotes(r.data)).catch(() => {});
  }

  useEffect(() => { fetchNotes(); }, []);

  useEffect(() => {
    const hasProcessing = notes.some((n) => n.status === "processing");
    if (hasProcessing && !pollRef.current) {
      pollRef.current = setInterval(fetchNotes, 5000);
    } else if (!hasProcessing && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    };
  }, [notes]);

  async function uploadFile(file: File) {
    setUploadError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      await api.post("/employee/notes", form, { headers: { "Content-Type": "multipart/form-data" } });
      fetchNotes();
    } catch {
      setUploadError("Upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) uploadFile(file);
  }

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) uploadFile(file);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => setDragging(false), []);

  return (
    <div className="max-w-2xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-xl font-bold">Notes</h1>
        <button
          onClick={() => setShowNotepad((p) => !p)}
          title="Write a new note"
          className={`w-9 h-9 rounded-full flex items-center justify-center text-lg font-bold transition-colors shadow-sm border ${
            showNotepad
              ? "bg-blue-600 text-white border-blue-600"
              : "bg-white text-blue-600 border-blue-200 hover:bg-blue-50"
          }`}
        >
          {showNotepad ? "×" : "+"}
        </button>
      </div>
      <p className="text-xs text-gray-400 mb-6">
        Write notes directly or upload files — AI will structure and enhance them.
      </p>

      {showNotepad && (
        <NotepadPanel
          onClose={() => setShowNotepad(false)}
          onSaved={() => { fetchNotes(); setShowNotepad(false); }}
          onRefresh={fetchNotes}
        />
      )}

      {/* File drop zone */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-7 mb-6 text-center cursor-pointer transition-colors select-none ${
          dragging ? "border-blue-400 bg-blue-50" : "border-gray-200 hover:border-blue-300 hover:bg-gray-50"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt,.md"
          className="hidden"
          onChange={handleFileInput}
        />
        {uploading ? (
          <div className="flex flex-col items-center gap-2">
            <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-sm text-blue-600 font-medium">Uploading…</span>
          </div>
        ) : (
          <>
            <div className="text-3xl mb-2">📄</div>
            <p className="text-sm font-medium text-gray-700">
              {dragging ? "Drop to upload" : "Drag & drop or click to upload a file"}
            </p>
            <p className="text-xs text-gray-400 mt-1">TXT, DOCX, PDF, MD accepted</p>
          </>
        )}
      </div>

      {uploadError && <p className="text-red-500 text-xs mb-4">{uploadError}</p>}

      {notes.filter((n) => n.status !== "failed").length === 0 ? (
        <div className="text-center py-8 text-gray-400 text-sm">
          No notes yet. Write your first note above or upload a file.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {notes.filter((n) => n.status !== "failed").map((n) => (
            <div key={n.id} className="border border-gray-200 rounded-xl p-4">
              {/* Note header row */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_STYLE[n.status] || "bg-gray-100 text-gray-500"}`}>
                      {n.status === "processing" ? (
                        <span className="flex items-center gap-1">
                          <span className="inline-block w-2.5 h-2.5 border border-yellow-600 border-t-transparent rounded-full animate-spin" />
                          Enhancing…
                        </span>
                      ) : (STATUS_LABEL[n.status] || n.status)}
                    </span>
                    {n.technology && (
                      <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">{n.technology}</span>
                    )}
                    {n.folder && <span className="text-xs text-gray-400">#{n.folder}</span>}
                  </div>
                  <p className="text-sm font-medium text-gray-800 truncate">{n.filename || "Untitled"}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {new Date(n.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  {n.status === "ready" && (
                    <button
                      onClick={() => setExpandedNote(expandedNote === n.id ? null : n.id)}
                      className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors ${
                        expandedNote === n.id
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100"
                      }`}
                    >
                      {expandedNote === n.id ? "Close" : "📖 Read"}
                    </button>
                  )}
                  {n.status === "ready" && n.generated_doc_url && (
                    <button
                      onClick={async () => {
                        try {
                          const res = await api.get(`/employee/notes/${n.id}/download`, { responseType: "blob" });
                          downloadBlob(res.data, `${(n.filename ?? "note").replace(/\.[^.]+$/, "")}.pdf`);
                        } catch { /* handled by api interceptor */ }
                      }}
                      className="text-xs text-blue-600 font-medium hover:underline whitespace-nowrap"
                    >
                      ⬇ Download PDF
                    </button>
                  )}
                  {n.status === "failed" && (
                    <span className="text-xs text-red-400">Enhancement failed</span>
                  )}
                </div>
              </div>

              {/* Inline reader */}
              {expandedNote === n.id && (
                <NoteReader note={n} onClose={() => setExpandedNote(null)} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
