import { RoleKey } from "@/generated/prisma/enums";

export type Permission =
  | "org:manage"
  | "users:manage"
  | "roles:view"
  | "integrations:manage"
  | "integrations:sync"
  | "projects:read"
  | "projects:write"
  | "projects:budget"
  | "milestones:manage"
  | "tasks:read"
  | "tasks:create"
  | "tasks:update_own"
  | "tasks:update_any"
  | "tasks:assign"
  | "tasks:qa_update"
  | "sprints:read"
  | "sprints:manage"
  | "scrum:manage"
  | "standups:submit"
  | "standups:view_all"
  | "blockers:create"
  | "blockers:manage"
  | "gitlab:read"
  | "mr:review"
  | "mr:assign_reviewer"
  | "collaboration:read"
  | "collaboration:write"
  | "collaboration:announce"
  | "reports:view"
  | "reports:executive"
  | "reports:export"
  | "ai:query"
  | "settings:org";

export interface RoleDefinition {
  key: RoleKey;
  name: string;
  shortLabel: string;
  description: string;
  accentColor: string;
  permissions: Permission[];
  navSections: string[];
  dashboardFocus: string;
}

const ALL_NAV = [
  "overview",
  "workspace",
  "projects",
  "tasks",
  "sprints",
  "scrum",
  "gitlab",
  "merge-requests",
  "team",
  "collaboration",
  "reports",
  "assistant",
  "integrations",
  "settings",
];

export const ROLE_DEFINITIONS: Record<RoleKey, RoleDefinition> = {
  SUPER_ADMIN: {
    key: "SUPER_ADMIN",
    name: "Super Admin",
    shortLabel: "Admin",
    description:
      "Full organization governance, user & role administration, integrations, and org-wide analytics.",
    accentColor: "#f43f5e",
    permissions: [
      "org:manage",
      "users:manage",
      "roles:view",
      "integrations:manage",
      "integrations:sync",
      "projects:read",
      "projects:write",
      "projects:budget",
      "milestones:manage",
      "tasks:read",
      "tasks:create",
      "tasks:update_own",
      "tasks:update_any",
      "tasks:assign",
      "tasks:qa_update",
      "sprints:read",
      "sprints:manage",
      "scrum:manage",
      "standups:submit",
      "standups:view_all",
      "blockers:create",
      "blockers:manage",
      "gitlab:read",
      "mr:review",
      "mr:assign_reviewer",
      "collaboration:read",
      "collaboration:write",
      "collaboration:announce",
      "reports:view",
      "reports:executive",
      "reports:export",
      "ai:query",
      "settings:org",
    ],
    navSections: ALL_NAV,
    dashboardFocus: "Organization Governance & Platform Health",
  },
  PROJECT_OWNER: {
    key: "PROJECT_OWNER",
    name: "Project Owner",
    shortLabel: "PO",
    description:
      "Executive visibility into project health, budgets, deadlines, delivery risks, and outcomes.",
    accentColor: "#a855f7",
    permissions: [
      "roles:view",
      "projects:read",
      "projects:write",
      "projects:budget",
      "milestones:manage",
      "tasks:read",
      "sprints:read",
      "standups:view_all",
      "blockers:create",
      "gitlab:read",
      "collaboration:read",
      "collaboration:write",
      "collaboration:announce",
      "reports:view",
      "reports:executive",
      "reports:export",
      "ai:query",
    ],
    navSections: [
      "overview",
      "projects",
      "tasks",
      "sprints",
      "team",
      "collaboration",
      "reports",
      "assistant",
      "settings",
    ],
    dashboardFocus: "Portfolio Health, Budgets, Risks & Executive Delivery",
  },
  PROJECT_MANAGER: {
    key: "PROJECT_MANAGER",
    name: "Project Manager",
    shortLabel: "PM",
    description:
      "Manage project activities, assign tasks, track deadlines, workload, milestones, and sprint progress.",
    accentColor: "#3b82f6",
    permissions: [
      "roles:view",
      "users:manage",
      "integrations:sync",
      "projects:read",
      "projects:write",
      "projects:budget",
      "milestones:manage",
      "tasks:read",
      "tasks:create",
      "tasks:update_own",
      "tasks:update_any",
      "tasks:assign",
      "sprints:read",
      "sprints:manage",
      "standups:view_all",
      "blockers:create",
      "blockers:manage",
      "gitlab:read",
      "collaboration:read",
      "collaboration:write",
      "collaboration:announce",
      "reports:view",
      "reports:executive",
      "reports:export",
      "ai:query",
    ],
    navSections: [
      "overview",
      "workspace",
      "projects",
      "tasks",
      "sprints",
      "scrum",
      "gitlab",
      "merge-requests",
      "team",
      "collaboration",
      "reports",
      "assistant",
      "integrations",
      "settings",
    ],
    dashboardFocus: "Delivery Milestones, Workload Balance & Task Deadlines",
  },
  SCRUM_MASTER: {
    key: "SCRUM_MASTER",
    name: "Scrum Master",
    shortLabel: "SM",
    description:
      "Lead sprint planning, daily standups, blocker resolution, velocity tracking, and retrospectives.",
    accentColor: "#10b981",
    permissions: [
      "roles:view",
      "integrations:sync",
      "projects:read",
      "tasks:read",
      "tasks:create",
      "tasks:update_any",
      "tasks:assign",
      "sprints:read",
      "sprints:manage",
      "scrum:manage",
      "standups:submit",
      "standups:view_all",
      "blockers:create",
      "blockers:manage",
      "gitlab:read",
      "collaboration:read",
      "collaboration:write",
      "collaboration:announce",
      "reports:view",
      "reports:export",
      "ai:query",
    ],
    navSections: [
      "overview",
      "workspace",
      "projects",
      "tasks",
      "sprints",
      "scrum",
      "gitlab",
      "merge-requests",
      "team",
      "collaboration",
      "reports",
      "assistant",
      "settings",
    ],
    dashboardFocus: "Sprint Velocity, Standup Compliance & Blocker Resolution",
  },
  TEAM_LEAD: {
    key: "TEAM_LEAD",
    name: "Team Lead",
    shortLabel: "Lead",
    description:
      "Oversee engineering execution, Merge Requests, code review assignments, and team workload.",
    accentColor: "#06b6d4",
    permissions: [
      "roles:view",
      "integrations:sync",
      "projects:read",
      "tasks:read",
      "tasks:create",
      "tasks:update_any",
      "tasks:assign",
      "sprints:read",
      "standups:submit",
      "standups:view_all",
      "blockers:create",
      "blockers:manage",
      "gitlab:read",
      "mr:review",
      "mr:assign_reviewer",
      "collaboration:read",
      "collaboration:write",
      "reports:view",
      "reports:export",
      "ai:query",
    ],
    navSections: [
      "overview",
      "workspace",
      "projects",
      "tasks",
      "sprints",
      "scrum",
      "gitlab",
      "merge-requests",
      "team",
      "collaboration",
      "reports",
      "assistant",
      "settings",
    ],
    dashboardFocus: "Code Review Queue, MR Throughput & Engineering Workload",
  },
  DEVELOPER: {
    key: "DEVELOPER",
    name: "Developer",
    shortLabel: "Dev",
    description:
      "Execute assigned tasks, manage GitLab Merge Requests, log standups, and resolve blockers.",
    accentColor: "#6366f1",
    permissions: [
      "projects:read",
      "tasks:read",
      "tasks:create",
      "tasks:update_own",
      "sprints:read",
      "standups:submit",
      "standups:view_all",
      "blockers:create",
      "gitlab:read",
      "mr:review",
      "collaboration:read",
      "collaboration:write",
      "reports:view",
      "ai:query",
    ],
    navSections: [
      "overview",
      "workspace",
      "projects",
      "tasks",
      "sprints",
      "scrum",
      "gitlab",
      "merge-requests",
      "collaboration",
      "reports",
      "assistant",
      "settings",
    ],
    dashboardFocus: "Assigned Tasks, Active MRs, Code Reviews & Daily Standup",
  },
  QA_ENGINEER: {
    key: "QA_ENGINEER",
    name: "QA Engineer",
    shortLabel: "QA",
    description:
      "Manage testing tasks, track bugs, verify Jira issues, and flag quality blockers.",
    accentColor: "#f59e0b",
    permissions: [
      "projects:read",
      "tasks:read",
      "tasks:create",
      "tasks:update_own",
      "tasks:qa_update",
      "sprints:read",
      "standups:submit",
      "standups:view_all",
      "blockers:create",
      "gitlab:read",
      "collaboration:read",
      "collaboration:write",
      "reports:view",
      "reports:export",
      "ai:query",
    ],
    navSections: [
      "overview",
      "workspace",
      "projects",
      "tasks",
      "sprints",
      "scrum",
      "gitlab",
      "merge-requests",
      "collaboration",
      "reports",
      "assistant",
      "settings",
    ],
    dashboardFocus: "Testing Queue, Open Bugs & Release Quality Readiness",
  },
  VIEWER: {
    key: "VIEWER",
    name: "Viewer",
    shortLabel: "Viewer",
    description:
      "Read-only stakeholder access to permitted project dashboards, statuses, and reports.",
    accentColor: "#64748b",
    permissions: [
      "projects:read",
      "tasks:read",
      "sprints:read",
      "gitlab:read",
      "collaboration:read",
      "reports:view",
    ],
    navSections: [
      "overview",
      "projects",
      "reports",
      "settings",
    ],
    dashboardFocus: "Read-Only Project Visibility & Executive Summaries",
  },
};

export function hasPermission(roleKey: RoleKey, permission: Permission): boolean {
  const def = ROLE_DEFINITIONS[roleKey];
  if (!def) return false;
  return def.permissions.includes(permission);
}

export function hasAnyPermission(
  roleKey: RoleKey,
  permissions: Permission[]
): boolean {
  return permissions.some((p) => hasPermission(roleKey, p));
}

export function getRoleDefinition(roleKey: RoleKey): RoleDefinition {
  return ROLE_DEFINITIONS[roleKey] ?? ROLE_DEFINITIONS.VIEWER;
}
