"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { RoleKey } from "@/generated/prisma/enums";

export interface ClientUser {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  demoMode: boolean;
  roleId: string;
  roleKey: RoleKey;
  roleName: string;
  email: string;
  username: string;
  fullName: string;
  title: string;
  avatarColor: string;
  isDemo: boolean;
  themePreference: string;
  notificationPrefs: Record<string, unknown>;
}

interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  text: string;
}

interface DevSyncContextValue {
  user: ClientUser | null;
  permissions: string[];
  navSections: string[];
  dashboardFocus: string;
  loading: boolean;
  theme: "dark" | "light";
  toggleTheme: () => void;
  setTheme: (theme: "dark" | "light") => void;
  refreshUser: () => Promise<void>;
  hasPerm: (perm: string) => boolean;
  notify: (text: string, type?: "success" | "error" | "info") => void;
}

const DevSyncContext = createContext<DevSyncContextValue>({
  user: null,
  permissions: [],
  navSections: [],
  dashboardFocus: "",
  loading: true,
  theme: "dark",
  toggleTheme: () => {},
  setTheme: () => {},
  refreshUser: async () => {},
  hasPerm: () => false,
  notify: () => {},
});

export function DevSyncProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [navSections, setNavSections] = useState<string[]>([]);
  const [dashboardFocus, setDashboardFocus] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [theme, setThemeState] = useState<"dark" | "light">("dark");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const applyThemeClass = useCallback((t: "dark" | "light") => {
    if (typeof document === "undefined") return;
    const html = document.documentElement;
    html.classList.remove("dark", "light");
    html.classList.add(t);
    localStorage.setItem("devsync_theme", t);
  }, []);

  const setTheme = useCallback(
    (t: "dark" | "light") => {
      setThemeState(t);
      applyThemeClass(t);
      fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themePreference: t }),
      }).catch(() => {});
    },
    [applyThemeClass]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  const notify = useCallback(
    (text: string, type: "success" | "error" | "info" = "info") => {
      const id = Math.random().toString(36).slice(2);
      setToasts((prev) => [...prev, { id, type, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setPermissions([]);
        setNavSections([]);
        setLoading(false);
        return;
      }
      const data = await res.json();
      setUser(data.user);
      setPermissions(data.permissions ?? []);
      setNavSections(data.navSections ?? []);
      setDashboardFocus(data.dashboardFocus ?? "");
      const saved =
        typeof window !== "undefined"
          ? (localStorage.getItem("devsync_theme") as "dark" | "light" | null)
          : null;
      const resolvedTheme =
        saved ?? (data.user?.themePreference === "light" ? "light" : "dark");
      setThemeState(resolvedTheme);
      applyThemeClass(resolvedTheme);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [applyThemeClass]);

  useEffect(() => {
    const saved =
      typeof window !== "undefined"
        ? (localStorage.getItem("devsync_theme") as "dark" | "light" | null)
        : null;
    if (saved === "light" || saved === "dark") {
      applyThemeClass(saved);
    }
    const timer = setTimeout(() => {
      if (saved === "light" || saved === "dark") {
        setThemeState(saved);
      }
      void refreshUser();
    }, 0);
    return () => clearTimeout(timer);
  }, [applyThemeClass, refreshUser]);

  const hasPerm = useCallback(
    (perm: string) => permissions.includes(perm),
    [permissions]
  );

  return (
    <DevSyncContext.Provider
      value={{
        user,
        permissions,
        navSections,
        dashboardFocus,
        loading,
        theme,
        toggleTheme,
        setTheme,
        refreshUser,
        hasPerm,
        notify,
      }}
    >
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-3 rounded-xl border shadow-lg text-sm font-medium backdrop-blur-md transition-all ${
              t.type === "error"
                ? "bg-rose-950/90 border-rose-500/40 text-rose-100"
                : t.type === "success"
                ? "bg-emerald-950/90 border-emerald-500/40 text-emerald-100"
                : "bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]"
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </DevSyncContext.Provider>
  );
}

export function useDevSync() {
  return useContext(DevSyncContext);
}
