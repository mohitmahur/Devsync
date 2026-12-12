"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Shield, Users, X } from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { ROLE_DEFINITIONS } from "@/lib/rbac";
import { RoleKey } from "@/generated/prisma/enums";
import { CardSkeleton, RoleRestricted } from "@/components/ui/Badges";

interface UserRow {
  id: string;
  fullName: string;
  email: string;
  username: string;
  title: string;
  avatarColor: string;
  isActive: boolean;
  roleKey: RoleKey;
  roleName: string;
  activeTasksCount: number;
  openMrsCount: number;
  teams: Array<{ id: string; name: string }>;
}

interface TeamRow {
  id: string;
  name: string;
  description: string | null;
  scrumMaster?: { fullName: string } | null;
  lead?: { fullName: string } | null;
  members: Array<{
    id: string;
    capacityHours: number;
    user: { id: string; fullName: string; roleName: string; activeTasks: number; activeStoryPoints: number };
  }>;
}

export default function TeamPage() {
  const { user, hasPerm, notify } = useDevSync();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"members" | "teams" | "roles">("members");
  const [showAddUser, setShowAddUser] = useState(false);
  const [showCreateTeam, setShowCreateTeam] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [teamDesc, setTeamDesc] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("Software Engineer");
  const [roleKey, setRoleKey] = useState<RoleKey>("DEVELOPER");
  const [teamId, setTeamId] = useState("");

  const loadTeamData = useCallback(async () => {
    try {
      const [uRes, tRes] = await Promise.all([
        fetch("/api/users", { cache: "no-store" }),
        fetch("/api/teams", { cache: "no-store" }),
      ]);
      if (uRes.ok) {
        const ud = await uRes.json();
        setUsers(ud.users ?? []);
      }
      if (tRes.ok) {
        const td = await tRes.json();
        setTeams(td.teams ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeamData();
  }, [loadTeamData]);

  async function handleRoleChange(userId: string, nextRole: RoleKey) {
    const res = await fetch(`/api/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roleKey: nextRole }),
    });
    if (res.ok) {
      notify("User role updated", "success");
      loadTeamData();
    } else {
      const d = await res.json();
      notify(d.error || "Failed to update role", "error");
    }
  }

  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_team",
        name: teamName,
        description: teamDesc,
      }),
    });
    if (res.ok) {
      notify("Team created", "success");
      setShowCreateTeam(false);
      setTeamName("");
      setTeamDesc("");
      loadTeamData();
    } else {
      const d = await res.json();
      notify(d.error || "Failed to create team", "error");
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        email,
        title,
        roleKey,
        teamId: teamId || undefined,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(d.error || "Could not add user", "error");
      return;
    }
    notify(`Added ${d.user.fullName} (default password: DevSync@2026)`, "success");
    setShowAddUser(false);
    setFullName("");
    setEmail("");
    loadTeamData();
  }

  if (!hasPerm("roles:view")) {
    return (
      <RoleRestricted
        roleName={user?.roleName}
        requiredLabel="Team & Role Management"
      />
    );
  }

  if (loading && users.length === 0) return <CardSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Team &amp; Role Governance
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Manage members, Scrum squads, capacity, and 8-role RBAC permissions
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-[var(--bg-card)] p-1 rounded-xl border border-[var(--border-subtle)]">
            {(["members", "teams", "roles"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                  tab === t
                    ? "btn-primary"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {t === "roles" ? "8-Role Matrix" : t}
              </button>
            ))}
          </div>

          {hasPerm("users:manage") && (
            <div className="flex gap-2">
              <button
                onClick={() => setShowCreateTeam(true)}
                className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                New Team
              </button>
              <button
                onClick={() => setShowAddUser(true)}
                className="px-4 py-2 rounded-xl btn-primary text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add Member
              </button>
            </div>
          )}
        </div>
      </div>

      {tab === "members" && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] text-[10px] uppercase">
                <th className="p-3.5">Member</th>
                <th className="p-3.5">Email</th>
                <th className="p-3.5">Role</th>
                <th className="p-3.5">Squads</th>
                <th className="p-3.5">Active Tasks</th>
                <th className="p-3.5">Open MRs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[var(--bg-hover)]">
                  <td className="p-3.5">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: u.avatarColor }}
                      >
                        {u.fullName
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")}
                      </span>
                      <div>
                        <div className="font-semibold">{u.fullName}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          @{u.username} · {u.title}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5 text-[var(--text-secondary)]">{u.email}</td>
                  <td className="p-3.5">
                    {hasPerm("users:manage") ? (
                      <select
                        value={u.roleKey}
                        onChange={(e) =>
                          handleRoleChange(u.id, e.target.value as RoleKey)
                        }
                        className="text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1"
                      >
                        {Object.values(ROLE_DEFINITIONS).map((r) => (
                          <option key={r.key} value={r.key}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium">
                        {u.roleName}
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 text-[var(--text-secondary)]">
                    {u.teams.map((t) => t.name).join(", ") || "—"}
                  </td>
                  <td className="p-3.5">{u.activeTasksCount}</td>
                  <td className="p-3.5">{u.openMrsCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "teams" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {teams.map((team) => (
            <div
              key={team.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4"
            >
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Users className="w-4 h-4 text-[var(--text-primary)]" />
                  {team.name}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  {team.description}
                </p>
                <div className="text-[11px] text-[var(--text-muted)] mt-2">
                  Scrum Master: <strong>{team.scrumMaster?.fullName ?? "—"}</strong> ·
                  Team Lead: <strong>{team.lead?.fullName ?? "—"}</strong>
                </div>
              </div>
              <div className="space-y-2">
                {team.members.map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 flex justify-between items-center text-xs"
                  >
                    <div>
                      <strong>{m.user.fullName}</strong>{" "}
                      <span className="text-[var(--text-muted)]">
                        ({m.user.roleName})
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {m.capacityHours}h/wk · {m.user.activeTasks} tasks ({m.user.activeStoryPoints} pts)
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "roles" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {Object.values(ROLE_DEFINITIONS).map((role) => (
            <div
              key={role.key}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Shield
                  className="w-4 h-4"
                  style={{ color: role.accentColor }}
                />
                <h3 className="text-sm font-bold">{role.name}</h3>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {role.description}
              </p>
              <div className="flex flex-wrap gap-1 pt-1">
                {role.permissions.slice(0, 8).map((p) => (
                  <span
                    key={p}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] font-mono"
                  >
                    {p}
                  </span>
                ))}
                {role.permissions.length > 8 && (
                  <span className="text-[10px] text-[var(--text-primary)]">
                    +{role.permissions.length - 8} more
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreateTeam && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTeam}
            className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold">Create Scrum Team</h3>
              <button type="button" onClick={() => setShowCreateTeam(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <input
                required
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Team Name (e.g. Core Platform Squad)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <textarea
                rows={3}
                value={teamDesc}
                onChange={(e) => setTeamDesc(e.target.value)}
                placeholder="Team focus & scope (optional)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateTeam(false)}
                className="px-4 py-2 rounded-xl text-xs border border-[var(--border-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs btn-primary"
              >
                Create Team
              </button>
            </div>
          </form>
        </div>
      )}

      {showAddUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateUser}
            className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold">Add Team Member</h3>
              <button type="button" onClick={() => setShowAddUser(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Work Email"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Job Title"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <select
                value={roleKey}
                onChange={(e) => setRoleKey(e.target.value as RoleKey)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                {Object.values(ROLE_DEFINITIONS).map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.name}
                  </option>
                ))}
              </select>
              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="">Optional Squad Assignment</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                className="px-4 py-2 rounded-xl text-xs border border-[var(--border-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold btn-primary"
              >
                Create User
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
