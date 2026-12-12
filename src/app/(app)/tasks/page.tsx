"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Clock,
  GitMerge,
  History,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import {
  CardSkeleton,
  EmptyState,
  PriorityBadge,
  TaskStatusBadge,
} from "@/components/ui/Badges";

interface TaskItem {
  id: string;
  key: string;
  issueType: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  storyPoints: number;
  dueDate: string | null;
  lastActivityAt: string;
  history: Array<{
    timestamp: string;
    actor: string;
    field: string;
    from: string | null;
    to: string;
  }>;
  project: { id: string; key: string; name: string };
  sprint: { id: string; name: string } | null;
  assignee: { id: string; fullName: string; avatarColor: string } | null;
  mergeRequests: Array<{
    id: string;
    externalIid: number;
    title: string;
    state: string;
    pipelineStatus: string;
  }>;
}

export default function TasksPage() {
  const { hasPerm, notify, user } = useDevSync();
  const [issues, setIssues] = useState<TaskItem[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; key: string; name: string }>>([]);
  const [users, setUsers] = useState<Array<{ id: string; fullName: string }>>([]);
  const [sprints, setSprints] = useState<Array<{ id: string; name: string; projectId: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  const [selected, setSelected] = useState<TaskItem | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [newProjectId, setNewProjectId] = useState("");
  const [newSprintId, setNewSprintId] = useState("");
  const [newType, setNewType] = useState("TASK");
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPriority, setNewPriority] = useState("MEDIUM");
  const [newPoints, setNewPoints] = useState(3);
  const [newAssigneeId, setNewAssigneeId] = useState("");
  const [newDueDate, setNewDueDate] = useState("");

  const [now] = useState(() => Date.now());

  const loadTasks = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (projectFilter) params.set("projectId", projectFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (typeFilter) params.set("issueType", typeFilter);

      const [tRes, pRes, uRes, sRes] = await Promise.all([
        fetch(`/api/tasks?${params.toString()}`, { cache: "no-store" }),
        fetch("/api/projects"),
        fetch("/api/users"),
        fetch("/api/sprints"),
      ]);
      if (tRes.ok) {
        const td = await tRes.json();
        setIssues(td.issues ?? []);
      }
      if (pRes.ok) {
        const pd = await pRes.json();
        setProjects(pd.projects ?? []);
        if (!newProjectId && pd.projects?.[0]?.id) {
          setNewProjectId(pd.projects[0].id);
        }
      }
      if (uRes.ok) {
        const ud = await uRes.json();
        setUsers(ud.users ?? []);
      }
      if (sRes.ok) {
        const sd = await sRes.json();
        setSprints(sd.sprints ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [q, projectFilter, statusFilter, typeFilter, newProjectId]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  async function handleCreateIssue(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: newProjectId,
        sprintId: newSprintId || null,
        issueType: newType,
        title: newTitle,
        description: newDesc,
        priority: newPriority,
        storyPoints: Number(newPoints),
        assigneeId: newAssigneeId || null,
        dueDate: newDueDate || null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(d.error || "Failed to create Jira issue", "error");
      return;
    }
    notify(`Created ${d.issue.key}`, "success");
    setShowCreate(false);
    setNewTitle("");
    setNewDesc("");
    loadTasks();
  }

  async function updateIssueField(
    issueId: string,
    payload: Record<string, unknown>
  ) {
    const res = await fetch(`/api/tasks/${issueId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(d.error || "Update failed", "error");
      return;
    }
    notify(d.jiraSync?.note || "Issue updated", "success");
    await loadTasks();
    if (selected?.id === issueId) {
      setSelected(d.issue);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Jira Tasks &amp; Issues</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Synchronized epics, stories, tasks, and bugs with GitLab MR links &amp; two-way Jira updates
          </p>
        </div>
        {hasPerm("tasks:create") && (
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 rounded-xl btn-primary text-xs font-semibold flex items-center gap-2 self-start"
          >
            <Plus className="w-4 h-4" />
            Create Issue
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by Jira key or summary..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs focus:outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.key} — {p.name}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2"
        >
          <option value="">All Types</option>
          {["EPIC", "STORY", "TASK", "BUG", "SUBTASK"].map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2"
        >
          <option value="">All Statuses</option>
          {[
            "BACKLOG",
            "TODO",
            "IN_PROGRESS",
            "IN_REVIEW",
            "TESTING",
            "DONE",
            "BLOCKED",
          ].map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, " ")}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <CardSkeleton rows={6} />
      ) : issues.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title="No matching Jira tasks"
          description="Adjust your filters or create a new issue."
        />
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase text-[10px]">
                <th className="p-3.5">Key</th>
                <th className="p-3.5">Type</th>
                <th className="p-3.5">Title</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Priority</th>
                <th className="p-3.5">Assignee</th>
                <th className="p-3.5">Pts</th>
                <th className="p-3.5">Due / Alerts</th>
                <th className="p-3.5">GitLab MRs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {issues.map((issue) => {
                const isOverdue =
                  issue.status !== "DONE" &&
                  issue.dueDate &&
                  new Date(issue.dueDate).getTime() < now;
                const isStale =
                  issue.status !== "DONE" &&
                  issue.status !== "BACKLOG" &&
                  now - new Date(issue.lastActivityAt).getTime() >
                    48 * 3600 * 1000;
                return (
                  <tr
                    key={issue.id}
                    onClick={() => setSelected(issue)}
                    className="hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                  >
                    <td className="p-3.5 font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap">
                      {issue.key}
                    </td>
                    <td className="p-3.5 text-[11px] text-[var(--text-secondary)]">
                      {issue.issueType}
                    </td>
                    <td className="p-3.5 font-medium max-w-xs truncate">
                      {issue.title}
                    </td>
                    <td className="p-3.5">
                      <TaskStatusBadge status={issue.status} />
                    </td>
                    <td className="p-3.5">
                      <PriorityBadge priority={issue.priority} />
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      {issue.assignee ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: issue.assignee.avatarColor }}
                          />
                          {issue.assignee.fullName}
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">Unassigned</span>
                      )}
                    </td>
                    <td className="p-3.5">{issue.storyPoints}</td>
                    <td className="p-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {issue.dueDate ? issue.dueDate.slice(0, 10) : "—"}
                        {isOverdue && (
                          <span
                            title="Overdue"
                            className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            Overdue
                          </span>
                        )}
                        {isStale && (
                          <span
                            title="No update >48h"
                            className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400"
                          >
                            <Clock className="w-3 h-3" />
                            Stale
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5">
                      {issue.mergeRequests.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-violet-400 font-mono">
                          <GitMerge className="w-3.5 h-3.5" />
                          {issue.mergeRequests.map((m) => `!${m.externalIid}`).join(", ")}
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Issue Detail Slide-over Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-end"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg bg-[var(--bg-card)] border-l border-[var(--border-strong)] h-full overflow-y-auto p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-xs font-mono font-bold text-[var(--text-primary)]">
                  {selected.key} · {selected.issueType}
                </span>
                <h2 className="text-lg font-bold mt-1">{selected.title}</h2>
              </div>
              <button onClick={() => setSelected(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {selected.description && (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed bg-[var(--bg-elevated)]/40 p-3 rounded-xl">
                {selected.description}
              </p>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Status
                </label>
                <select
                  disabled={
                    !hasPerm("tasks:update_any") &&
                    !(
                      hasPerm("tasks:update_own") &&
                      selected.assignee?.id === user?.id
                    ) &&
                    !hasPerm("tasks:qa_update")
                  }
                  value={selected.status}
                  onChange={(e) =>
                    updateIssueField(selected.id, { status: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  {[
                    "BACKLOG",
                    "TODO",
                    "IN_PROGRESS",
                    "IN_REVIEW",
                    "TESTING",
                    "DONE",
                    "BLOCKED",
                  ].map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Assignee
                </label>
                <select
                  disabled={!hasPerm("tasks:assign")}
                  value={selected.assignee?.id ?? ""}
                  onChange={(e) =>
                    updateIssueField(selected.id, {
                      assigneeId: e.target.value || null,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  <option value="">Unassigned</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Priority
                </label>
                <select
                  disabled={!hasPerm("tasks:update_any")}
                  value={selected.priority}
                  onChange={(e) =>
                    updateIssueField(selected.id, { priority: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  {["LOWEST", "LOW", "MEDIUM", "HIGH", "HIGHEST", "CRITICAL"].map(
                    (p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Story Points
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  disabled={!hasPerm("tasks:update_any")}
                  value={selected.storyPoints}
                  onChange={(e) =>
                    updateIssueField(selected.id, {
                      storyPoints: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </div>
            </div>

            {/* Linked Merge Requests */}
            <div>
              <h3 className="text-xs font-semibold flex items-center gap-1.5 mb-2">
                <GitMerge className="w-3.5 h-3.5 text-violet-400" />
                Linked GitLab Merge Requests
              </h3>
              {selected.mergeRequests.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No Merge Requests linked to {selected.key} yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {selected.mergeRequests.map((mr) => (
                    <div
                      key={mr.id}
                      className="p-2.5 rounded-xl border border-[var(--border-subtle)] text-xs flex justify-between"
                    >
                      <span>
                        <strong className="font-mono text-violet-400">
                          !{mr.externalIid}
                        </strong>{" "}
                        {mr.title}
                      </span>
                      <span>{mr.state}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Jira Issue History */}
            <div>
              <h3 className="text-xs font-semibold flex items-center gap-1.5 mb-2">
                <History className="w-3.5 h-3.5 text-sky-400" />
                Jira Issue History
              </h3>
              <div className="space-y-2">
                {(Array.isArray(selected.history) ? selected.history : []).map(
                  (h, idx) => (
                    <div
                      key={idx}
                      className="text-[11px] text-[var(--text-secondary)] p-2 rounded-lg bg-[var(--bg-elevated)]/40"
                    >
                      <strong>{h.actor}</strong> changed {h.field}{" "}
                      {h.from ? `from ${h.from} ` : ""}to{" "}
                      <strong className="text-[var(--text-primary)]">{h.to}</strong>{" "}
                      <span className="text-[var(--text-muted)]">
                        · {new Date(h.timestamp).toLocaleString()}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Issue Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateIssue}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Create Jira Issue</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block mb-1 font-medium">Project</label>
                <select
                  required
                  value={newProjectId}
                  onChange={(e) => setNewProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.key} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1 font-medium">Sprint (Optional)</label>
                <select
                  value={newSprintId}
                  onChange={(e) => setNewSprintId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  <option value="">Backlog (No Sprint)</option>
                  {sprints
                    .filter((s) => s.projectId === newProjectId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block mb-1 font-medium">Type</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  {["STORY", "TASK", "BUG", "EPIC", "SUBTASK"].map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1 font-medium">Priority</label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  {["LOWEST", "LOW", "MEDIUM", "HIGH", "HIGHEST", "CRITICAL"].map(
                    (p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block mb-1 font-medium">Story Points</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={newPoints}
                  onChange={(e) => setNewPoints(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </div>
            </div>
            <div className="text-xs">
              <label className="block mb-1 font-medium">Summary</label>
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Implement webhook signature verification..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="text-xs">
              <label className="block mb-1 font-medium">Description</label>
              <textarea
                rows={3}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block mb-1 font-medium">Assignee</label>
                <select
                  value={newAssigneeId}
                  onChange={(e) => setNewAssigneeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  <option value="">Unassigned</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1 font-medium">Due Date</label>
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-xl text-xs border border-[var(--border-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold btn-primary"
              >
                Create Issue
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
