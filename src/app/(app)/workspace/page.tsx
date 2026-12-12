"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  GitMerge,
  ListChecks,
  Send,
} from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import {
  CardSkeleton,
  EmptyState,
  PipelineBadge,
  PriorityBadge,
  TaskStatusBadge,
} from "@/components/ui/Badges";

interface WorkspaceTask {
  id: string;
  key: string;
  title: string;
  status: string;
  priority: string;
  storyPoints: number;
  dueDate: string | null;
  project: { id: string; key: string; name: string };
}

interface WorkspaceMR {
  id: string;
  externalIid: number;
  title: string;
  state: string;
  pipelineStatus: string;
  jiraIssueKey: string | null;
  author?: { id: string; fullName: string } | null;
  reviews: Array<{ reviewerId: string | null; status: string }>;
}

export default function WorkspacePage() {
  const { user, hasPerm, notify } = useDevSync();
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);
  const [mrs, setMrs] = useState<WorkspaceMR[]>([]);
  const [teams, setTeams] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [teamId, setTeamId] = useState("");
  const [yesterday, setYesterday] = useState("");
  const [today, setToday] = useState("");
  const [blockersText, setBlockersText] = useState("");
  const [savingStandup, setSavingStandup] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [tRes, mrRes, scRes] = await Promise.all([
        fetch("/api/tasks?mine=true"),
        fetch("/api/merge-requests"),
        fetch("/api/scrum"),
      ]);
      if (tRes.ok) {
        const td = await tRes.json();
        setTasks(td.issues ?? []);
      }
      if (mrRes.ok) {
        const md = await mrRes.json();
        setMrs(md.mergeRequests ?? []);
      }
      if (scRes.ok) {
        const sd = await scRes.json();
        setTeams(sd.teams ?? []);
        if (sd.teams?.[0]?.id) setTeamId(sd.teams[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function updateTaskStatus(taskId: string, status: string) {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(d.error || "Could not update task", "error");
      return;
    }
    notify(`Updated status to ${status}`, "success");
    loadData();
  }

  async function submitQuickStandup(e: React.FormEvent) {
    e.preventDefault();
    if (!teamId) return;
    setSavingStandup(true);
    try {
      const res = await fetch("/api/scrum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_standup",
          teamId,
          yesterday,
          today,
          blockersText,
        }),
      });
      if (res.ok) {
        notify("Daily standup saved!", "success");
        setYesterday("");
        setToday("");
        setBlockersText("");
      } else {
        const d = await res.json();
        notify(d.error || "Standup failed", "error");
      }
    } finally {
      setSavingStandup(false);
    }
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CardSkeleton rows={5} />
        <CardSkeleton rows={5} />
      </div>
    );
  }

  const myOpenMrs = mrs.filter((m) => m.author?.id === user?.id);
  const myPendingReviews = mrs.filter(
    (m) =>
      m.state === "OPENED" &&
      m.reviews.some((r) => r.reviewerId === user?.id && r.status === "PENDING")
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Welcome back, {user?.fullName}
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Personal workspace · Assigned Jira tasks, GitLab reviews, and daily standup check-in
        </p>
      </div>

      {/* Personal Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <div className="text-xs text-[var(--text-muted)]">My Active Tasks</div>
          <div className="text-2xl font-bold mt-1">
            {tasks.filter((t) => t.status !== "DONE").length}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Completed by Me</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">
            {tasks.filter((t) => t.status === "DONE").length}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <div className="text-xs text-[var(--text-muted)]">My Merge Requests</div>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1">
            {myOpenMrs.length}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Reviews Requested</div>
          <div className="text-2xl font-bold text-amber-400 mt-1">
            {myPendingReviews.length}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* My Assigned Tasks */}
        <div className="lg:col-span-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-[var(--text-primary)]" />
              My Assigned Jira Tasks
            </h2>
            <Link href="/tasks" className="text-xs text-[var(--text-primary)] hover:underline">
              Open Full Board
            </Link>
          </div>

          {tasks.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="w-5 h-5" />}
              title="No tasks assigned to you"
              description="Check the Sprint Board or Jira Tasks page to pick up tasks."
            />
          ) : (
            <div className="space-y-2.5">
              {tasks.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono font-semibold text-[var(--text-primary)]">
                        {t.key}
                      </span>
                      <PriorityBadge priority={t.priority} />
                      <TaskStatusBadge status={t.status} />
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {t.storyPoints} pts
                      </span>
                    </div>
                    <div className="text-sm font-medium mt-1 truncate">{t.title}</div>
                  </div>
                  {(hasPerm("tasks:update_own") ||
                    hasPerm("tasks:update_any") ||
                    hasPerm("tasks:qa_update")) && (
                    <select
                      value={t.status}
                      onChange={(e) => updateTaskStatus(t.id, e.target.value)}
                      className="text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 shrink-0"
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
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Standup + Code Reviews */}
        <div className="space-y-6">
          {hasPerm("standups:submit") && (
            <form
              onSubmit={submitQuickStandup}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3"
            >
              <h2 className="text-sm font-semibold">Today&apos;s Daily Standup</h2>
              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <textarea
                required
                rows={2}
                value={yesterday}
                onChange={(e) => setYesterday(e.target.value)}
                placeholder="1. What did I complete yesterday?"
                className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5"
              />
              <textarea
                required
                rows={2}
                value={today}
                onChange={(e) => setToday(e.target.value)}
                placeholder="2. What will I work on today?"
                className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5"
              />
              <textarea
                rows={2}
                value={blockersText}
                onChange={(e) => setBlockersText(e.target.value)}
                placeholder="3. Any blockers? (optional)"
                className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5"
              />
              <button
                type="submit"
                disabled={savingStandup}
                className="w-full py-2 rounded-xl btn-primary text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Send className="w-3.5 h-3.5" />
                {savingStandup ? "Submitting..." : "Submit Standup"}
              </button>
            </form>
          )}

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-violet-400" />
              Pending Code Reviews &amp; My MRs
            </h2>
            {myPendingReviews.length === 0 && myOpenMrs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No Merge Requests assigned to you right now.
              </p>
            ) : (
              <div className="space-y-2.5">
                {[...myPendingReviews, ...myOpenMrs].slice(0, 6).map((mr) => (
                  <Link
                    key={mr.id}
                    href="/merge-requests"
                    className="block p-3 rounded-xl border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-violet-400">
                        !{mr.externalIid}
                      </span>
                      <PipelineBadge status={mr.pipelineStatus} />
                    </div>
                    <div className="font-medium mt-1 truncate">{mr.title}</div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
