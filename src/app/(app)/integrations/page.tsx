"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, Copy, GitBranch, Plug, RefreshCw } from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { CardSkeleton, IntegrationStatusBadge, RoleRestricted } from "@/components/ui/Badges";

interface IntegrationItem {
  id: string;
  provider: "JIRA" | "GITLAB" | "AI_PROVIDER";
  name: string;
  baseUrl: string;
  status: string;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  syncIntervalMin: number;
  staleTaskHours: number;
  isDemo: boolean;
  hasCredentials: boolean;
  maskedConfig: {
    email: string;
    groupPath: string;
    projectKeys: string;
    aiProvider: string;
    aiModel: string;
    tokenPreview: string;
  };
  syncLogs: Array<{
    id: string;
    status: string;
    itemsSynced: number;
    message: string | null;
    startedAt: string;
  }>;
}

export default function IntegrationsPage() {
  const { user, hasPerm, notify } = useDevSync();
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);
  const [webhookUrls, setWebhookUrls] = useState<{ jira: string; gitlab: string }>({
    jira: "",
    gitlab: "",
  });
  const [loading, setLoading] = useState(true);

  const [jiraUrl, setJiraUrl] = useState("");
  const [jiraEmail, setJiraEmail] = useState("");
  const [jiraToken, setJiraToken] = useState("");
  const [jiraProjects, setJiraProjects] = useState("");
  const [jiraSecret, setJiraSecret] = useState("");

  const [glUrl, setGlUrl] = useState("https://gitlab.com");
  const [glToken, setGlToken] = useState("");
  const [glGroup, setGlGroup] = useState("");
  const [glSecret, setGlSecret] = useState("");

  const [aiProvider, setAiProvider] = useState<"openai" | "gemini">("gemini");
  const [aiModel, setAiModel] = useState("gemini-2.5-flash");
  const [aiKey, setAiKey] = useState("");

  const [saving, setSaving] = useState<string | null>(null);

  const loadIntegrations = useCallback(async () => {
    try {
      const res = await fetch("/api/integrations", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setIntegrations(d.integrations ?? []);
        setWebhookUrls(d.webhookUrls ?? { jira: "", gitlab: "" });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIntegrations();
  }, [loadIntegrations]);

  async function saveIntegration(payload: Record<string, unknown>, label: string) {
    setSaving(label);
    try {
      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        notify(d.error || `Failed to connect ${label}`, "error");
        return;
      }
      notify(d.message || `Connected ${label}`, "success");
      loadIntegrations();
    } finally {
      setSaving(null);
    }
  }

  async function triggerSync(provider: string) {
    setSaving(provider);
    try {
      const res = await fetch(`/api/integrations/${provider}/sync`, {
        method: "POST",
      });
      const d = await res.json();
      if (!res.ok) {
        notify(d.error || `${provider} sync failed`, "error");
        loadIntegrations();
        return;
      }
      notify(d.message || `${provider} synced`, "success");
      loadIntegrations();
    } finally {
      setSaving(null);
    }
  }

  if (!hasPerm("integrations:manage") && !hasPerm("integrations:sync")) {
    return (
      <RoleRestricted
        roleName={user?.roleName}
        requiredLabel="Integrations & Webhook Configuration"
      />
    );
  }

  if (loading && integrations.length === 0) return <CardSkeleton rows={6} />;

  const jiraInt = integrations.find((i) => i.provider === "JIRA");
  const glInt = integrations.find((i) => i.provider === "GITLAB");
  const aiInt = integrations.find((i) => i.provider === "AI_PROVIDER");
  const canManage = hasPerm("integrations:manage");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Integrations &amp; Webhooks
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Connect official Jira Cloud REST API v3, GitLab REST API v4, real-time webhooks, and AI providers
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Jira Card */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
                <Plug className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold">Jira Cloud</h2>
                <div className="text-[11px] text-[var(--text-muted)]">
                  REST API v3 + Two-Way Sync
                </div>
              </div>
            </div>
            <IntegrationStatusBadge status={jiraInt?.status ?? "DISCONNECTED"} />
          </div>

          <div className="text-[11px] text-[var(--text-secondary)] space-y-1">
            <div>
              Last Sync:{" "}
              <strong>
                {jiraInt?.lastSyncAt
                  ? new Date(jiraInt.lastSyncAt).toLocaleString()
                  : "Never"}
              </strong>
            </div>
            {jiraInt?.lastSyncError && (
              <div className="text-rose-400">Error: {jiraInt.lastSyncError}</div>
            )}
          </div>

          {canManage && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveIntegration(
                  {
                    provider: "JIRA",
                    baseUrl: jiraUrl,
                    email: jiraEmail,
                    apiToken: jiraToken,
                    projectKeys: jiraProjects,
                    webhookSecret: jiraSecret,
                  },
                  "Jira"
                );
              }}
              className="space-y-2.5 text-xs"
            >
              <input
                required
                value={jiraUrl}
                onChange={(e) => setJiraUrl(e.target.value)}
                placeholder="https://your-org.atlassian.net"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                required
                type="email"
                value={jiraEmail}
                onChange={(e) => setJiraEmail(e.target.value)}
                placeholder="Jira service account email"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                required
                type="password"
                value={jiraToken}
                onChange={(e) => setJiraToken(e.target.value)}
                placeholder="Jira API Token"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                value={jiraProjects}
                onChange={(e) => setJiraProjects(e.target.value)}
                placeholder="Project keys (e.g. CORE,PAY) optional"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                value={jiraSecret}
                onChange={(e) => setJiraSecret(e.target.value)}
                placeholder="Webhook secret (optional)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving === "Jira"}
                  className="flex-1 py-2 rounded-xl btn-primary font-semibold"
                >
                  {saving === "Jira" ? "Verifying..." : "Test & Connect"}
                </button>
                {hasPerm("integrations:sync") && (
                  <button
                    type="button"
                    onClick={() => triggerSync("JIRA")}
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
                    title="Run Jira Sync"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${saving === "JIRA" ? "animate-spin" : ""}`}
                    />
                  </button>
                )}
              </div>
            </form>
          )}

          <div className="pt-2 border-t border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)]">
            <div className="flex items-center justify-between">
              <span>Webhook Endpoint</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(webhookUrls.jira);
                  notify("Copied Jira webhook URL", "info");
                }}
                className="text-[var(--text-primary)] flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
            <div className="truncate font-mono mt-1">{webhookUrls.jira}</div>
          </div>
        </div>

        {/* GitLab Card */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center">
                <GitBranch className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold">GitLab</h2>
                <div className="text-[11px] text-[var(--text-muted)]">
                  REST API v4 + Webhooks
                </div>
              </div>
            </div>
            <IntegrationStatusBadge status={glInt?.status ?? "DISCONNECTED"} />
          </div>

          <div className="text-[11px] text-[var(--text-secondary)] space-y-1">
            <div>
              Last Sync:{" "}
              <strong>
                {glInt?.lastSyncAt
                  ? new Date(glInt.lastSyncAt).toLocaleString()
                  : "Never"}
              </strong>
            </div>
            {glInt?.lastSyncError && (
              <div className="text-rose-400">Error: {glInt.lastSyncError}</div>
            )}
          </div>

          {canManage && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveIntegration(
                  {
                    provider: "GITLAB",
                    baseUrl: glUrl,
                    accessToken: glToken,
                    groupPath: glGroup,
                    webhookSecret: glSecret,
                  },
                  "GitLab"
                );
              }}
              className="space-y-2.5 text-xs"
            >
              <input
                required
                value={glUrl}
                onChange={(e) => setGlUrl(e.target.value)}
                placeholder="https://gitlab.com"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                required
                type="password"
                value={glToken}
                onChange={(e) => setGlToken(e.target.value)}
                placeholder="Personal / Group Access Token (read_api)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                value={glGroup}
                onChange={(e) => setGlGroup(e.target.value)}
                placeholder="GitLab Group Path (optional)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                value={glSecret}
                onChange={(e) => setGlSecret(e.target.value)}
                placeholder="X-Gitlab-Token Webhook Secret (optional)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving === "GitLab"}
                  className="flex-1 py-2 rounded-xl btn-primary font-semibold"
                >
                  {saving === "GitLab" ? "Verifying..." : "Test & Connect"}
                </button>
                {hasPerm("integrations:sync") && (
                  <button
                    type="button"
                    onClick={() => triggerSync("GITLAB")}
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
                    title="Run GitLab Sync"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${saving === "GITLAB" ? "animate-spin" : ""}`}
                    />
                  </button>
                )}
              </div>
            </form>
          )}

          <div className="pt-2 border-t border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)]">
            <div className="flex items-center justify-between">
              <span>Webhook Endpoint</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(webhookUrls.gitlab);
                  notify("Copied GitLab webhook URL", "info");
                }}
                className="text-[var(--text-primary)] flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
            <div className="truncate font-mono mt-1">{webhookUrls.gitlab}</div>
          </div>
        </div>

        {/* AI Provider Card */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold">AI Intelligence Provider</h2>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Gemini or OpenAI API
                </div>
              </div>
            </div>
            <IntegrationStatusBadge status={aiInt?.status ?? "DISCONNECTED"} />
          </div>

          <p className="text-[11px] text-[var(--text-secondary)]">
            Optional LLM synthesis for executive reports and natural-language Q&amp;A.
            When disconnected, DevSync uses deterministic database diagnostics.
          </p>

          {canManage && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveIntegration(
                  {
                    provider: "AI_PROVIDER",
                    aiProvider,
                    model: aiModel,
                    apiKey: aiKey,
                  },
                  "AI Provider"
                );
              }}
              className="space-y-2.5 text-xs"
            >
              <select
                value={aiProvider}
                onChange={(e) => {
                  const p = e.target.value as "openai" | "gemini";
                  setAiProvider(p);
                  setAiModel(p === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini");
                }}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                <option value="gemini">Google Gemini API</option>
                <option value="openai">OpenAI API</option>
              </select>
              <input
                required
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder="Model name"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <input
                required
                type="password"
                value={aiKey}
                onChange={(e) => setAiKey(e.target.value)}
                placeholder="API Key"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              />
              <button
                type="submit"
                disabled={saving === "AI Provider"}
                className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold"
              >
                {saving === "AI Provider" ? "Saving..." : "Save AI Configuration"}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Sync Logs */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3">
        <h3 className="text-sm font-semibold">Recent Synchronization Logs</h3>
        <div className="space-y-2 text-xs">
          {integrations.flatMap((i) =>
            i.syncLogs.map((l) => ({ ...l, provider: i.provider }))
          ).length === 0 ? (
            <p className="text-[var(--text-muted)]">
              No live API sync runs executed yet.
            </p>
          ) : (
            integrations
              .flatMap((i) =>
                i.syncLogs.map((l) => ({ ...l, provider: i.provider }))
              )
              .map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl border border-[var(--border-subtle)] flex justify-between items-center"
                >
                  <div>
                    <strong className="font-mono text-[var(--text-primary)] mr-2">
                      {log.provider}
                    </strong>
                    <span className="font-semibold mr-2">{log.status}</span>
                    <span className="text-[var(--text-secondary)]">
                      {log.message}
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {new Date(log.startedAt).toLocaleString()}
                  </span>
                </div>
              ))
          )}
        </div>
      </div>
    </div>
  );
}
