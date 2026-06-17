"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface Trainer { id: string; name: string; email: string; status: string }

export default function TrainersPage() {
  const [trainers, setTrainers] = useState<Trainer[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [toggling, setToggling] = useState<string | null>(null);

  async function handleToggleStatus(trainer: Trainer) {
    setToggling(trainer.id);
    try {
      const action = trainer.status === "active" ? "deactivate" : "reactivate";
      await api.patch(`/admin/trainers/${trainer.id}/${action}`);
      setTrainers((prev) =>
        prev.map((t) => t.id === trainer.id ? { ...t, status: action === "deactivate" ? "inactive" : "active" } : t)
      );
    } catch {} finally {
      setToggling(null);
    }
  }

  useEffect(() => {
    api.get("/admin/trainers").then((r) => setTrainers(r.data)).catch(() => {});
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post("/admin/trainers", { name, email });
      setTrainers((prev) => [...prev, { ...res.data, status: "active" }]);
      setName(""); setEmail("");
    } catch (err: any) {
      setError(err.response?.data?.detail || "Failed to create trainer");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-xl font-bold mb-6">Trainers</h1>

      {/* Create form */}
      <form onSubmit={handleCreate} className="flex gap-3 mb-8 items-end">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Name</label>
          <input
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-44"
            value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Full name" required
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
          <input
            type="email"
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-56"
            value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="trainer@example.com" required
          />
        </div>
        <button
          type="submit" disabled={loading}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
        >
          {loading ? "Adding…" : "+ Add Trainer"}
        </button>
        {error && <span className="text-red-500 text-sm">{error}</span>}
      </form>

      {/* Trainer list */}
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="bg-gray-100 text-gray-600">
            <th className="text-left px-3 py-2">Name</th>
            <th className="text-left px-3 py-2">Email</th>
            <th className="text-left px-3 py-2">Status</th>
            <th className="px-3 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {trainers.map((t) => (
            <tr key={t.id} className="border-t border-gray-100">
              <td className="px-3 py-3 font-medium">{t.name}</td>
              <td className="px-3 py-3 text-gray-500">{t.email}</td>
              <td className="px-3 py-3">
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${t.status === "active" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                  {t.status}
                </span>
              </td>
              <td className="px-3 py-3 text-right">
                <button
                  onClick={() => handleToggleStatus(t)}
                  disabled={toggling === t.id}
                  className={`text-xs underline disabled:opacity-40 ${t.status === "active" ? "text-red-500 hover:text-red-700" : "text-green-600 hover:text-green-800"}`}
                >
                  {toggling === t.id ? "…" : t.status === "active" ? "Deactivate" : "Reactivate"}
                </button>
              </td>
            </tr>
          ))}
          {trainers.length === 0 && (
            <tr><td colSpan={3} className="px-3 py-6 text-center text-gray-400">No trainers yet</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
