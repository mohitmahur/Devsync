"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  GitBranch,
  GitMerge,
  Kanban,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plug,
  Search,
  Settings,
  Shield,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useDevSync } from "@/components/providers/DevSyncProvider";
import { ROLE_DEFINITIONS } from "@/lib/rbac";

interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { key: "overview", label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { key: "workspace", label: "My Workspace", href: "/workspace", icon: Briefcase },
  { key: "projects", label: "Projects", href: "/projects", icon: FolderKanban },
  { key: "tasks", label: "Jira Tasks", href: "/tasks", icon: ListChecks },
  { key: "sprints", label: "Sprint Board", href: "/sprints", icon: Kanban },
  { key: "scrum", label: "Scrum Meetings", href: "/scrum", icon: Activity },
  { key: "gitlab", label: "GitLab Activity", href: "/gitlab", icon: GitBranch },
  { key: "merge-requests", label: "Merge Requests", href: "/merge-requests", icon: GitMerge },
  { key: "team", label: "Team", href: "/team", icon: Users },
  { key: "collaboration", label: "Collaboration", href: "/collaboration", icon: MessageSquare },
  { key: "reports", label: "Reports", href: "/reports", icon: BarChart3 },
  { key: "assistant", label: "AI Assistant", href: "/assistant", icon: Bot },
  { key: "integrations", label: "Integrations", href: "/integrations", icon: Plug },
  { key: "settings", label: "Settings", href: "/settings", icon: Settings },
];

interface NotificationItem {
  id: string;
  type: string;
  severity: string;
  title: string;
  message: string;
  linkUrl?: string | null;
  readAt?: string | null;
  createdAt: string;
}

interface SearchResults {
  projects: Array<{ id: string; key: string; name: string; healthStatus: string }>;
  issues: Array<{ id: string; key: string; title: string; status: string }>;
  mergeRequests: Array<{ id: string; externalIid: number; title: string; state: string }>;
  users: Array<{ id: string; fullName: string; title: string }>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, navSections, loading, theme, toggleTheme, refreshUser, notify } =
    useDevSync();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    } else if (user) {
      const t = setTimeout(() => {
        void loadNotifications();
      }, 0);
      return () => clearTimeout(t);
    }
  }, [loading, user, router, loadNotifications]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      return;
    }
    const timer = setTimeout(async () => {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(searchQuery.trim())}`
      );
      if (res.ok) {
        setSearchResults(await res.json());
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    await refreshUser();
    router.push("/login");
  }

  async function handleMarkAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await loadNotifications();
  }

  async function handleRunAlertCheck() {
    const res = await fetch("/api/notifications", { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      await loadNotifications();
      notify(
        `Alerts refreshed (${data.createdCount} new)`,
        "info"
      );
    }
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 rounded-full border-2 border-[var(--text-secondary)] border-t-transparent animate-spin" />
          <span className="text-xs font-medium">Loading DevSync...</span>
        </div>
      </div>
    );
  }

  const visibleNav = NAV_ITEMS.filter(
    (item) => navSections.length === 0 || navSections.includes(item.key)
  );

  const roleDef = ROLE_DEFINITIONS[user.roleKey];

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Minimalist Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen flex flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all duration-200 ${
          collapsed ? "w-[68px]" : "w-60"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--border-subtle)]">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg btn-primary flex items-center justify-center font-bold text-xs shrink-0">
              D
            </div>
            {!collapsed && (
              <div className="truncate">
                <div className="font-semibold text-sm tracking-tight leading-none">
                  DevSync
                </div>
                <div className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                  {user.organizationName}
                </div>
              </div>
            )}
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 rounded-md text-[var(--text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 opacity-80" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-7 h-7 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center justify-center text-[11px] font-semibold shrink-0">
              {user.fullName
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate">{user.fullName}</div>
                <div className="text-[10px] text-[var(--text-muted)] truncate flex items-center gap-1">
                  <Shield className="w-2.5 h-2.5 shrink-0" />
                  {roleDef.name}
                </div>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 px-4 lg:px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)] text-xs text-[var(--text-muted)] w-48 sm:w-64 justify-between transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5" />
                Search...
              </span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] rounded bg-[var(--bg-elevated)]">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[11px] font-medium text-[var(--text-secondary)]">
              <Shield className="w-3 h-3" />
              <span>{roleDef.name}</span>
            </div>

            <button
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  loadNotifications();
                }}
                className="relative p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                    <span className="text-xs font-semibold">Notifications</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleRunAlertCheck}
                        className="text-[11px] px-2 py-1 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                      >
                        Refresh
                      </button>
                      <button
                        onClick={handleMarkAllRead}
                        className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Read all
                      </button>
                    </div>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                        No notifications.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={async () => {
                            if (!n.readAt) {
                              await fetch("/api/notifications", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ id: n.id }),
                              });
                              loadNotifications();
                            }
                            if (n.linkUrl) {
                              setNotifOpen(false);
                              router.push(n.linkUrl);
                            }
                          }}
                          className={`p-3 cursor-pointer hover:bg-[var(--bg-hover)] ${
                            !n.readAt ? "bg-[var(--bg-elevated)]/40" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold">{n.title}</span>
                            <span
                              className={`text-[10px] font-medium ${
                                n.severity === "CRITICAL"
                                  ? "text-rose-500"
                                  : n.severity === "WARNING"
                                  ? "text-amber-500"
                                  : "text-[var(--text-muted)]"
                              }`}
                            >
                              {n.severity}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                            {n.message}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-7 max-w-[1480px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
              <Search className="w-4 h-4 text-[var(--text-muted)]" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (val.trim().length < 2) setSearchResults(null);
                }}
                placeholder="Search projects, tasks, MRs, or people..."
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="text-xs text-[var(--text-muted)]"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-3 space-y-3">
              {!searchResults && (
                <div className="text-xs text-[var(--text-muted)] text-center py-6">
                  Type at least 2 characters to search...
                </div>
              )}
              {searchResults && (
                <>
                  {searchResults.projects.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setSearchOpen(false);
                        router.push(`/projects/${p.id}`);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] text-xs flex justify-between"
                    >
                      <span>
                        <strong>{p.key}</strong> — {p.name}
                      </span>
                      <span className="text-[var(--text-muted)]">{p.healthStatus}</span>
                    </button>
                  ))}
                  {searchResults.issues.map((i) => (
                    <button
                      key={i.id}
                      onClick={() => {
                        setSearchOpen(false);
                        router.push(`/tasks?q=${i.key}`);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] text-xs flex justify-between"
                    >
                      <span className="truncate">
                        <strong>{i.key}</strong> {i.title}
                      </span>
                      <span className="text-[var(--text-muted)] ml-2">{i.status}</span>
                    </button>
                  ))}
                  {searchResults.mergeRequests.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        setSearchOpen(false);
                        router.push(`/merge-requests`);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-hover)] text-xs flex justify-between"
                    >
                      <span className="truncate">
                        <strong>!{m.externalIid}</strong> {m.title}
                      </span>
                      <span className="text-[var(--text-muted)] ml-2">{m.state}</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
