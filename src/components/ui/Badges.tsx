"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";
import Link from "next/link";

export function HealthBadge({
  status,
  score,
}: {
  status: string;
  score?: number;
}) {
  const styles: Record<string, string> = {
    HEALTHY: "bg-emerald-500/12 text-emerald-500 border-emerald-500/30",
    AT_RISK: "bg-amber-500/12 text-amber-500 border-amber-500/30",
    DELAYED: "bg-orange-500/12 text-orange-500 border-orange-500/30",
    CRITICAL: "bg-rose-500/12 text-rose-500 border-rose-500/30",
  };
  const labels: Record<string, string> = {
    HEALTHY: "Healthy",
    AT_RISK: "At Risk",
    DELAYED: "Delayed",
    CRITICAL: "Critical",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        styles[status] ??
        "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]"
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          status === "HEALTHY"
            ? "bg-emerald-500"
            : status === "AT_RISK"
            ? "bg-amber-500"
            : status === "DELAYED"
            ? "bg-orange-500"
            : "bg-rose-500"
        }`}
      />
      {labels[status] ?? status}
      {typeof score === "number" ? ` · ${score}` : ""}
    </span>
  );
}

export function TaskStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    BACKLOG:
      "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]",
    TODO: "bg-zinc-500/15 text-[var(--text-primary)] border-zinc-500/30",
    IN_PROGRESS: "bg-sky-500/12 text-sky-500 border-sky-500/30",
    IN_REVIEW: "bg-amber-500/12 text-amber-500 border-amber-500/30",
    TESTING: "bg-zinc-500/20 text-[var(--text-primary)] border-[var(--border-strong)]",
    DONE: "bg-emerald-500/12 text-emerald-500 border-emerald-500/30",
    BLOCKED: "bg-rose-500/12 text-rose-500 border-rose-500/30",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${
        styles[status] ?? styles.TODO
      }`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const styles: Record<string, string> = {
    CRITICAL: "text-rose-500 bg-rose-500/12 border-rose-500/30",
    HIGHEST: "text-orange-500 bg-orange-500/12 border-orange-500/30",
    HIGH: "text-amber-500 bg-amber-500/12 border-amber-500/30",
    MEDIUM:
      "text-[var(--text-secondary)] bg-[var(--bg-elevated)] border-[var(--border-subtle)]",
    LOW: "text-[var(--text-muted)] bg-[var(--bg-elevated)]/60 border-[var(--border-subtle)]",
    LOWEST:
      "text-[var(--text-muted)] bg-transparent border-[var(--border-subtle)]",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
        styles[priority] ?? styles.MEDIUM
      }`}
    >
      {priority}
    </span>
  );
}

export function PipelineBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    SUCCESS: "bg-emerald-500/12 text-emerald-500 border-emerald-500/30",
    FAILED: "bg-rose-500/12 text-rose-500 border-rose-500/30",
    RUNNING: "bg-sky-500/12 text-sky-500 border-sky-500/30",
    PENDING: "bg-amber-500/12 text-amber-500 border-amber-500/30",
    CANCELED:
      "bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-subtle)]",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
        styles[status] ?? styles.PENDING
      }`}
    >
      CI: {status}
    </span>
  );
}

export function IntegrationStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    CONNECTED: "bg-emerald-500/12 text-emerald-500 border-emerald-500/30",
    DISCONNECTED:
      "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]",
    SYNCING: "bg-sky-500/12 text-sky-500 border-sky-500/30",
    SYNC_FAILED: "bg-rose-500/12 text-rose-500 border-rose-500/30",
  };
  const labels: Record<string, string> = {
    CONNECTED: "Connected",
    DISCONNECTED: "Disconnected",
    SYNCING: "Syncing",
    SYNC_FAILED: "Sync Failed",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        styles[status] ?? styles.DISCONNECTED
      }`}
    >
      {labels[status] ?? status}
    </span>
  );
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 animate-pulse space-y-3">
      <div className="h-4 w-1/3 bg-[var(--bg-elevated)] rounded" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-3 w-full bg-[var(--bg-elevated)] rounded" />
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)]/60 p-10 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-11 h-11 rounded-xl bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)]">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="text-sm text-[var(--text-secondary)] max-w-md">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function RoleRestricted({
  roleName,
  requiredLabel,
}: {
  roleName?: string;
  requiredLabel: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-10 text-center max-w-lg mx-auto mt-10 space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-[var(--bg-elevated)] mx-auto flex items-center justify-center text-rose-500">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <h2 className="text-lg font-bold">Role Access Restricted</h2>
      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
        Your signed-in role (<strong>{roleName ?? "Current User"}</strong>) does not
        have permission to access <strong>{requiredLabel}</strong>. Sign in with an
        authorized role account to access this module.
      </p>
      <div className="pt-2">
        <Link
          href="/dashboard"
          className="inline-flex items-center px-4 py-2 rounded-xl btn-primary text-xs"
        >
          Return to My Dashboard
        </Link>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 shadow-2xl space-y-4">
        <h3 className="text-lg font-semibold text-[var(--text-primary)]">{title}</h3>
        <p className="text-sm text-[var(--text-secondary)]">{description}</p>
        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-sm font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl text-sm btn-primary"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
