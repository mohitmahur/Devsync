"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Bot,
  FolderKanban,
  GitMerge,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser, notify, theme, toggleTheme } = useDevSync();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const url = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { organizationName: orgName, fullName, email, password };
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid email or password.");
        return;
      }
      await refreshUser();
      notify(
        `Signed in as ${data.user.fullName}`,
        "success"
      );
      router.push("/dashboard");
    } catch {
      setError("Network error while authenticating.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-1/2 p-8 lg:p-14 flex flex-col justify-between bg-[var(--bg-surface)] border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)]">
        <div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg btn-primary flex items-center justify-center font-bold text-xs">
                D
              </div>
              <span className="text-lg font-semibold tracking-tight">DevSync</span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>

          <h1 className="text-3xl lg:text-4xl font-semibold tracking-tight mt-12 leading-tight">
            Engineering Intelligence &amp; Delivery Platform.
          </h1>
          <p className="text-[var(--text-secondary)] mt-4 text-sm max-w-lg leading-relaxed">
            A single source of truth connecting Jira, GitLab, Scrum standups,
            sprint boards, deterministic project health scoring, and AI
            intelligence — tailored for every engineering role.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-8">
            <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <FolderKanban className="w-4 h-4 text-[var(--text-secondary)] mb-2" />
              <div className="text-xs font-semibold">Role-Based BI Dashboards</div>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                Dedicated analytics views across 8 RBAC roles.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <GitMerge className="w-4 h-4 text-[var(--text-secondary)] mb-2" />
              <div className="text-xs font-semibold">Jira + GitLab Sync</div>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                Official REST APIs &amp; real-time webhooks.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <Activity className="w-4 h-4 text-[var(--text-secondary)] mb-2" />
              <div className="text-xs font-semibold">Scrum &amp; Sprint Execution</div>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                7-column Kanban, burndown, standups &amp; blockers.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <Bot className="w-4 h-4 text-[var(--text-secondary)] mb-2" />
              <div className="text-xs font-semibold">AI Project Intelligence</div>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                Live project insights grounded in PostgreSQL data.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[var(--border-subtle)] flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          Role-Based Access Control · PostgreSQL Isolation · AES-256-GCM Encryption
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="lg:w-1/2 p-8 lg:p-14 flex flex-col justify-center max-w-lg mx-auto w-full">
        <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-7 shadow-lg">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-semibold">
                {mode === "login"
                  ? "Sign in to DevSync"
                  : "Create Organization"}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {mode === "login"
                  ? "Authenticate with your work email and password."
                  : "Set up a new organization workspace."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError("");
              }}
              className="text-xs font-medium text-[var(--text-primary)] underline underline-offset-4 hover:opacity-80"
            >
              {mode === "login" ? "Create Org" : "Sign In"}
            </button>
          </div>

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-rose-500/12 border border-rose-500/30 text-xs text-rose-500">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Organization Name
                  </label>
                  <input
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="Acme Engineering"
                    className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--border-strong)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Full Name
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--border-strong)]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg btn-primary text-sm flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              {submitting
                ? "Signing in..."
                : mode === "login"
                ? "Sign In"
                : "Create Workspace"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
