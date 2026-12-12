"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AtSign,
  Download,
  Megaphone,
  MessageSquare,
  Paperclip,
  Send,
} from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { CardSkeleton, RoleRestricted } from "@/components/ui/Badges";

interface AttachmentItem {
  id: string;
  fileName: string;
  sizeBytes: number;
}

interface ThreadItem {
  id: string;
  threadType: string;
  title: string | null;
  body: string;
  mentions: string[];
  createdAt: string;
  author: { id: string; fullName: string; username: string; avatarColor: string };
  project?: { key: string; name: string } | null;
  issue?: { key: string } | null;
  attachments: AttachmentItem[];
  replies: Array<{
    id: string;
    body: string;
    createdAt: string;
    author: { fullName: string; username: string; avatarColor: string };
    attachments: AttachmentItem[];
  }>;
}

export default function CollaborationPage() {
  const { user, hasPerm, notify } = useDevSync();
  const [threads, setThreads] = useState<ThreadItem[]>([]);
  const [activities, setActivities] = useState<
    Array<{ id: string; summary: string; createdAt: string; project?: { key: string } | null }>
  >([]);
  const [mentionableUsers, setMentionableUsers] = useState<
    Array<{ id: string; username: string; fullName: string }>
  >([]);
  const [projects, setProjects] = useState<Array<{ id: string; key: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [threadType, setThreadType] = useState("PROJECT_DISCUSSION");
  const [projectId, setProjectId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [uploadedAttachments, setUploadedAttachments] = useState<AttachmentItem[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const loadCollaboration = useCallback(async () => {
    try {
      const [cRes, pRes] = await Promise.all([
        fetch("/api/collaboration", { cache: "no-store" }),
        fetch("/api/projects"),
      ]);
      if (cRes.ok) {
        const d = await cRes.json();
        setThreads(d.threads ?? []);
        setActivities(d.activities ?? []);
        setMentionableUsers(d.mentionableUsers ?? []);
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
    loadCollaboration();
  }, [loadCollaboration]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/uploads", { method: "POST", body: fd });
    const d = await res.json();
    if (!res.ok) {
      notify(d.error || "Upload failed", "error");
      return;
    }
    setUploadedAttachments((prev) => [...prev, d.attachment]);
    notify(`Attached ${d.attachment.fileName}`, "success");
  }

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/collaboration", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        threadType,
        title: title || undefined,
        body,
        projectId: projectId || null,
        attachmentIds: uploadedAttachments.map((a) => a.id),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      notify(d.error || "Failed to post", "error");
      return;
    }
    notify("Posted to Collaboration workspace", "success");
    setTitle("");
    setBody("");
    setUploadedAttachments([]);
    loadCollaboration();
  }

  async function handleReply(parentId: string) {
    const text = replyDrafts[parentId]?.trim();
    if (!text) return;
    const res = await fetch("/api/collaboration", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        threadType: "PROJECT_DISCUSSION",
        body: text,
        parentId,
      }),
    });
    if (res.ok) {
      setReplyDrafts((prev) => ({ ...prev, [parentId]: "" }));
      loadCollaboration();
    }
  }

  if (!hasPerm("collaboration:read")) {
    return (
      <RoleRestricted
        roleName={user?.roleName}
        requiredLabel="Collaboration Workspace"
      />
    );
  }

  if (loading && threads.length === 0) return <CardSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Collaboration Workspace
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Project discussions, sprint threads, team announcements, @mentions, file attachments, and activity stream
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left & Center: Composer + Threads */}
        <div className="lg:col-span-2 space-y-6">
          {hasPerm("collaboration:write") && (
            <form
              onSubmit={handlePost}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3"
            >
              <div className="flex flex-wrap gap-2">
                <select
                  value={threadType}
                  onChange={(e) => setThreadType(e.target.value)}
                  className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  <option value="PROJECT_DISCUSSION">Project Discussion</option>
                  <option value="SPRINT_DISCUSSION">Sprint Discussion</option>
                  {hasPerm("collaboration:announce") && (
                    <option value="ANNOUNCEMENT">Team Announcement</option>
                  )}
                </select>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  <option value="">All / Organization-wide</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.key} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Topic title (optional)"
                className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              />
              <textarea
                required
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Share an update, ask a question, or @mention a teammate..."
                className="w-full text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
              />

              {/* Quick @mention chips */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-[var(--text-muted)] flex items-center gap-1">
                  <AtSign className="w-3 h-3" /> Mention:
                </span>
                {mentionableUsers.slice(0, 6).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setBody((b) => `${b} @${u.username} `.trimStart())}
                    className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] hover:bg-indigo-500/20 text-[var(--text-secondary)]"
                  >
                    @{u.username}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                  <Paperclip className="w-3.5 h-3.5" />
                  Attach File
                  <input type="file" onChange={handleFileUpload} className="hidden" />
                </label>

                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl btn-primary text-xs font-semibold flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Post Update
                </button>
              </div>

              {uploadedAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {uploadedAttachments.map((a) => (
                    <span
                      key={a.id}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    >
                      {a.fileName} ({Math.round(a.sizeBytes / 1024)} KB)
                    </span>
                  ))}
                </div>
              )}
            </form>
          )}

          {/* Discussion Threads */}
          <div className="space-y-4">
            {threads.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                      style={{ backgroundColor: t.author.avatarColor }}
                    >
                      {t.author.fullName
                        .split(" ")
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                    <div>
                      <div className="text-xs font-semibold">{t.author.fullName}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {new Date(t.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {t.project && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                        {t.project.key}
                      </span>
                    )}
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-medium inline-flex items-center gap-1 ${
                        t.threadType === "ANNOUNCEMENT"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {t.threadType === "ANNOUNCEMENT" ? (
                        <Megaphone className="w-3 h-3" />
                      ) : (
                        <MessageSquare className="w-3 h-3" />
                      )}
                      {t.threadType.replace(/_/g, " ")}
                    </span>
                  </div>
                </div>

                {t.title && <h3 className="text-sm font-bold">{t.title}</h3>}
                <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                  {t.body}
                </p>

                {t.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {t.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={`/api/uploads/${att.id}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[11px] hover:border-[var(--border-strong)]"
                      >
                        <Download className="w-3 h-3 text-[var(--text-primary)]" />
                        {att.fileName}
                      </a>
                    ))}
                  </div>
                )}

                {/* Replies */}
                {t.replies.length > 0 && (
                  <div className="pl-4 border-l-2 border-[var(--border-subtle)] space-y-2.5 pt-1">
                    {t.replies.map((r) => (
                      <div key={r.id} className="text-xs">
                        <span className="font-semibold">{r.author.fullName}: </span>
                        <span className="text-[var(--text-secondary)]">{r.body}</span>
                      </div>
                    ))}
                  </div>
                )}

                {hasPerm("collaboration:write") && (
                  <div className="flex gap-2 pt-2">
                    <input
                      value={replyDrafts[t.id] ?? ""}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({
                          ...prev,
                          [t.id]: e.target.value,
                        }))
                      }
                      placeholder="Reply to thread..."
                      className="flex-1 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => handleReply(t.id)}
                      className="px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] hover:opacity-85 text-xs font-medium transition-colors"
                    >
                      Reply
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right: Unified Activity Feed */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 h-fit space-y-3">
          <h2 className="text-sm font-semibold">Live Organization Activity</h2>
          <div className="space-y-3">
            {activities.map((a) => (
              <div
                key={a.id}
                className="text-xs pb-2.5 border-b border-[var(--border-subtle)] last:border-0"
              >
                <p>{a.summary}</p>
                <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                  {a.project?.key ? `${a.project.key} · ` : ""}
                  {new Date(a.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
