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

export default function EmployeeNotesPage() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function fetchNotes() {
    api.get("/employee/notes").then((r) => setNotes(r.data)).catch(() => {});
  }

  useEffect(() => {
    fetchNotes();
  }, []);

  // Auto-poll while any note is still processing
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
      await api.post("/employee/notes", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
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
      <h1 className="text-xl font-bold mb-2">Notes</h1>
      <p className="text-xs text-gray-400 mb-6">
        Upload raw notes (TXT, DOCX, PDF). AI will generate a clean, structured version.
      </p>

      {/* Drop zone */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-8 mb-6 text-center cursor-pointer transition-colors select-none ${
          dragging
            ? "border-blue-400 bg-blue-50"
            : "border-gray-200 hover:border-blue-300 hover:bg-gray-50"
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
              {dragging ? "Drop to upload" : "Drag & drop or click to upload"}
            </p>
            <p className="text-xs text-gray-400 mt-1">TXT, DOCX, PDF, MD accepted</p>
          </>
        )}
      </div>

      {uploadError && (
        <p className="text-red-500 text-xs mb-4">{uploadError}</p>
      )}

      {/* Notes list */}
      {notes.length === 0 ? (
        <div className="text-center py-8 text-gray-400 text-sm">
          No notes yet. Upload your first note above.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {notes.map((n) => (
            <div
              key={n.id}
              className="border border-gray-200 rounded-xl p-4 flex items-start justify-between gap-4"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      STATUS_STYLE[n.status] || "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {n.status === "processing" ? (
                      <span className="flex items-center gap-1">
                        <span className="inline-block w-2.5 h-2.5 border border-yellow-600 border-t-transparent rounded-full animate-spin" />
                        Enhancing…
                      </span>
                    ) : (
                      STATUS_LABEL[n.status] || n.status
                    )}
                  </span>
                  {n.technology && (
                    <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                      {n.technology}
                    </span>
                  )}
                  {n.folder && (
                    <span className="text-xs text-gray-400">#{n.folder}</span>
                  )}
                </div>
                <p className="text-sm font-medium text-gray-800 truncate">{n.filename || "Untitled"}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {new Date(n.created_at).toLocaleDateString("en-US", {
                    month: "short", day: "numeric", year: "numeric",
                  })}
                </p>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                {n.status === "ready" && n.generated_doc_url && (
                  <a
                    href={n.generated_doc_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-600 font-medium hover:underline whitespace-nowrap"
                  >
                    Download enhanced ↗
                  </a>
                )}
                {n.status === "ready" && n.source_url && (
                  <a
                    href={n.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-gray-400 hover:underline whitespace-nowrap"
                  >
                    Original ↗
                  </a>
                )}
                {n.status === "failed" && (
                  <span className="text-xs text-red-400">Enhancement failed</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
