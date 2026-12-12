"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, GitMerge, Link2, MessageCircle, XCircle } from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { CardSkeleton, EmptyState, PipelineBadge } from "@/components/ui/Badges";

interface MRItem {
  id: string;
  externalIid: number;
  title: string;
  description: string | null;
  sourceBranch: string;
  targetBranch: string;
  state: string;
  approvalsCount: number;
  approvalsRequired: number;
  commentsCount: number;
  pipelineStatus: string;
  jiraIssueKey: string | null;
  createdAt: string;
  project: { id: string; key: string; name: string };
  repository: { name: string };
  author?: { id: string; fullName: string; avatarColor: string } | null;
  issue?: { id: string; key: string; title: string; status: string } | null;
  reviews: Array<{
    id: string;
    status: string;
    comment: string | null;
    reviewer?: { id: string; fullName: string } | null;
  }>;
}

export default function MergeRequestsPage() {
  const { hasPerm, notify } = useDevSync();
  const [mrs, setMrs] = useState<MRItem[]>([]);
  const [users, setUsers] = useState<Array<{ id: string; fullName: string }>>([]);
  const [stateFilter, setStateFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const loadMrs = useCallback(async () => {
    try {
      const qs = stateFilter ? `?state=${stateFilter}` : "";
      const [mrRes, uRes] = await Promise.all([
        fetch(`/api/merge-requests${qs}`, { cache: "no-store" }),
        fetch("/api/users"),
      ]);
      if (mrRes.ok) {
        const d = await mrRes.json();
        setMrs(d.mergeRequests ?? []);
      }
      if (uRes.ok) {
        const ud = await uRes.json();
        setUsers(ud.users ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [stateFilter]);

  useEffect(() => {
    loadMrs();
  }, [loadMrs]);

  async function mrAction(mrId: string, payload: Record<string, unknown>) {
    const res = await fetch(`/api/merge-requests/${mrId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(d.error || "Action failed", "error");
      return;
    }
    notify("Merge Request updated", "success");
    loadMrs();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Merge Requests &amp; Reviews</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Track GitLab MRs, CI pipelines, approvals, code review assignments, and Jira links
          </p>
        </div>

        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 self-start"
        >
          <option value="">All States</option>
          <option value="OPENED">Opened</option>
          <option value="MERGED">Merged</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>

      {loading ? (
        <CardSkeleton rows={6} />
      ) : mrs.length === 0 ? (
        <EmptyState
          icon={<GitMerge className="w-5 h-5" />}
          title="No Merge Requests synced yet"
          description="Connect GitLab in Integrations or configure a GitLab webhook to track Merge Requests and code reviews."
        />
      ) : (
        <div className="space-y-4">
          {mrs.map((mr) => (
            <div
              key={mr.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-bold text-violet-400">
                      !{mr.externalIid}
                    </span>
                    <span className="text-xs font-mono text-[var(--text-primary)]">
                      {mr.project.key}
                    </span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                        mr.state === "MERGED"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : mr.state === "CLOSED"
                          ? "bg-slate-500/15 text-slate-400"
                          : "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      }`}
                    >
                      {mr.state}
                    </span>
                    <PipelineBadge status={mr.pipelineStatus} />
                    {mr.jiraIssueKey && (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono">
                        <Link2 className="w-3 h-3" />
                        {mr.jiraIssueKey}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-semibold">{mr.title}</h3>
                  <div className="text-xs text-[var(--text-muted)]">
                    {mr.repository.name} ·{" "}
                    <span className="font-mono">{mr.sourceBranch}</span> →{" "}
                    <span className="font-mono">{mr.targetBranch}</span> · Author:{" "}
                    {mr.author?.fullName ?? "Unknown"} · Approvals:{" "}
                    <strong>
                      {mr.approvalsCount}/{mr.approvalsRequired}
                    </strong>{" "}
                    · <MessageCircle className="w-3 h-3 inline" /> {mr.commentsCount}
                  </div>
                </div>

                {mr.state === "OPENED" && hasPerm("mr:review") && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() =>
                        mrAction(mr.id, {
                          action: "submit_review",
                          status: "APPROVED",
                          comment: "Approved in DevSync code review.",
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      onClick={() =>
                        mrAction(mr.id, {
                          action: "submit_review",
                          status: "CHANGES_REQUESTED",
                          comment: "Requested changes in DevSync review.",
                        })
                      }
                      className="px-3 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300 text-xs font-semibold flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Request Changes
                    </button>
                    <button
                      onClick={() => mrAction(mr.id, { action: "merge" })}
                      className="px-3 py-1.5 rounded-xl btn-primary text-xs font-semibold flex items-center gap-1"
                    >
                      <GitMerge className="w-3.5 h-3.5" />
                      Merge
                    </button>
                  </div>
                )}
              </div>

              {/* Reviewers & Assign Reviewer */}
              <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[var(--text-muted)]">Reviewers:</span>
                  {mr.reviews.length === 0 ? (
                    <span className="text-[var(--text-muted)]">None assigned</span>
                  ) : (
                    mr.reviews.map((r) => (
                      <span
                        key={r.id}
                        className={`px-2 py-0.5 rounded-full text-[11px] border ${
                          r.status === "APPROVED"
                            ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                            : r.status === "CHANGES_REQUESTED"
                            ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
                            : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {r.reviewer?.fullName ?? "Reviewer"} ({r.status})
                      </span>
                    ))
                  )}
                </div>

                {hasPerm("mr:assign_reviewer") && mr.state === "OPENED" && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const existingIds = mr.reviews
                        .map((r) => r.reviewer?.id)
                        .filter((x): x is string => Boolean(x));
                      const next = Array.from(
                        new Set([...existingIds, e.target.value])
                      );
                      mrAction(mr.id, {
                        action: "assign_reviewers",
                        reviewerIds: next,
                      });
                      e.target.value = "";
                    }}
                    className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1"
                  >
                    <option value="">+ Assign Reviewer</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
