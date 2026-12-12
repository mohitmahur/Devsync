"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FolderKanban, Plus, X } from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { CardSkeleton, EmptyState, HealthBadge } from "@/components/ui/Badges";

interface ProjectCard {
  id: string;
  key: string;
  name: string;
  description: string;
  status: string;
  healthStatus: string;
  healthScore: number;
  healthReasons: Array<{ message: string }>;
  owner?: { fullName: string } | null;
  manager?: { fullName: string } | null;
  scrumMaster?: { fullName: string } | null;
  team?: { id: string; name: string } | null;
  activeSprint?: { id: string; name: string } | null;
  budgetCents?: number | null;
  spentCents?: number | null;
  targetDate?: string | null;
  isDemo: boolean;
  stats: {
    totalTasks: number;
    doneTasks: number;
    completionPct: number;
    openBlockers: number;
    openMrs: number;
    openBugs: number;
    overdueTasks: number;
  };
}

export default function ProjectsPage() {
  const { hasPerm, notify } = useDevSync();
  const [projects, setProjects] = useState<ProjectCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [creating, setCreating] = useState(false);

  const loadProjects = useCallback(async () => {
    try {
      const res = await fetch("/api/projects", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: key.toUpperCase().trim(),
          name,
          description,
          targetDate: targetDate || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        notify(d.error || "Failed to create project", "error");
        return;
      }
      notify(`Created project ${d.project.key}`, "success");
      setShowCreate(false);
      setKey("");
      setName("");
      setDescription("");
      loadProjects();
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects Portfolio</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Unified engineering health, delivery progress, Jira scope, and GitLab telemetry
          </p>
        </div>
        {hasPerm("projects:write") && (
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 rounded-xl btn-primary text-xs font-semibold flex items-center gap-2 self-start"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-5 h-5" />}
          title="No projects yet"
          description="Create your first project or connect Jira / GitLab in Integrations to import projects automatically."
          action={
            hasPerm("projects:write") ? (
              <button
                onClick={() => setShowCreate(true)}
                className="px-4 py-2 rounded-xl btn-primary text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Create First Project
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {projects.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-[var(--text-muted)]">
                        {p.key}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold mt-1">{p.name}</h2>
                  </div>
                  <HealthBadge status={p.healthStatus} score={p.healthScore} />
                </div>

                <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                  {p.description}
                </p>

                {/* Progress Bar */}
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[var(--text-muted)]">Task Completion</span>
                    <span className="font-semibold">
                      {p.stats.doneTasks}/{p.stats.totalTasks} ({p.stats.completionPct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-all"
                      style={{ width: `${p.stats.completionPct}%` }}
                    />
                  </div>
                </div>

                {/* Key Counters */}
                <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                  <div className="p-2 rounded-xl bg-[var(--bg-elevated)]/60">
                    <div className="text-sm font-bold">{p.stats.openMrs}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Open MRs</div>
                  </div>
                  <div className="p-2 rounded-xl bg-[var(--bg-elevated)]/60">
                    <div className="text-sm font-bold text-amber-400">
                      {p.stats.openBugs}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">Bugs</div>
                  </div>
                  <div className="p-2 rounded-xl bg-[var(--bg-elevated)]/60">
                    <div className="text-sm font-bold text-rose-400">
                      {p.stats.openBlockers}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">Blockers</div>
                  </div>
                  <div className="p-2 rounded-xl bg-[var(--bg-elevated)]/60">
                    <div className="text-sm font-bold text-orange-400">
                      {p.stats.overdueTasks}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">Overdue</div>
                  </div>
                </div>

                {/* Health Reason Preview */}
                {Array.isArray(p.healthReasons) && p.healthReasons[0] && (
                  <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)]/40 border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
                    <strong>Health Signal:</strong> {p.healthReasons[0].message}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
                <div className="text-[11px] text-[var(--text-muted)]">
                  Sprint: {p.activeSprint?.name ?? "None active"}
                </div>
                <Link
                  href={`/projects/${p.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:text-indigo-300"
                >
                  Unified Overview
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Project Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <FolderKanban className="w-5 h-5 text-[var(--text-primary)]" />
                Create Project
              </h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Key</label>
                <input
                  required
                  maxLength={10}
                  value={key}
                  onChange={(e) => setKey(e.target.value.toUpperCase())}
                  placeholder="FIN"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium mb-1">Project Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="FinOps Billing Platform"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Description</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Scope, objectives, and architecture..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Target Delivery Date</label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-sm"
              />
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
                disabled={creating}
                className="px-4 py-2 rounded-xl text-xs font-semibold btn-primary"
              >
                {creating ? "Creating..." : "Create Project"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
