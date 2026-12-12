"use client";

import React, { useEffect, useState } from "react";
import { GitBranch, GitCommit, Info } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CardSkeleton } from "@/components/ui/Badges";

interface GitLabData {
  repositories: Array<{
    id: string;
    name: string;
    pathWithNamespace: string;
    defaultBranch: string;
    lastSyncedAt: string | null;
    project: { key: string; name: string };
    _count: { commits: number; mergeRequests: number };
  }>;
  commits: Array<{
    id: string;
    shortSha: string;
    message: string;
    authorName: string;
    branch: string;
    additions: number;
    deletions: number;
    jiraIssueKey: string | null;
    committedAt: string;
    repository: { name: string };
  }>;
  developerMetrics: Array<{
    userId: string;
    fullName: string;
    roleName: string;
    avatarColor: string;
    commitsCount: number;
    mrsRaised: number;
    mrsMerged: number;
    pendingMrs: number;
    reviewsCompleted: number;
    pendingCodeReviews: number;
    failedPipelines: number;
    avgReviewHours: number | null;
  }>;
  activityOverTime: Array<{
    date: string;
    commits: number;
    mrs: number;
    reviews: number;
  }>;
}

export default function GitLabActivityPage() {
  const [data, setData] = useState<GitLabData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/gitlab", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <CardSkeleton rows={7} />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          GitLab Engineering Activity
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Multi-signal code collaboration, repository commits, pipelines, and review participation
        </p>
      </div>

      {/* Fair Multi-Signal Notice */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
        <Info className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5" />
        <div>
          <strong className="text-[var(--text-primary)]">Fair Engineering Intelligence:</strong> DevSync combines code
          reviews completed, review turnaround time, MR merge throughput, and
          pipeline reliability alongside commits.
        </div>
      </div>

      {/* Multi-Signal Developer Activity Table */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-x-auto">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
          <h2 className="text-sm font-semibold">Developer Contribution Signals</h2>
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] text-[10px] uppercase">
              <th className="p-3.5">Engineer</th>
              <th className="p-3.5">Commits</th>
              <th className="p-3.5">MRs Raised</th>
              <th className="p-3.5">MRs Merged</th>
              <th className="p-3.5">Pending MRs</th>
              <th className="p-3.5">Reviews Given</th>
              <th className="p-3.5">Pending Reviews</th>
              <th className="p-3.5">Avg Review Time</th>
              <th className="p-3.5">Failed Pipelines</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {data.developerMetrics.map((m) => (
              <tr key={m.userId} className="hover:bg-[var(--bg-hover)]">
                <td className="p-3.5 font-medium flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: m.avatarColor }}
                  />
                  <div>
                    <div>{m.fullName}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {m.roleName}
                    </div>
                  </div>
                </td>
                <td className="p-3.5">{m.commitsCount}</td>
                <td className="p-3.5">{m.mrsRaised}</td>
                <td className="p-3.5 text-emerald-400 font-semibold">{m.mrsMerged}</td>
                <td className="p-3.5">{m.pendingMrs}</td>
                <td className="p-3.5 text-[var(--text-primary)] font-semibold">
                  {m.reviewsCompleted}
                </td>
                <td className="p-3.5 text-amber-400">{m.pendingCodeReviews}</td>
                <td className="p-3.5">
                  {m.avgReviewHours !== null ? `${m.avgReviewHours}h` : "—"}
                </td>
                <td className="p-3.5">
                  <span
                    className={
                      m.failedPipelines > 0 ? "text-rose-400 font-semibold" : ""
                    }
                  >
                    {m.failedPipelines}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Activity Chart */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5">
          <h3 className="text-sm font-semibold mb-1">
            7-Day Development Activity Trend
          </h3>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Commits, MRs, and Code Reviews over time
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.activityOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} />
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
                <Bar dataKey="commits" name="Commits" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="mrs" name="MRs Raised" fill="#a855f7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="reviews" name="Code Reviews" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Connected Repositories */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[var(--text-primary)]" />
            Connected GitLab Repositories
          </h3>
          {data.repositories.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">
              No GitLab repositories synced yet. Connect GitLab in Integrations.
            </p>
          ) : data.repositories.map((repo) => (
            <div
              key={repo.id}
              className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 flex items-center justify-between text-xs"
            >
              <div>
                <div className="font-semibold">{repo.pathWithNamespace}</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Project: {repo.project.key} · Default branch:{" "}
                  <span className="font-mono">{repo.defaultBranch}</span>
                </div>
              </div>
              <div className="text-right text-[11px]">
                <div>{repo._count.commits} commits</div>
                <div className="text-[var(--text-primary)]">{repo._count.mergeRequests} MRs</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Commit Feed */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <GitCommit className="w-4 h-4 text-sky-400" />
          Recent Commits
        </h3>
        <div className="divide-y divide-[var(--border-subtle)]">
          {data.commits.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">
              No commits synced yet.
            </p>
          ) : data.commits.slice(0, 12).map((c) => (
            <div
              key={c.id}
              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-sky-400 shrink-0">{c.shortSha}</span>
                <span className="truncate font-medium">{c.message}</span>
                {c.jiraIssueKey && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-primary)] font-mono text-[10px] shrink-0">
                    {c.jiraIssueKey}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] shrink-0">
                {c.authorName} · {c.repository.name} (+{c.additions}/-{c.deletions})
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
