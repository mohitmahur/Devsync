"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertOctagon,
  ArrowLeft,
  Calendar,
  DollarSign,
  GitCommit,
  GitMerge,
  Milestone as MilestoneIcon,
  Plus,
  ShieldAlert,
} from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import {
  CardSkeleton,
  HealthBadge,
  PipelineBadge,
  TaskStatusBadge,
} from "@/components/ui/Badges";

interface ProjectDetail {
  id: string;
  key: string;
  name: string;
  description: string;
  status: string;
  healthStatus: string;
  healthScore: number;
  healthReasons: Array<{ signal: string; severity: string; penalty: number; message: string }>;
  owner?: { fullName: string; email: string } | null;
  manager?: { fullName: string; email: string } | null;
  scrumMaster?: { fullName: string; email: string } | null;
  team?: {
    name: string;
    members: Array<{
      user: {
        id: string;
        fullName: string;
        title: string;
        avatarColor: string;
        role: { name: string };
      };
    }>;
  } | null;
  budgetCents: number | null;
  spentCents: number | null;
  startDate: string | null;
  targetDate: string | null;
  activeSprint: {
    id: string;
    name: string;
    goal: string | null;
    startDate: string;
    endDate: string;
  } | null;
  milestones: Array<{
    id: string;
    title: string;
    dueDate: string;
    status: string;
  }>;
  issues: Array<{
    id: string;
    key: string;
    title: string;
    issueType: string;
    status: string;
    priority: string;
    assignee?: { fullName: string } | null;
  }>;
  blockers: Array<{
    id: string;
    title: string;
    severity: string;
    status: string;
    assignee?: { fullName: string } | null;
  }>;
  mergeRequests: Array<{
    id: string;
    externalIid: number;
    title: string;
    state: string;
    pipelineStatus: string;
    jiraIssueKey: string | null;
    author?: { fullName: string } | null;
  }>;
  recentCommits: Array<{
    id: string;
    shortSha: string;
    message: string;
    authorName: string;
    committedAt: string;
  }>;
  upcomingDeadlines: Array<{
    type: string;
    title: string;
    dueDate: string;
    status: string;
  }>;
  activities: Array<{
    id: string;
    summary: string;
    createdAt: string;
    actor?: { fullName: string } | null;
  }>;
  metrics: {
    totalIssues: number;
    doneIssues: number;
    completionPct: number;
    openBugsCount: number;
    overdueCount: number;
    openMrsCount: number;
    mergedMrsCount: number;
    failedPipelinesCount: number;
    commitsCount: number;
  };
}

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const { hasPerm, notify } = useDevSync();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDate, setMilestoneDate] = useState("");

  const loadProject = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${params.id}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setProject(d.project);
      }
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/projects/${params.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: milestoneTitle, dueDate: milestoneDate }),
    });
    if (res.ok) {
      notify("Milestone added", "success");
      setMilestoneTitle("");
      setMilestoneDate("");
      loadProject();
    }
  }

  if (loading) return <CardSkeleton rows={8} />;
  if (!project) {
    return (
      <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
        Project not found.
      </div>
    );
  }

  const bugs = project.issues.filter(
    (i) => i.issueType === "BUG" && i.status !== "DONE"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Projects
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-sm font-mono font-bold px-2.5 py-1 rounded-lg bg-indigo-500/15 text-[var(--text-primary)]">
              {project.key}
            </span>
            <h1 className="text-2xl font-bold tracking-tight">{project.name}</h1>
            <HealthBadge status={project.healthStatus} score={project.healthScore} />
          </div>
          <p className="text-sm text-[var(--text-secondary)] mt-2 max-w-3xl">
            {project.description}
          </p>
        </div>

        <div className="flex gap-2">
          <Link
            href={`/tasks?projectId=${project.id}`}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-medium hover:border-[var(--border-strong)]"
          >
            Jira Issues ({project.metrics.totalIssues})
          </Link>
          <Link
            href={`/sprints`}
            className="px-3.5 py-2 rounded-xl btn-primary text-xs font-semibold"
          >
            Open Sprint Board
          </Link>
        </div>
      </div>

      {/* Why Project Has Its Current Health Status */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center gap-2 text-sm font-semibold mb-3">
          <ShieldAlert className="w-4 h-4 text-[var(--text-primary)]" />
          Project Health Diagnostics ({project.healthStatus} · {project.healthScore}/100)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(project.healthReasons ?? []).map((r, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-xl border text-xs ${
                r.severity === "critical"
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-200"
                  : r.severity === "warning"
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-200"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
              }`}
            >
              <div className="font-semibold flex justify-between">
                <span>{r.signal.replace(/_/g, " ").toUpperCase()}</span>
                {r.penalty > 0 && <span>-{r.penalty} pts</span>}
              </div>
              <p className="mt-1 opacity-90">{r.message}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Leadership, Timeline, Current Sprint, Budget */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2 text-xs">
          <div className="text-[var(--text-muted)] font-semibold uppercase tracking-wider text-[10px]">
            Leadership
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Project Owner: </span>
            <strong>{project.owner?.fullName ?? "—"}</strong>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Project Manager: </span>
            <strong>{project.manager?.fullName ?? "—"}</strong>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">Scrum Master: </span>
            <strong>{project.scrumMaster?.fullName ?? "—"}</strong>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2 text-xs">
          <div className="text-[var(--text-muted)] font-semibold uppercase tracking-wider text-[10px] flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            Timeline &amp; Current Sprint
          </div>
          <div>
            Start:{" "}
            <strong>
              {project.startDate ? project.startDate.slice(0, 10) : "—"}
            </strong>
          </div>
          <div>
            Target:{" "}
            <strong>
              {project.targetDate ? project.targetDate.slice(0, 10) : "—"}
            </strong>
          </div>
          <div>
            Active Sprint:{" "}
            <strong className="text-[var(--text-primary)]">
              {project.activeSprint?.name ?? "None"}
            </strong>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2 text-xs">
          <div className="text-[var(--text-muted)] font-semibold uppercase tracking-wider text-[10px]">
            Delivery &amp; Engineering
          </div>
          <div>
            Tasks:{" "}
            <strong>
              {project.metrics.doneIssues}/{project.metrics.totalIssues} (
              {project.metrics.completionPct}%)
            </strong>
          </div>
          <div>
            GitLab:{" "}
            <strong>
              {project.metrics.commitsCount} commits · {project.metrics.openMrsCount} open MRs
            </strong>
          </div>
          <div>
            Open Bugs / Overdue:{" "}
            <strong className="text-amber-400">
              {project.metrics.openBugsCount} bugs · {project.metrics.overdueCount} overdue
            </strong>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2 text-xs">
          <div className="text-[var(--text-muted)] font-semibold uppercase tracking-wider text-[10px] flex items-center gap-1">
            <DollarSign className="w-3.5 h-3.5" />
            Budget &amp; Risk Signals
          </div>
          {project.budgetCents !== null ? (
            <>
              <div>
                Budget:{" "}
                <strong>${(project.budgetCents / 100).toLocaleString()}</strong>
              </div>
              <div>
                Spent:{" "}
                <strong>
                  ${((project.spentCents ?? 0) / 100).toLocaleString()}
                </strong>
              </div>
            </>
          ) : (
            <div className="text-[var(--text-muted)]">
              Budget restricted to Project Owner / PM / Admin
            </div>
          )}
          <div>
            Failed Pipelines:{" "}
            <strong
              className={
                project.metrics.failedPipelinesCount > 0
                  ? "text-rose-400"
                  : "text-emerald-400"
              }
            >
              {project.metrics.failedPipelinesCount}
            </strong>
          </div>
        </div>
      </div>

      {/* Main Unified Sections Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Blockers & Bugs */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-rose-400" />
            Blockers &amp; Open Bugs
          </h3>
          <div className="space-y-2">
            {project.blockers.map((b) => (
              <div
                key={b.id}
                className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs"
              >
                <div className="flex justify-between font-semibold">
                  <span>{b.title}</span>
                  <span className="text-rose-400">{b.severity}</span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1">
                  Status: {b.status} · Owner: {b.assignee?.fullName ?? "Unassigned"}
                </div>
              </div>
            ))}
            {bugs.map((bug) => (
              <div
                key={bug.id}
                className="p-3 rounded-xl border border-[var(--border-subtle)] text-xs flex justify-between items-center gap-2"
              >
                <div className="truncate">
                  <span className="font-mono text-amber-400 mr-1.5">{bug.key}</span>
                  {bug.title}
                </div>
                <TaskStatusBadge status={bug.status} />
              </div>
            ))}
          </div>
        </div>

        {/* GitLab MRs & Commits */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-violet-400" />
            GitLab Merge Requests &amp; Commits
          </h3>
          <div className="space-y-2.5">
            {project.mergeRequests.map((mr) => (
              <div
                key={mr.id}
                className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-violet-400">
                    !{mr.externalIid} ({mr.state})
                  </span>
                  <PipelineBadge status={mr.pipelineStatus} />
                </div>
                <div className="font-medium truncate">{mr.title}</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  By {mr.author?.fullName ?? "Unknown"}
                  {mr.jiraIssueKey ? ` · Linked: ${mr.jiraIssueKey}` : ""}
                </div>
              </div>
            ))}
            {project.recentCommits.slice(0, 4).map((c) => (
              <div
                key={c.id}
                className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] pt-1"
              >
                <GitCommit className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="font-mono text-sky-400">{c.shortSha}</span>
                <span className="truncate">{c.message}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Team Members, Milestones & Upcoming Deadlines */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <MilestoneIcon className="w-4 h-4 text-emerald-400" />
            Milestones &amp; Upcoming Deadlines
          </h3>
          <div className="space-y-2">
            {project.upcomingDeadlines.map((d, i) => (
              <div
                key={i}
                className="p-2.5 rounded-xl border border-[var(--border-subtle)] text-xs flex justify-between items-center gap-2"
              >
                <div className="truncate">
                  <span className="font-mono text-[var(--text-primary)] mr-1.5">{d.type}</span>
                  {d.title}
                </div>
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                  {new Date(d.dueDate).toISOString().slice(0, 10)}
                </span>
              </div>
            ))}
          </div>

          {hasPerm("milestones:manage") && (
            <form onSubmit={addMilestone} className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
              <div className="text-xs font-semibold">Add Milestone</div>
              <input
                required
                value={milestoneTitle}
                onChange={(e) => setMilestoneTitle(e.target.value)}
                placeholder="Milestone title"
                className="w-full px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
              />
              <div className="flex gap-2">
                <input
                  required
                  type="date"
                  value={milestoneDate}
                  onChange={(e) => setMilestoneDate(e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl btn-primary text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </form>
          )}

          <div className="pt-3 border-t border-[var(--border-subtle)]">
            <div className="text-xs font-semibold mb-2">
              Squad ({project.team?.name ?? "Unassigned"})
            </div>
            <div className="flex flex-wrap gap-2">
              {(project.team?.members ?? []).map((m) => (
                <span
                  key={m.user.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: m.user.avatarColor }}
                  />
                  {m.user.fullName}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Project Activity */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
        <h3 className="text-sm font-semibold mb-3">Recent Project Activity</h3>
        <div className="space-y-2">
          {project.activities.map((a) => (
            <div
              key={a.id}
              className="text-xs flex items-center justify-between py-2 border-b border-[var(--border-subtle)] last:border-0"
            >
              <span>
                <strong>{a.actor?.fullName ?? "System"}:</strong> {a.summary}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                {new Date(a.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
