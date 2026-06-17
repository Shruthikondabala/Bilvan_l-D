"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface Group {
  id: string;
  name: string;
  description: string | null;
  member_count: number;
}

interface Employee {
  id: string;
  name: string;
  email: string;
}

export default function AdminGroupsPage() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  // For add member modal
  const [activeGroup, setActiveGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Employee[]>([]);
  const [addingEmail, setAddingEmail] = useState("");
  const [memberError, setMemberError] = useState("");

  useEffect(() => {
    fetchGroups();
    api.get("/admin/employees").then((r) => setEmployees(r.data)).catch(() => {});
  }, []);

  function fetchGroups() {
    api.get("/admin/groups").then((r) => setGroups(r.data)).catch(() => {});
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError("");
    setCreating(true);
    try {
      await api.post("/admin/groups", { name: name.trim(), description: description.trim() || null });
      setName("");
      setDescription("");
      fetchGroups();
    } catch {
      setError("Failed to create group.");
    } finally {
      setCreating(false);
    }
  }

  async function openGroup(group: Group) {
    setActiveGroup(group);
    setMemberError("");
    setAddingEmail("");
    try {
      const r = await api.get(`/admin/groups/${group.id}/members`);
      setMembers(r.data);
    } catch {
      setMembers([]);
    }
  }

  async function handleAddMember() {
    if (!addingEmail.trim() || !activeGroup) return;
    setMemberError("");
    const emp = employees.find((e) => e.email.toLowerCase() === addingEmail.trim().toLowerCase());
    if (!emp) {
      setMemberError("No employee found with that email.");
      return;
    }
    try {
      await api.post(`/admin/groups/${activeGroup.id}/members/${emp.id}`);
      setMembers((prev) => [...prev, emp]);
      setAddingEmail("");
      fetchGroups();
    } catch {
      setMemberError("Failed to add member.");
    }
  }

  async function handleRemoveMember(empId: string) {
    if (!activeGroup) return;
    try {
      await api.delete(`/admin/groups/${activeGroup.id}/members/${empId}`);
      setMembers((prev) => prev.filter((m) => m.id !== empId));
      fetchGroups();
    } catch {}
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-bold mb-6">Groups</h1>

      {/* Create group */}
      <form onSubmit={handleCreate} className="border border-gray-200 rounded-xl p-4 mb-6 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-gray-700">New Group</h2>
        <div className="flex gap-3">
          <input
            type="text"
            placeholder="Group name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={creating || !name.trim()}
            className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {creating ? "Creating…" : "Create"}
          </button>
        </div>
        {error && <p className="text-red-500 text-xs">{error}</p>}
      </form>

      {/* Group list */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 text-xs uppercase tracking-wide">
              <th className="text-left px-4 py-3">Name</th>
              <th className="text-left px-4 py-3">Description</th>
              <th className="text-left px-4 py-3">Members</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.id} className="border-t border-gray-100">
                <td className="px-4 py-3 font-medium text-gray-900">{g.name}</td>
                <td className="px-4 py-3 text-gray-500 text-xs">{g.description || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{g.member_count}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => openGroup(g)}
                    className="text-blue-600 text-xs font-medium hover:underline"
                  >
                    Manage members →
                  </button>
                </td>
              </tr>
            ))}
            {groups.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-gray-400 text-sm">
                  No groups yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Members modal */}
      {activeGroup && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-gray-900">{activeGroup.name}</h2>
              <button onClick={() => setActiveGroup(null)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
            </div>

            {/* Add member */}
            <div className="flex gap-2 mb-4">
              <input
                type="email"
                placeholder="Employee email"
                value={addingEmail}
                onChange={(e) => setAddingEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddMember()}
                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                onClick={handleAddMember}
                className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700"
              >
                Add
              </button>
            </div>
            {memberError && <p className="text-red-500 text-xs mb-3">{memberError}</p>}

            {/* Member list */}
            <div className="flex flex-col gap-1 max-h-64 overflow-y-auto">
              {members.length === 0 ? (
                <p className="text-gray-400 text-sm text-center py-4">No members yet</p>
              ) : (
                members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-gray-50">
                    <div>
                      <div className="text-sm font-medium text-gray-800">{m.name}</div>
                      <div className="text-xs text-gray-500">{m.email}</div>
                    </div>
                    <button
                      onClick={() => handleRemoveMember(m.id)}
                      className="text-red-400 hover:text-red-600 text-xs"
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
