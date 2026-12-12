"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { CardSkeleton } from "@/components/ui/Badges";
import {
  DashboardPayload,
  ROLE_GREETING,
  RoleSpecificDashboard,
} from "@/components/dashboard/RoleDashboards";

interface DashboardResponse extends DashboardPayload {
  filters: {
    projects: Array<{ id: string; key: string; name: string }>;
    teams: Array<{ id: string; name: string }>;
    sprints: Array<{ id: string; name: string; projectKey: string; status: string }>;
    users: Array<{ id: string; fullName: string }>;
  };
}

export default function DashboardPage() {
  const { user, notify } = useDevSync();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [projectId, setProjectId] = useState("");
  const [sprintId, setSprintId] = useState("");
  const [days, setDays] = useState("14");

  const loadDashboard = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (projectId) params.set("projectId", projectId);
      if (sprintId) params.set("sprintId", sprintId);
      params.set("days", days);

      const res = await fetch(`/api/dashboard?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [projectId, sprintId, days]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleUpdateTaskStatus(taskId: string, status: string) {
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
    notify(`Updated to ${status.replace(/_/g, " ")}`, "success");
    await loadDashboard();
  }

  async function handleResolveBlocker(blockerId: string) {
    const res = await fetch(`/api/blockers/${blockerId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "RESOLVED",
        resolutionNote: "Resolved",
      }),
    });
    if (res.ok) {
      notify("Blocker resolved", "success");
      await loadDashboard();
    }
  }

  async function handleRemindStandups(userIds: string[]) {
    const res = await fetch("/api/scrum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "remind_missing", userIds }),
    });
    if (res.ok) {
      const d = await res.json();
      notify(`Sent ${d.sent} reminder(s)`, "success");
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} rows={2} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <CardSkeleton rows={6} />
          <CardSkeleton rows={6} />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const greeting = ROLE_GREETING[data.roleKey] ?? {
    title: "Overview",
    subtitle: user?.roleName ?? "Workspace",
  };

  return (
    <div className="space-y-5">
      {/* Power BI / Qlik Style Title & Compact Slicers */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{greeting.title}</h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {greeting.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 focus:outline-none focus:border-[var(--border-strong)]"
          >
            <option value="">Project: All</option>
            {data.filters.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key} — {p.name}
              </option>
            ))}
          </select>

          <select
            value={sprintId}
            onChange={(e) => setSprintId(e.target.value)}
            className="text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 focus:outline-none focus:border-[var(--border-strong)]"
          >
            <option value="">Sprint: All</option>
            {data.filters.sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 focus:outline-none focus:border-[var(--border-strong)]"
          >
            <option value="7">Window: 7d</option>
            <option value="14">Window: 14d</option>
            <option value="30">Window: 30d</option>
          </select>

          <button
            onClick={() => {
              setLoading(true);
              void loadDashboard();
            }}
            className="p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <RoleSpecificDashboard
        data={data}
        actions={{
          onUpdateTaskStatus: handleUpdateTaskStatus,
          onResolveBlocker: handleResolveBlocker,
          onRemindStandups: handleRemindStandups,
        }}
      />
    </div>
  );
}
