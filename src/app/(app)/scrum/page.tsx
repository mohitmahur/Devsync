"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  BellRing,
  CheckCircle2,
  Plus,
  Send,
  Users,
} from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { CardSkeleton } from "@/components/ui/Badges";

interface StandupItem {
  id: string;
  yesterday: string;
  today: string;
  blockersText: string | null;
  hasBlocker: boolean;
  submittedAt: string;
  user: { id: string; fullName: string; avatarColor: string; title: string };
  team: { id: string; name: string };
}

interface BlockerItem {
  id: string;
  title: string;
  description: string;
  severity: string;
  status: string;
  resolutionNote: string | null;
  project: { id: string; key: string; name: string };
  issue?: { key: string } | null;
  assignee?: { id: string; fullName: string } | null;
  reporter?: { fullName: string } | null;
}

interface RetroItem {
  id: string;
  title: string;
  meetingDate: string;
  wentWell: string[];
  toImprove: string[];
  actionItems: Array<{ owner: string; task: string }>;
  project: { key: string; name: string };
}

export default function ScrumPage() {
  const { hasPerm, notify } = useDevSync();
  const [teams, setTeams] = useState<Array<{ id: string; name: string }>>([]);
  const [projects, setProjects] = useState<Array<{ id: string; key: string; name: string }>>([]);
  const [standups, setStandups] = useState<StandupItem[]>([]);
  const [missing, setMissing] = useState<Array<{ id: string; fullName: string; teamName: string }>>([]);
  const [blockers, setBlockers] = useState<BlockerItem[]>([]);
  const [retros, setRetros] = useState<RetroItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"standups" | "blockers" | "retros">("standups");

  const [teamId, setTeamId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [yesterday, setYesterday] = useState("");
  const [today, setToday] = useState("");
  const [blockersText, setBlockersText] = useState("");

  const [blockerTitle, setBlockerTitle] = useState("");
  const [blockerDesc, setBlockerDesc] = useState("");
  const [blockerSeverity, setBlockerSeverity] = useState("HIGH");

  const loadScrum = useCallback(async () => {
    try {
      const res = await fetch("/api/scrum", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setTeams(d.teams ?? []);
        setProjects(d.projects ?? []);
        setStandups(d.standups ?? []);
        setMissing(d.missingStandupMembers ?? []);
        setBlockers(d.blockers ?? []);
        setRetros(d.retrospectives ?? []);
        if (!teamId && d.teams?.[0]?.id) setTeamId(d.teams[0].id);
        if (!projectId && d.projects?.[0]?.id) setProjectId(d.projects[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [teamId, projectId]);

  useEffect(() => {
    loadScrum();
  }, [loadScrum]);

  async function submitStandup(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/scrum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_standup",
        teamId,
        projectId: projectId || null,
        yesterday,
        today,
        blockersText,
      }),
    });
    if (res.ok) {
      notify("Daily standup update recorded", "success");
      setYesterday("");
      setToday("");
      setBlockersText("");
      loadScrum();
    } else {
      const d = await res.json();
      notify(d.error || "Failed to submit standup", "error");
    }
  }

  async function sendStandupReminders() {
    if (missing.length === 0) return;
    const res = await fetch("/api/scrum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "remind_missing",
        userIds: missing.map((m) => m.id),
      }),
    });
    if (res.ok) {
      const d = await res.json();
      notify(`Sent standup reminders to ${d.sent} team member(s)`, "success");
    }
  }

  async function createBlocker(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/scrum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_blocker",
        projectId,
        title: blockerTitle,
        description: blockerDesc,
        severity: blockerSeverity,
      }),
    });
    if (res.ok) {
      notify("Blocker logged & Scrum Master notified", "success");
      setBlockerTitle("");
      setBlockerDesc("");
      loadScrum();
    }
  }

  async function resolveBlocker(id: string) {
    const res = await fetch(`/api/blockers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: "RESOLVED",
        resolutionNote: "Resolved and verified in DevSync Scrum view.",
      }),
    });
    if (res.ok) {
      notify("Blocker marked resolved & project health recalculated", "success");
      loadScrum();
    }
  }

  if (loading && standups.length === 0) return <CardSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Scrum &amp; Daily Standups</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Daily standup check-ins, missing update reminders, blocker resolution, and retrospectives
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[var(--bg-card)] p-1 rounded-xl border border-[var(--border-subtle)] self-start">
          {(["standups", "blockers", "retros"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                tab === t
                  ? "btn-primary"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t === "retros" ? "Retrospectives" : t}
            </button>
          ))}
        </div>
      </div>

      {tab === "standups" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Submit Standup + Missing Check-ins */}
          <div className="space-y-6">
            {hasPerm("standups:submit") && (
              <form
                onSubmit={submitStandup}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3"
              >
                <h2 className="text-sm font-semibold">Submit Daily Standup</h2>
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
                  placeholder="3. Do I have any blockers?"
                  className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl btn-primary text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  Post Standup
                </button>
              </form>
            )}

            {/* Missing Standups */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-400" />
                  Missing Today ({missing.length})
                </h3>
                {hasPerm("scrum:manage") && missing.length > 0 && (
                  <button
                    onClick={sendStandupReminders}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 flex items-center gap-1"
                  >
                    <BellRing className="w-3 h-3" />
                    Remind All
                  </button>
                )}
              </div>
              {missing.length === 0 ? (
                <p className="text-xs text-emerald-400">
                  All team members have submitted today&apos;s standup!
                </p>
              ) : (
                <div className="space-y-2">
                  {missing.map((m) => (
                    <div
                      key={m.id}
                      className="p-2.5 rounded-xl border border-[var(--border-subtle)] text-xs flex justify-between"
                    >
                      <span className="font-medium">{m.fullName}</span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {m.teamName}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* All Team Updates Feed */}
          <div className="lg:col-span-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
            <h2 className="text-sm font-semibold">Team Daily Standup Updates</h2>
            {standups.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-8 text-center">
                No standup updates submitted yet.
              </p>
            ) : (
            <div className="space-y-3">
              {standups.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                        style={{ backgroundColor: s.user.avatarColor }}
                      >
                        {s.user.fullName
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")}
                      </span>
                      <span className="font-semibold">{s.user.fullName}</span>
                      <span className="text-[var(--text-muted)]">· {s.team.name}</span>
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {new Date(s.submittedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                    <div>
                      <div className="text-[10px] uppercase text-[var(--text-muted)] font-semibold">
                        Yesterday
                      </div>
                      <p className="mt-0.5 text-[var(--text-secondary)]">
                        {s.yesterday}
                      </p>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--text-muted)] font-semibold">
                        Today
                      </div>
                      <p className="mt-0.5 text-[var(--text-primary)]">{s.today}</p>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--text-muted)] font-semibold">
                        Blockers
                      </div>
                      <p
                        className={`mt-0.5 ${
                          s.hasBlocker ? "text-rose-400 font-medium" : "text-emerald-400"
                        }`}
                      >
                        {s.blockersText || "None"}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>
        </div>
      )}

      {tab === "blockers" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {hasPerm("blockers:create") && (
            <form
              onSubmit={createBlocker}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3 h-fit"
            >
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Plus className="w-4 h-4 text-rose-400" />
                Log New Blocker
              </h2>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key} — {p.name}
                  </option>
                ))}
              </select>
              <input
                required
                value={blockerTitle}
                onChange={(e) => setBlockerTitle(e.target.value)}
                placeholder="Blocker summary..."
                className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              />
              <textarea
                required
                rows={3}
                value={blockerDesc}
                onChange={(e) => setBlockerDesc(e.target.value)}
                placeholder="Impact & dependency details..."
                className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5"
              />
              <select
                value={blockerSeverity}
                onChange={(e) => setBlockerSeverity(e.target.value)}
                className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((s) => (
                  <option key={s} value={s}>
                    Severity: {s}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
              >
                Raise Blocker
              </button>
            </form>
          )}

          <div className="lg:col-span-2 space-y-3">
            {blockers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-8 text-center text-xs text-[var(--text-muted)]">
                No blockers logged yet.
              </div>
            ) : blockers.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <AlertOctagon
                      className={`w-4 h-4 ${
                        b.status === "RESOLVED" ? "text-emerald-400" : "text-rose-400"
                      }`}
                    />
                    <span className="text-xs font-mono text-[var(--text-primary)]">
                      {b.project.key}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 font-semibold">
                      {b.severity}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-[var(--bg-elevated)]">
                      {b.status}
                    </span>
                  </div>
                  <div className="text-sm font-semibold">{b.title}</div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {b.description}
                  </p>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Owner: {b.assignee?.fullName ?? "Unassigned"} · Reported by{" "}
                    {b.reporter?.fullName ?? "Team"}
                  </div>
                </div>
                {hasPerm("blockers:manage") && b.status !== "RESOLVED" && (
                  <button
                    onClick={() => resolveBlocker(b.id)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Resolve
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "retros" && (
        retros.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-8 text-center text-xs text-[var(--text-muted)]">
            No sprint retrospectives recorded yet.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {retros.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4 text-xs"
            >
              <div className="flex justify-between items-center">
                <div>
                  <span className="font-mono text-[var(--text-primary)]">{r.project.key}</span>
                  <h3 className="text-base font-bold">{r.title}</h3>
                </div>
                <span className="text-[var(--text-muted)]">
                  {new Date(r.meetingDate).toLocaleDateString()}
                </span>
              </div>
              <div>
                <div className="font-semibold text-emerald-400 mb-1">Went Well</div>
                {(r.wentWell ?? []).map((item, idx) => (
                  <p key={idx} className="text-[var(--text-secondary)]">
                    • {item}
                  </p>
                ))}
              </div>
              <div>
                <div className="font-semibold text-amber-400 mb-1">To Improve</div>
                {(r.toImprove ?? []).map((item, idx) => (
                  <p key={idx} className="text-[var(--text-secondary)]">
                    • {item}
                  </p>
                ))}
              </div>
              <div>
                <div className="font-semibold text-[var(--text-primary)] mb-1">Action Items</div>
                {(r.actionItems ?? []).map((ai, idx) => (
                  <p key={idx} className="text-[var(--text-primary)]">
                    • <strong>{ai.owner}:</strong> {ai.task}
                  </p>
                ))}
              </div>
            </div>
          ))}
        </div>
        )
      )}
    </div>
  );
}
