"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, Save, Shield, Sliders, SunMoon } from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { CardSkeleton } from "@/components/ui/Badges";

export default function SettingsPage() {
  const { user, theme, setTheme, hasPerm, refreshUser, notify } = useDevSync();
  const [orgName, setOrgName] = useState("");
  const [staleHours, setStaleHours] = useState(48);
  const [overduePenalty, setOverduePenalty] = useState(7);
  const [criticalBlockerPenalty, setCriticalBlockerPenalty] = useState(18);
  const [healthyThreshold, setHealthyThreshold] = useState(80);
  const [loading, setLoading] = useState(true);

  const [inApp, setInApp] = useState(true);
  const [emailReady, setEmailReady] = useState(true);
  const [slackReady, setSlackReady] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setOrgName(d.organization?.name ?? "");
        const r = d.organization?.healthRules ?? {};
        setStaleHours(r.staleTaskHours ?? 48);
        setOverduePenalty(r.overduePenaltyPerTask ?? 7);
        setCriticalBlockerPenalty(r.criticalBlockerPenalty ?? 18);
        setHealthyThreshold(r.healthyThreshold ?? 80);
      }
      if (user?.notificationPrefs) {
        setInApp(user.notificationPrefs.inApp !== false);
        setEmailReady(Boolean(user.notificationPrefs.emailReady));
        setSlackReady(Boolean(user.notificationPrefs.slackReady));
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function saveNotifPrefs(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        notificationPrefs: { inApp, emailReady, slackReady },
      }),
    });
    if (res.ok) {
      await refreshUser();
      notify("Notification preferences saved", "success");
    }
  }

  async function saveOrgSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: orgName,
        healthRules: {
          staleTaskHours: Number(staleHours),
          overduePenaltyPerTask: Number(overduePenalty),
          criticalBlockerPenalty: Number(criticalBlockerPenalty),
          healthyThreshold: Number(healthyThreshold),
        },
      }),
    });
    if (res.ok) {
      await refreshUser();
      notify("Organization settings & health rules recalculated", "success");
    } else {
      const d = await res.json();
      notify(d.error || "Failed to update settings", "error");
    }
  }

  if (loading) return <CardSkeleton rows={6} />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Workspace Settings</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Configure appearance, notification channels, organization isolation, and Project Health scoring rules
        </p>
      </div>

      {/* Theme Appearance */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <SunMoon className="w-5 h-5 text-[var(--text-primary)]" />
          <div>
            <h2 className="text-sm font-semibold">Interface Theme</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Default enterprise dark theme with crisp light mode option
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
              theme === "dark"
                ? "btn-primary border-indigo-500"
                : "border-[var(--border-subtle)]"
            }`}
          >
            Dark
          </button>
          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border ${
              theme === "light"
                ? "btn-primary border-indigo-500"
                : "border-[var(--border-subtle)]"
            }`}
          >
            Light
          </button>
        </div>
      </div>

      {/* Notification Preferences */}
      <form
        onSubmit={saveNotifPrefs}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Bell className="w-4 h-4 text-amber-400" />
          Notification &amp; Reminder Channels
        </div>
        <div className="space-y-2.5 text-xs">
          <label className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-subtle)]">
            <span>In-App Smart Alerts (overdue tasks, stale Jira, MR reviews)</span>
            <input
              type="checkbox"
              checked={inApp}
              onChange={(e) => setInApp(e.target.checked)}
              className="accent-zinc-600"
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-subtle)]">
            <span>Email Digest Ready Channel (SMTP / Transactional Hook)</span>
            <input
              type="checkbox"
              checked={emailReady}
              onChange={(e) => setEmailReady(e.target.checked)}
              className="accent-zinc-600"
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-subtle)]">
            <span>Slack Channel Ready (Webhook Dispatch Tagging)</span>
            <input
              type="checkbox"
              checked={slackReady}
              onChange={(e) => setSlackReady(e.target.checked)}
              className="accent-zinc-600"
            />
          </label>
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl btn-primary text-xs font-semibold flex items-center gap-1.5"
        >
          <Save className="w-3.5 h-3.5" />
          Save Notification Preferences
        </button>
      </form>

      {/* Organization & Health Rules (Super Admin) */}
      {hasPerm("settings:org") ? (
        <form
          onSubmit={saveOrgSettings}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sliders className="w-4 h-4 text-emerald-400" />
            Organization &amp; Deterministic Health Engine Rules
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block mb-1 font-medium">Organization Name</label>
              <input
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">
                Stale Jira Task Threshold (Hours)
              </label>
              <input
                type="number"
                value={staleHours}
                onChange={(e) => setStaleHours(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">
                Overdue Task Penalty (Pts / Task)
              </label>
              <input
                type="number"
                value={overduePenalty}
                onChange={(e) => setOverduePenalty(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">
                Critical Blocker Penalty (Pts)
              </label>
              <input
                type="number"
                value={criticalBlockerPenalty}
                onChange={(e) => setCriticalBlockerPenalty(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">
                Healthy Score Threshold (0-100)
              </label>
              <input
                type="number"
                value={healthyThreshold}
                onChange={(e) => setHealthyThreshold(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            Save &amp; Recalculate Project Health
          </button>
        </form>
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 text-xs text-[var(--text-muted)] flex items-center gap-2">
          <Shield className="w-4 h-4" />
          Organization-wide health rules and Demo Mode can only be modified by a
          Super Admin.
        </div>
      )}
    </div>
  );
}
