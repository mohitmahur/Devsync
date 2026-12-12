"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bot, Send, Sparkles } from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { CardSkeleton, RoleRestricted } from "@/components/ui/Badges";

interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: string;
  provider?: string | null;
}

const SUGGESTED_PROMPTS = [
  "What is the current status of this project?",
  "Which tasks are delayed?",
  "Which blockers need immediate attention?",
  "Which Merge Requests are waiting for review?",
  "Is the current sprint on track?",
  "What are the major project risks?",
  "Give me a summary of today's development activities.",
];

export default function AssistantPage() {
  const { user, hasPerm } = useDevSync();
  const [configured, setConfigured] = useState(false);
  const [provider, setProvider] = useState<string | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [projects, setProjects] = useState<Array<{ id: string; key: string; name: string }>>([]);
  const [projectId, setProjectId] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [asking, setAsking] = useState(false);

  const loadConfig = useCallback(async () => {
    try {
      const [aRes, pRes] = await Promise.all([
        fetch("/api/assistant", { cache: "no-store" }),
        fetch("/api/projects"),
      ]);
      if (aRes.ok) {
        const d = await aRes.json();
        setConfigured(Boolean(d.configured));
        setProvider(d.provider);
        setModel(d.model);
      }
      if (pRes.ok) {
        const pd = await pRes.json();
        setProjects(pd.projects ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  async function askQuestion(questionText: string) {
    const q = questionText.trim();
    if (!q || asking) return;
    setMessages((prev) => [
      ...prev,
      { id: Math.random().toString(36), role: "user", content: q },
    ]);
    setInput("");
    setAsking(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, projectId: projectId || null }),
      });
      const d = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: Math.random().toString(36),
          role: "assistant",
          content: d.answer || d.error || "Unable to analyze project data.",
          mode: d.mode,
          provider: d.provider,
        },
      ]);
    } finally {
      setAsking(false);
    }
  }

  if (!hasPerm("ai:query")) {
    return (
      <RoleRestricted
        roleName={user?.roleName}
        requiredLabel="AI Project Intelligence Assistant"
      />
    );
  }

  if (loading) return <CardSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Bot className="w-6 h-6 text-[var(--text-primary)]" />
            AI Project Intelligence
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Ask operational questions grounded strictly in live PostgreSQL project data
          </p>
        </div>

        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 self-start"
        >
          <option value="">All Organization Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.key} — {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Clear AI Setup Banner when API key is missing */}
      {!configured ? (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-amber-200">
                External LLM API Key Not Configured
              </strong>
              <p className="text-amber-200/80 mt-0.5">
                DevSync is running in <strong>Deterministic Database Diagnostics</strong>{" "}
                mode (100% real SQL facts, zero fabricated answers). Connect an
                OpenAI or Gemini API key in Integrations (or set{" "}
                <code className="font-mono">OPENAI_API_KEY</code> /{" "}
                <code className="font-mono">GEMINI_API_KEY</code>) for full
                natural-language executive summaries.
              </p>
            </div>
          </div>
          <Link
            href="/integrations"
            className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-semibold shrink-0 text-center"
          >
            Configure AI Key
          </Link>
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
          <Sparkles className="w-4 h-4" />
          Connected to <strong>{provider}</strong> ({model}) · Grounded in live
          PostgreSQL telemetry
        </div>
      )}

      {/* Quick Prompts & Report Generators */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            onClick={() => askQuestion(prompt)}
            className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            {prompt}
          </button>
        ))}
        <button
          onClick={() =>
            askQuestion(
              "Generate a daily executive project report covering health scores, blockers, sprint pace, and pending MRs."
            )
          }
          className="px-3 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-semibold"
        >
          Generate Daily Report
        </button>
        <button
          onClick={() =>
            askQuestion(
              "Generate a weekly delivery & risk summary across all projects."
            )
          }
          className="px-3 py-1.5 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-semibold"
        >
          Generate Weekly Report
        </button>
      </div>

      {/* Chat Area */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] flex flex-col min-h-[420px]">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[520px]">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 text-xs text-[var(--text-muted)]">
              <Bot className="w-8 h-8 text-[var(--text-primary)] mb-3" />
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Ask DevSync AI about your projects
              </p>
              <p className="mt-1 max-w-md">
                Click any prompt above or ask a question below. All answers are
                computed from actual tasks, blockers, sprints, and Merge Requests
                in your organization.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-3xl rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "btn-primary"
                      : "bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                  }`}
                >
                  {m.role === "assistant" && (
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-primary)] font-semibold mb-1">
                      {m.mode === "llm"
                        ? `AI Synthesis · ${m.provider}`
                        : "Deterministic DB Diagnostics"}
                    </div>
                  )}
                  {m.content}
                </div>
              </div>
            ))
          )}
          {asking && (
            <div className="text-xs text-[var(--text-muted)] animate-pulse">
              Analyzing connected project telemetry...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(input);
          }}
          className="p-4 border-t border-[var(--border-subtle)] flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about delayed tasks, blockers, sprint status, or risks..."
            className="flex-1 px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={asking}
            className="px-4 py-2.5 rounded-xl btn-primary text-xs font-semibold flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
