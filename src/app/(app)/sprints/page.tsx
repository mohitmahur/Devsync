"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Kanban, Plus, X } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import {
  CardSkeleton,
  ConfirmDialog,
  EmptyState,
  PriorityBadge,
} from "@/components/ui/Badges";

const BOARD_COLUMNS = [
  { key: "BACKLOG", label: "Backlog", dot: "bg-slate-400" },
  { key: "TODO", label: "To Do", dot: "bg-sky-400" },
  { key: "IN_PROGRESS", label: "In Progress", dot: "bg-indigo-400" },
  { key: "IN_REVIEW", label: "In Review", dot: "bg-violet-400" },
  { key: "TESTING", label: "Testing", dot: "bg-amber-400" },
  { key: "DONE", label: "Done", dot: "bg-emerald-400" },
  { key: "BLOCKED", label: "Blocked", dot: "bg-rose-400" },
] as const;

interface SprintIssue {
  id: string;
  key: string;
  title: string;
  issueType: string;
  status: string;
  priority: string;
  storyPoints: number;
  assignee?: { id: string; fullName: string; avatarColor: string } | null;
}

interface SprintData {
  id: string;
  projectId: string;
  name: string;
  goal: string | null;
  status: string;
  startDate: string;
  endDate: string;
  velocityPoints: number;
  project: { id: string; key: string; name: string };
  issues: SprintIssue[];
  metrics: {
    totalTasks: number;
    completedTasks: number;
    blockedTasks: number;
    totalPoints: number;
    completedPoints: number;
    completionPct: number;
  };
  burndown: Array<{ day: string; ideal: number; actual: number | null }>;
}

export default function SprintsPage() {
  const { hasPerm, notify } = useDevSync();
  const [sprints, setSprints] = useState<SprintData[]>([]);
  const [projects, setProjects] = useState<Array<{ id: string; key: string; name: string }>>([]);
  const [selectedSprintId, setSelectedSprintId] = useState("");
  const [loading, setLoading] = useState(true);
  const [draggedIssueId, setDraggedIssueId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);

  const [newProjectId, setNewProjectId] = useState("");
  const [newName, setNewName] = useState("");
  const [newGoal, setNewGoal] = useState("");
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");

  const loadSprints = useCallback(async () => {
    try {
      const [sRes, pRes] = await Promise.all([
        fetch("/api/sprints", { cache: "no-store" }),
        fetch("/api/projects"),
      ]);
      if (sRes.ok) {
        const sd = await sRes.json();
        const list: SprintData[] = sd.sprints ?? [];
        setSprints(list);
        if (!selectedSprintId && list.length > 0) {
          const active = list.find((s) => s.status === "ACTIVE") ?? list[0];
          setSelectedSprintId(active.id);
        }
      }
      if (pRes.ok) {
        const pd = await pRes.json();
        setProjects(pd.projects ?? []);
        if (!newProjectId && pd.projects?.[0]?.id) {
          setNewProjectId(pd.projects[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [selectedSprintId, newProjectId]);

  useEffect(() => {
    loadSprints();
  }, [loadSprints]);

  const currentSprint = sprints.find((s) => s.id === selectedSprintId) ?? sprints[0];

  async function moveTaskToColumn(issueId: string, newStatus: string) {
    const res = await fetch(`/api/tasks/${issueId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(d.error || "Cannot move task", "error");
      return;
    }
    notify(`Moved task to ${newStatus.replace(/_/g, " ")}`, "success");
    loadSprints();
  }

  async function handleCreateSprint(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/sprints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: newProjectId,
        name: newName,
        goal: newGoal,
        startDate: newStart,
        endDate: newEnd,
        status: "ACTIVE",
      }),
    });
    if (res.ok) {
      notify("Sprint created", "success");
      setShowCreate(false);
      setNewName("");
      setNewGoal("");
      loadSprints();
    }
  }

  async function handleCompleteSprint() {
    if (!currentSprint) return;
    const res = await fetch(`/api/sprints/${currentSprint.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "COMPLETED" }),
    });
    setConfirmComplete(false);
    if (res.ok) {
      notify(`Completed ${currentSprint.name} and recorded velocity!`, "success");
      loadSprints();
    }
  }

  if (loading && sprints.length === 0) return <CardSkeleton rows={7} />;

  const velocitySeries = sprints
    .filter((s) => s.projectId === currentSprint?.projectId)
    .slice(0, 6)
    .reverse()
    .map((s) => ({
      name: s.name,
      velocity: s.velocityPoints || s.metrics.completedPoints,
      committed: s.metrics.totalPoints || s.velocityPoints,
    }));

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sprint Board &amp; Analytics</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Drag and drop tasks across all 7 workflow stages, track burndown, and measure sprint velocity
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={currentSprint?.id ?? ""}
            onChange={(e) => setSelectedSprintId(e.target.value)}
            className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2"
          >
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.status})
              </option>
            ))}
          </select>

          {hasPerm("sprints:manage") && currentSprint?.status === "ACTIVE" && (
            <button
              onClick={() => setConfirmComplete(true)}
              className="px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Complete Sprint
            </button>
          )}

          {hasPerm("sprints:manage") && (
            <button
              onClick={() => setShowCreate(true)}
              className="px-3.5 py-2 rounded-xl btn-primary text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New Sprint
            </button>
          )}
        </div>
      </div>

      {/* Sprint Goal & Health Summary */}
      {sprints.length === 0 ? (
        <EmptyState
          icon={<Kanban className="w-5 h-5" />}
          title="No sprints planned yet"
          description="Create a project first, then start a sprint to organize tasks on the 7-column Scrum board."
        />
      ) : (
        <>
          {currentSprint && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-[var(--text-primary)] font-bold">
                {currentSprint.project.key}
              </span>
              <span className="text-sm font-bold">{currentSprint.name}</span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                {currentSprint.status}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Goal: {currentSprint.goal || "No sprint goal specified"} ·{" "}
              {currentSprint.startDate.slice(0, 10)} → {currentSprint.endDate.slice(0, 10)}
            </p>
          </div>
          <div className="flex items-center gap-6 text-xs">
            <div>
              <div className="text-[var(--text-muted)]">Completion</div>
              <div className="text-base font-bold text-emerald-400">
                {currentSprint.metrics.completedPoints}/{currentSprint.metrics.totalPoints} pts (
                {currentSprint.metrics.completionPct}%)
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">Blocked</div>
              <div className="text-base font-bold text-rose-400">
                {currentSprint.metrics.blockedTasks}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7-Column Drag-and-Drop Kanban Board */}
      <div className="overflow-x-auto pb-2">
        <div className="grid grid-cols-7 gap-3 min-w-[1260px]">
          {BOARD_COLUMNS.map((col) => {
            const colIssues = (currentSprint?.issues ?? []).filter(
              (i) => i.status === col.key
            );
            return (
              <div
                key={col.key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedIssueId) {
                    moveTaskToColumn(draggedIssueId, col.key);
                    setDraggedIssueId(null);
                  }
                }}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 min-h-[420px] flex flex-col"
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    {col.label}
                  </div>
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                    {colIssues.length}
                  </span>
                </div>

                <div className="space-y-2.5 flex-1">
                  {colIssues.map((issue) => (
                    <div
                      key={issue.id}
                      draggable
                      onDragStart={() => setDraggedIssueId(issue.id)}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 space-y-2 cursor-grab active:cursor-grabbing hover:border-[var(--border-strong)] transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono font-semibold text-[var(--text-primary)]">
                          {issue.key}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                          {issue.storyPoints} pts
                        </span>
                      </div>
                      <div className="text-xs font-medium leading-snug">
                        {issue.title}
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <PriorityBadge priority={issue.priority} />
                        {issue.assignee && (
                          <div
                            title={issue.assignee.fullName}
                            className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                            style={{ backgroundColor: issue.assignee.avatarColor }}
                          >
                            {issue.assignee.fullName
                              .split(" ")
                              .map((n) => n[0])
                              .slice(0, 2)
                              .join("")}
                          </div>
                        )}
                      </div>
                      {/* Accessible move fallback */}
                      <select
                        aria-label={`Move ${issue.key}`}
                        value={issue.status}
                        onChange={(e) => moveTaskToColumn(issue.id, e.target.value)}
                        className="w-full text-[10px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[var(--text-secondary)]"
                      >
                        {BOARD_COLUMNS.map((c) => (
                          <option key={c.key} value={c.key}>
                            Move → {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sprint Burndown & Velocity Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <h3 className="text-sm font-semibold mb-1">Sprint Burndown Chart</h3>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Ideal vs actual remaining story points
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={currentSprint?.burndown ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#151a26",
                    borderColor: "rgba(255,255,255,0.1)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="ideal"
                  name="Ideal Remaining"
                  stroke="#64748b"
                  strokeDasharray="4 4"
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Actual Remaining"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <h3 className="text-sm font-semibold mb-1">Sprint Velocity History</h3>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Committed vs completed story points across sprints
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={velocitySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#151a26",
                    borderColor: "rgba(255,255,255,0.1)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="committed" name="Committed Pts" fill="#6366f1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="velocity" name="Completed Velocity" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
        </>
      )}

      {/* Create Sprint Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSprint}
            className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Plan New Sprint</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs space-y-3">
              <div>
                <label className="block mb-1 font-medium">Project</label>
                <select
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
                <label className="block mb-1 font-medium">Sprint Name</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="CORE Sprint 15"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Sprint Goal</label>
                <input
                  value={newGoal}
                  onChange={(e) => setNewGoal(e.target.value)}
                  placeholder="Complete SAML SSO & latency tuning"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-medium">Start Date</label>
                  <input
                    required
                    type="date"
                    value={newStart}
                    onChange={(e) => setNewStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div>
                  <label className="block mb-1 font-medium">End Date</label>
                  <input
                    required
                    type="date"
                    value={newEnd}
                    onChange={(e) => setNewEnd(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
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
                Create Sprint
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmComplete}
        title={`Complete ${currentSprint?.name}?`}
        description="This will finalize sprint velocity points from Done tasks and move any incomplete tasks back to the Backlog."
        confirmLabel="Complete Sprint"
        onConfirm={handleCompleteSprint}
        onCancel={() => setConfirmComplete(false)}
      />
    </div>
  );
}
