"use client";

import React from "react";
import Link from "next/link";
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  Bug,
  Calendar,
  CheckCircle2,
  DollarSign,
  FlaskConical,
  FolderKanban,
  GitMerge,
  GitPullRequest,
  Kanban,
  ListChecks,
  Plug,
  Shield,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  HealthBadge,
  IntegrationStatusBadge,
  PipelineBadge,
  PriorityBadge,
  TaskStatusBadge,
} from "@/components/ui/Badges";

export interface DashboardPayload {
  demoMode: boolean;
  roleKey: string;
  kpis: {
    activeProjects: number;
    totalTeamMembers: number;
    tasksCompleted: number;
    tasksInProgress: number;
    overdueTasks: number;
    activeSprints: number;
    sprintCompletionPct: number;
    openMergeRequests: number;
    pendingCodeReviews: number;
    openBugs: number;
    blockedTasks: number;
    projectHealthScore: number;
  };
  charts: {
    taskCompletionTrend: Array<{ date: string; completed: number; remaining: number }>;
    sprintProgressChart: Array<{
      name: string;
      completed: number;
      remaining: number;
      velocity: number;
    }>;
    teamWorkloadChart: Array<{
      name: string;
      activePoints: number;
      completedPoints: number;
      activeTasks: number;
    }>;
    developmentActivityChart: Array<{
      date: string;
      commits: number;
      mrsOpened: number;
      mrsMerged: number;
    }>;
    mrActivityChart: Array<{ status: string; count: number }>;
    projectDeliveryChart: Array<{
      key: string;
      name: string;
      deliveryPct: number;
      healthScore: number;
      healthStatus: string;
      openBlockers: number;
    }>;
  };
  projects: Array<{
    id: string;
    key: string;
    name: string;
    healthStatus: string;
    healthScore: number;
    healthReasons: Array<{ message: string; severity: string }>;
    owner?: { fullName: string } | null;
    manager?: { fullName: string } | null;
    targetDate?: string | null;
  }>;
  activities: Array<{
    id: string;
    summary: string;
    createdAt: string;
    actor?: { fullName: string } | null;
    project?: { key: string } | null;
  }>;
  notifications: Array<{
    id: string;
    severity: string;
    title: string;
    message: string;
    linkUrl?: string | null;
  }>;
  roleInsights: {
    usersByRole: Array<{ role: string; count: number }>;
    integrations: Array<{
      id: string;
      provider: string;
      name: string;
      status: string;
      lastSyncAt: string | null;
      lastSyncError: string | null;
    }>;
    budgets: Array<{
      id: string;
      key: string;
      name: string;
      budgetCents: number;
      spentCents: number;
      utilizationPct: number;
      targetDate: string | null;
      healthStatus: string;
      healthScore: number;
    }>;
    milestones: Array<{
      id: string;
      title: string;
      dueDate: string;
      status: string;
      project: { key: string; name: string };
    }>;
    standupSummary: {
      submittedToday: number;
      totalSquadMembers: number;
      mySubmittedToday: boolean;
      missingMembers: Array<{ id: string; fullName: string; teamName: string }>;
      recentUpdates: Array<{
        id: string;
        today: string;
        hasBlocker: boolean;
        user: { fullName: string };
        team: { name: string };
      }>;
    };
    openBlockers: Array<{
      id: string;
      title: string;
      severity: string;
      status: string;
      project: { key: string };
      issue?: { key: string } | null;
      assignee?: { fullName: string } | null;
    }>;
    overdueIssues: Array<{
      id: string;
      key: string;
      title: string;
      status: string;
      priority: string;
      dueDate: string | null;
      project: { key: string };
      assignee?: { fullName: string } | null;
    }>;
    pendingReviewsQueue: Array<{
      id: string;
      externalIid: number;
      title: string;
      pipelineStatus: string;
      jiraIssueKey: string | null;
      approvalsCount: number;
      approvalsRequired: number;
      project: { key: string };
      author?: { fullName: string } | null;
    }>;
    failedPipelines: Array<{
      id: string;
      externalIid: number;
      title: string;
      project: { key: string };
      author?: { fullName: string } | null;
    }>;
    myTasks: Array<{
      id: string;
      key: string;
      title: string;
      status: string;
      priority: string;
      storyPoints: number;
      dueDate: string | null;
      project: { key: string };
    }>;
    myMrs: Array<{
      id: string;
      externalIid: number;
      title: string;
      state: string;
      pipelineStatus: string;
      jiraIssueKey: string | null;
      project: { key: string };
    }>;
    qaTestingQueue: Array<{
      id: string;
      key: string;
      title: string;
      issueType: string;
      priority: string;
      status: string;
      project: { key: string };
      assignee?: { fullName: string } | null;
    }>;
    openBugsList: Array<{
      id: string;
      key: string;
      title: string;
      priority: string;
      status: string;
      project: { key: string };
      assignee?: { fullName: string } | null;
    }>;
    retrospectives: Array<{
      id: string;
      title: string;
      project: { key: string };
      actionItems: Array<{ owner: string; task: string }>;
    }>;
  };
}

interface RoleActions {
  onUpdateTaskStatus: (id: string, status: string) => Promise<void>;
  onResolveBlocker: (id: string) => Promise<void>;
  onRemindStandups: (userIds: string[]) => Promise<void>;
}

const TOOLTIP_STYLE = {
  backgroundColor: "var(--bg-card)",
  borderColor: "var(--border-strong)",
  color: "var(--text-primary)",
  borderRadius: 10,
  fontSize: 12,
  boxShadow: "0 10px 25px rgba(0,0,0,0.18)",
};

const MONO_SERIES = ["#52525b", "#71717a", "#a1a1aa", "#10b981", "#f59e0b"];

function MetricTile({
  label,
  value,
  meta,
  icon: Icon,
  href,
  valueTone = "text-[var(--text-primary)]",
}: {
  label: string;
  value: string | number;
  meta: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  valueTone?: string;
}) {
  const card = (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-5 py-4 hover:border-[var(--border-strong)] transition-colors">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </span>
        <Icon className="w-4 h-4 text-[var(--text-muted)]" />
      </div>
      <div className={`text-3xl font-semibold tracking-tight tabular-nums mt-2 ${valueTone}`}>
        {value}
      </div>
      <div className="text-xs text-[var(--text-secondary)] mt-1 truncate">
        {meta}
      </div>
    </div>
  );
  return href ? <Link href={href}>{card}</Link> : card;
}

function ChartCard({
  title,
  subtitle,
  empty = false,
  emptyText = "No data available yet. Create a project or sync Jira / GitLab.",
  children,
  className = "",
}: {
  title: string;
  subtitle: string;
  empty?: boolean;
  emptyText?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 ${className}`}
    >
      <div className="mb-4">
        <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>
      </div>
      <div className="h-64">
        {empty ? (
          <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-lg">
            {emptyText}
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

/* =========================================================
   1. SUPER ADMIN — Platform Governance & Integration Telemetry
   ========================================================= */
function SuperAdminDashboard({ data }: { data: DashboardPayload }) {
  const connectedCount = data.roleInsights.integrations.filter(
    (i) => i.status === "CONNECTED"
  ).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label="Active Projects" value={data.kpis.activeProjects} meta="Organization portfolio" icon={FolderKanban} href="/projects" />
        <MetricTile label="Org Members" value={data.kpis.totalTeamMembers} meta="Across 8 RBAC roles" icon={Users} href="/team" />
        <MetricTile label="Connected Services" value={`${connectedCount}/${data.roleInsights.integrations.length}`} meta="Jira, GitLab & AI" icon={Plug} href="/integrations" />
        <MetricTile label="Avg Health Score" value={data.projects.length > 0 ? `${data.kpis.projectHealthScore}%` : "—"} meta="Deterministic rule score" icon={Shield} href="/settings" valueTone={data.projects.length === 0 ? "text-[var(--text-muted)]" : data.kpis.projectHealthScore >= 80 ? "text-emerald-500" : "text-amber-500"} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ChartCard
          title="Project Delivery vs Health Index"
          subtitle="Completion % compared against health score"
          empty={data.charts.projectDeliveryChart.length === 0}
          className="lg:col-span-7"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.charts.projectDeliveryChart} barGap={6}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="key" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="deliveryPct" name="Completion %" fill="#71717a" radius={[4, 4, 0, 0]} />
              <Bar dataKey="healthScore" name="Health Score" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Users by Role"
          subtitle="Access control distribution"
          className="lg:col-span-5"
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data.roleInsights.usersByRole}
                dataKey="count"
                nameKey="role"
                innerRadius={56}
                outerRadius={86}
                paddingAngle={2}
              >
                {data.roleInsights.usersByRole.map((entry, i) => (
                  <Cell key={entry.role} fill={MONO_SERIES[i % MONO_SERIES.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-sm font-semibold">Platform Integrations</h3>
          <Link href="/integrations" className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            Manage →
          </Link>
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              <th className="px-5 py-2.5">Integration</th>
              <th className="px-5 py-2.5">Provider</th>
              <th className="px-5 py-2.5">Status</th>
              <th className="px-5 py-2.5">Last Sync</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {data.roleInsights.integrations.map((int) => (
              <tr key={int.id} className="hover:bg-[var(--bg-hover)]">
                <td className="px-5 py-3 font-medium">{int.name}</td>
                <td className="px-5 py-3 font-mono text-[var(--text-secondary)]">{int.provider}</td>
                <td className="px-5 py-3"><IntegrationStatusBadge status={int.status} /></td>
                <td className="px-5 py-3 text-[var(--text-secondary)] tabular-nums">
                  {int.lastSyncAt ? new Date(int.lastSyncAt).toLocaleString() : "Not connected"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================
   2. PROJECT OWNER — Portfolio Health, Budget & Milestones
   ========================================================= */
function ProjectOwnerDashboard({ data }: { data: DashboardPayload }) {
  const totalBudget = data.roleInsights.budgets.reduce((s, b) => s + b.budgetCents, 0);
  const totalSpent = data.roleInsights.budgets.reduce((s, b) => s + b.spentCents, 0);
  const utilPct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;
  const doneMilestones = data.roleInsights.milestones.filter(
    (m) => m.status === "COMPLETED"
  ).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label="Portfolio Health" value={`${data.kpis.projectHealthScore}/100`} meta={`${data.kpis.activeProjects} active projects`} icon={Shield} href="/projects" valueTone={data.kpis.projectHealthScore >= 80 ? "text-emerald-500" : "text-amber-500"} />
        <MetricTile label="Total Budget" value={`$${Math.round(totalBudget / 100000)}k`} meta={`$${Math.round(totalSpent / 100000)}k spent to date`} icon={DollarSign} />
        <MetricTile label="Budget Utilization" value={`${utilPct}%`} meta="Across funded programs" icon={Kanban} href="/reports" />
        <MetricTile label="Milestones Delivered" value={`${doneMilestones}/${data.roleInsights.milestones.length}`} meta="Roadmap checkpoints" icon={Calendar} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ChartCard
          title="Budget Utilization by Project (%)"
          subtitle="Spent vs allocated capital"
          className="lg:col-span-6"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.roleInsights.budgets}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="key" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="utilizationPct" name="Budget Used %" fill="#52525b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Portfolio Delivery vs Health"
          subtitle="Execution progress alongside health score"
          className="lg:col-span-6"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.charts.projectDeliveryChart}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="key" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="deliveryPct" name="Delivery %" fill="#a1a1aa" radius={[4, 4, 0, 0]} />
              <Bar dataKey="healthScore" name="Health" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-sm font-semibold">Portfolio Summary</h3>
          <Link href="/projects" className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            All Projects →
          </Link>
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              <th className="px-5 py-2.5">Project</th>
              <th className="px-5 py-2.5">Health</th>
              <th className="px-5 py-2.5">Budget</th>
              <th className="px-5 py-2.5">Utilization</th>
              <th className="px-5 py-2.5">Target Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {data.roleInsights.budgets.map((b) => (
              <tr key={b.id} className="hover:bg-[var(--bg-hover)]">
                <td className="px-5 py-3 font-medium">
                  <Link href={`/projects/${b.id}`} className="hover:underline">
                    <span className="font-mono text-[var(--text-muted)] mr-2">{b.key}</span>
                    {b.name}
                  </Link>
                </td>
                <td className="px-5 py-3"><HealthBadge status={b.healthStatus} score={b.healthScore} /></td>
                <td className="px-5 py-3 tabular-nums">${(b.budgetCents / 100).toLocaleString()}</td>
                <td className="px-5 py-3 tabular-nums">{b.utilizationPct}%</td>
                <td className="px-5 py-3 tabular-nums text-[var(--text-secondary)]">{b.targetDate ? b.targetDate.slice(0, 10) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================
   3. PROJECT MANAGER — Deadlines, Workload & Sprints
   ========================================================= */
function ProjectManagerDashboard({ data }: { data: DashboardPayload }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label="In Progress" value={data.kpis.tasksInProgress} meta={`${data.kpis.tasksCompleted} completed`} icon={ListChecks} href="/tasks" />
        <MetricTile label="Overdue Tasks" value={data.kpis.overdueTasks} meta="Past target due date" icon={AlertTriangle} href="/tasks" valueTone={data.kpis.overdueTasks > 0 ? "text-rose-500" : "text-emerald-500"} />
        <MetricTile label="Sprint Completion" value={`${data.kpis.sprintCompletionPct}%`} meta={`${data.kpis.activeSprints} active sprints`} icon={Kanban} href="/sprints" />
        <MetricTile label="Active Blockers" value={data.roleInsights.openBlockers.length} meta="Impacting schedule" icon={AlertOctagon} href="/scrum" valueTone={data.roleInsights.openBlockers.length > 0 ? "text-amber-500" : "text-emerald-500"} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ChartCard
          title="Team Workload Distribution"
          subtitle="Active vs completed story points per member"
          className="lg:col-span-6"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.charts.teamWorkloadChart}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="activePoints" name="Active Pts" fill="#71717a" radius={[4, 4, 0, 0]} />
              <Bar dataKey="completedPoints" name="Done Pts" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Sprint Progress"
          subtitle="Story point burn across sprints"
          className="lg:col-span-6"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.charts.sprintProgressChart}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#71717a" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="completed" name="Completed" stackId="a" fill="#10b981" />
              <Bar dataKey="remaining" name="Remaining" stackId="a" fill="#a1a1aa" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-sm font-semibold">Overdue &amp; Priority Deadlines</h3>
          <Link href="/tasks" className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            All Tasks →
          </Link>
        </div>
        {data.roleInsights.overdueIssues.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)]">No overdue tasks right now.</div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-5 py-2.5">Issue</th>
                <th className="px-5 py-2.5">Status</th>
                <th className="px-5 py-2.5">Priority</th>
                <th className="px-5 py-2.5">Assignee</th>
                <th className="px-5 py-2.5">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {data.roleInsights.overdueIssues.slice(0, 6).map((t) => (
                <tr key={t.id} className="hover:bg-[var(--bg-hover)]">
                  <td className="px-5 py-3 font-medium">
                    <span className="font-mono text-[var(--text-muted)] mr-2">{t.key}</span>
                    {t.title}
                  </td>
                  <td className="px-5 py-3"><TaskStatusBadge status={t.status} /></td>
                  <td className="px-5 py-3"><PriorityBadge priority={t.priority} /></td>
                  <td className="px-5 py-3 text-[var(--text-secondary)]">{t.assignee?.fullName ?? "Unassigned"}</td>
                  <td className="px-5 py-3 text-rose-500 tabular-nums">{t.dueDate?.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   4. SCRUM MASTER — Standup Compliance, Blockers & Velocity
   ========================================================= */
function ScrumMasterDashboard({
  data,
  actions,
}: {
  data: DashboardPayload;
  actions: RoleActions;
}) {
  const { standupSummary, openBlockers } = data.roleInsights;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label="Standups Today" value={`${standupSummary.submittedToday}/${standupSummary.totalSquadMembers}`} meta="Daily squad check-in" icon={Users} href="/scrum" />
        <MetricTile label="Missing Updates" value={standupSummary.missingMembers.length} meta="Members pending today" icon={BellRing} href="/scrum" valueTone={standupSummary.missingMembers.length > 0 ? "text-amber-500" : "text-emerald-500"} />
        <MetricTile label="Open Blockers" value={openBlockers.length} meta="Active impediments" icon={AlertOctagon} href="/scrum" valueTone={openBlockers.length > 0 ? "text-rose-500" : "text-emerald-500"} />
        <MetricTile label="Sprint Completion" value={`${data.kpis.sprintCompletionPct}%`} meta={`${data.kpis.activeSprints} sprints running`} icon={Kanban} href="/sprints" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ChartCard
          title="Sprint Velocity & Scope"
          subtitle="Completed vs remaining story points"
          className="lg:col-span-6"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.charts.sprintProgressChart}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#71717a" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="completed" name="Completed" stackId="a" fill="#10b981" />
              <Bar dataKey="remaining" name="Remaining" stackId="a" fill="#71717a" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Task Flow Trend"
          subtitle="Active scope vs daily completions"
          className="lg:col-span-6"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.charts.taskCompletionTrend}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Area type="monotone" dataKey="remaining" name="Active" stroke="#71717a" fill="#71717a" fillOpacity={0.14} />
              <Area type="monotone" dataKey="completed" name="Done" stroke="#10b981" fill="#10b981" fillOpacity={0.22} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-sm font-semibold">Active Blockers &amp; Standup Follow-ups</h3>
          <div className="flex items-center gap-2">
            {standupSummary.missingMembers.length > 0 && (
              <button
                onClick={() => actions.onRemindStandups(standupSummary.missingMembers.map((m) => m.id))}
                className="px-3 py-1 rounded-lg btn-primary text-xs"
              >
                Remind Missing ({standupSummary.missingMembers.length})
              </button>
            )}
          </div>
        </div>
        {openBlockers.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)]">No open blockers.</div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-5 py-2.5">Project</th>
                <th className="px-5 py-2.5">Blocker</th>
                <th className="px-5 py-2.5">Severity</th>
                <th className="px-5 py-2.5">Owner</th>
                <th className="px-5 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {openBlockers.map((b) => (
                <tr key={b.id} className="hover:bg-[var(--bg-hover)]">
                  <td className="px-5 py-3 font-mono text-[var(--text-muted)]">{b.project.key}</td>
                  <td className="px-5 py-3 font-medium">{b.title}</td>
                  <td className="px-5 py-3 text-rose-500 font-semibold">{b.severity}</td>
                  <td className="px-5 py-3 text-[var(--text-secondary)]">{b.assignee?.fullName ?? "Unassigned"}</td>
                  <td className="px-5 py-3 text-right">
                    <button
                      onClick={() => actions.onResolveBlocker(b.id)}
                      className="px-2.5 py-1 rounded-md border border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] text-xs font-medium"
                    >
                      Resolve
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   5. TEAM LEAD — Code Reviews, MRs & Pipeline Stability
   ========================================================= */
function TeamLeadDashboard({ data }: { data: DashboardPayload }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label="Open Merge Requests" value={data.kpis.openMergeRequests} meta="Awaiting review or merge" icon={GitMerge} href="/merge-requests" />
        <MetricTile label="Pending Code Reviews" value={data.kpis.pendingCodeReviews} meta="Assigned reviewer queue" icon={GitPullRequest} href="/merge-requests" valueTone="text-amber-500" />
        <MetricTile label="Failed CI Pipelines" value={data.roleInsights.failedPipelines.length} meta="Blocking merges" icon={AlertOctagon} href="/gitlab" valueTone={data.roleInsights.failedPipelines.length > 0 ? "text-rose-500" : "text-emerald-500"} />
        <MetricTile label="Active Engineers" value={data.kpis.totalTeamMembers} meta="Team capacity" icon={Users} href="/team" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ChartCard
          title="Engineering Activity Over Time"
          subtitle="Daily commits, MRs opened, and MRs merged"
          className="lg:col-span-7"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.charts.developmentActivityChart}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="commits" name="Commits" stroke="#71717a" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="mrsOpened" name="MRs Opened" stroke="#f59e0b" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="mrsMerged" name="MRs Merged" stroke="#10b981" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Merge Request State"
          subtitle="Repository MR distribution"
          className="lg:col-span-5"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.charts.mrActivityChart}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="status" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="count" name="MRs" fill="#52525b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-sm font-semibold">Open Merge Requests</h3>
          <Link href="/merge-requests" className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            Review Queue →
          </Link>
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              <th className="px-5 py-2.5">MR</th>
              <th className="px-5 py-2.5">Author</th>
              <th className="px-5 py-2.5">Jira</th>
              <th className="px-5 py-2.5">Approvals</th>
              <th className="px-5 py-2.5">CI Pipeline</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {data.roleInsights.pendingReviewsQueue.slice(0, 6).map((mr) => (
              <tr key={mr.id} className="hover:bg-[var(--bg-hover)]">
                <td className="px-5 py-3 font-medium">
                  <span className="font-mono text-[var(--text-muted)] mr-2">!{mr.externalIid}</span>
                  {mr.title}
                </td>
                <td className="px-5 py-3 text-[var(--text-secondary)]">{mr.author?.fullName ?? "—"}</td>
                <td className="px-5 py-3 font-mono">{mr.jiraIssueKey ?? "—"}</td>
                <td className="px-5 py-3 tabular-nums">{mr.approvalsCount}/{mr.approvalsRequired}</td>
                <td className="px-5 py-3"><PipelineBadge status={mr.pipelineStatus} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================
   6. DEVELOPER — My Tasks, My MRs & Standup Status
   ========================================================= */
function DeveloperDashboard({
  data,
  actions,
}: {
  data: DashboardPayload;
  actions: RoleActions;
}) {
  const { myTasks, myMrs, standupSummary } = data.roleInsights;
  const activeCount = myTasks.filter((t) => t.status !== "DONE").length;
  const doneCount = myTasks.filter((t) => t.status === "DONE").length;

  const myStatusSeries = [
    { status: "To Do", count: myTasks.filter((t) => t.status === "TODO" || t.status === "BACKLOG").length },
    { status: "In Progress", count: myTasks.filter((t) => t.status === "IN_PROGRESS").length },
    { status: "In Review", count: myTasks.filter((t) => t.status === "IN_REVIEW" || t.status === "TESTING").length },
    { status: "Done", count: doneCount },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label="My Active Tasks" value={activeCount} meta="Assigned to me" icon={ListChecks} href="/workspace" />
        <MetricTile label="Completed by Me" value={doneCount} meta="Delivered tasks" icon={CheckCircle2} valueTone="text-emerald-500" />
        <MetricTile label="My MRs & Reviews" value={myMrs.length} meta="Open / requested" icon={GitMerge} href="/merge-requests" />
        <MetricTile label="Today's Standup" value={standupSummary.mySubmittedToday ? "Submitted" : "Pending"} meta="Daily check-in" icon={Users} href="/workspace" valueTone={standupSummary.mySubmittedToday ? "text-emerald-500" : "text-amber-500"} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ChartCard
          title="My Task Distribution"
          subtitle="Tasks across workflow stages"
          className="lg:col-span-5"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={myStatusSeries}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="status" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="count" name="Tasks" fill="#52525b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Sprint Completion Trend"
          subtitle="Team completion velocity over recent days"
          className="lg:col-span-7"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.charts.taskCompletionTrend}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Area type="monotone" dataKey="remaining" name="Active" stroke="#71717a" fill="#71717a" fillOpacity={0.14} />
              <Area type="monotone" dataKey="completed" name="Done" stroke="#10b981" fill="#10b981" fillOpacity={0.22} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-sm font-semibold">My Assigned Jira Tasks</h3>
          <Link href="/sprints" className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            Sprint Board →
          </Link>
        </div>
        {myTasks.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)]">No tasks assigned.</div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-5 py-2.5">Task</th>
                <th className="px-5 py-2.5">Priority</th>
                <th className="px-5 py-2.5">Pts</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {myTasks.slice(0, 6).map((t) => (
                <tr key={t.id} className="hover:bg-[var(--bg-hover)]">
                  <td className="px-5 py-3 font-medium">
                    <span className="font-mono text-[var(--text-muted)] mr-2">{t.key}</span>
                    {t.title}
                  </td>
                  <td className="px-5 py-3"><PriorityBadge priority={t.priority} /></td>
                  <td className="px-5 py-3 tabular-nums">{t.storyPoints}</td>
                  <td className="px-5 py-3">
                    <select
                      value={t.status}
                      onChange={(e) => actions.onUpdateTaskStatus(t.id, e.target.value)}
                      className="text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
                    >
                      {["BACKLOG", "TODO", "IN_PROGRESS", "IN_REVIEW", "TESTING", "DONE", "BLOCKED"].map((s) => (
                        <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   7. QA ENGINEER — Testing Queue, Open Bugs & CI Stability
   ========================================================= */
function QaEngineerDashboard({
  data,
  actions,
}: {
  data: DashboardPayload;
  actions: RoleActions;
}) {
  const { qaTestingQueue, openBugsList, failedPipelines } = data.roleInsights;
  const highBugs = openBugsList.filter((b) =>
    ["CRITICAL", "HIGHEST", "HIGH"].includes(b.priority)
  ).length;

  const bugPriorityChart = ["CRITICAL", "HIGHEST", "HIGH", "MEDIUM", "LOW"].map((p) => ({
    priority: p,
    count: openBugsList.filter((b) => b.priority === p).length,
  }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label="Testing Queue" value={qaTestingQueue.length} meta="Ready for verification" icon={FlaskConical} href="/tasks?status=TESTING" />
        <MetricTile label="Open Bugs" value={openBugsList.length} meta="Unresolved defects" icon={Bug} href="/tasks?issueType=BUG" valueTone={openBugsList.length > 0 ? "text-amber-500" : "text-emerald-500"} />
        <MetricTile label="High / Critical Bugs" value={highBugs} meta="Release blockers" icon={AlertOctagon} valueTone={highBugs > 0 ? "text-rose-500" : "text-emerald-500"} />
        <MetricTile label="Failed Pipelines" value={failedPipelines.length} meta="CI build failures" icon={AlertTriangle} href="/gitlab" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ChartCard
          title="Open Bugs by Priority"
          subtitle="Active defect severity breakdown"
          className="lg:col-span-6"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bugPriorityChart}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="priority" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="count" name="Open Bugs" fill="#52525b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Merge Request CI Status"
          subtitle="Build & pipeline health across MRs"
          className="lg:col-span-6"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.charts.mrActivityChart}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="status" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="count" name="Count" fill="#71717a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-sm font-semibold">QA Verification Queue</h3>
          <Link href="/tasks" className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            All Issues →
          </Link>
        </div>
        {qaTestingQueue.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)]">No tasks awaiting QA verification.</div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-5 py-2.5">Issue</th>
                <th className="px-5 py-2.5">Type</th>
                <th className="px-5 py-2.5">Priority</th>
                <th className="px-5 py-2.5 text-right">QA Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {qaTestingQueue.map((item) => (
                <tr key={item.id} className="hover:bg-[var(--bg-hover)]">
                  <td className="px-5 py-3 font-medium">
                    <span className="font-mono text-[var(--text-muted)] mr-2">{item.key}</span>
                    {item.title}
                  </td>
                  <td className="px-5 py-3 text-[var(--text-secondary)]">{item.issueType}</td>
                  <td className="px-5 py-3"><PriorityBadge priority={item.priority} /></td>
                  <td className="px-5 py-3 text-right space-x-2">
                    <button
                      onClick={() => actions.onUpdateTaskStatus(item.id, "DONE")}
                      className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                    >
                      Pass
                    </button>
                    <button
                      onClick={() => actions.onUpdateTaskStatus(item.id, "IN_PROGRESS")}
                      className="px-2.5 py-1 rounded-md border border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] font-medium"
                    >
                      Reopen
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   8. VIEWER — Minimalist Read-Only Stakeholder BI Report
   ========================================================= */
function ViewerDashboard({ data }: { data: DashboardPayload }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label="Active Projects" value={data.kpis.activeProjects} meta="Permitted portfolio" icon={FolderKanban} href="/projects" />
        <MetricTile label="Health Score" value={`${data.kpis.projectHealthScore}/100`} meta="Portfolio average" icon={Shield} valueTone={data.kpis.projectHealthScore >= 80 ? "text-emerald-500" : "text-amber-500"} />
        <MetricTile label="Tasks Completed" value={data.kpis.tasksCompleted} meta="Delivered scope" icon={CheckCircle2} valueTone="text-emerald-500" />
        <MetricTile label="Sprint Completion" value={`${data.kpis.sprintCompletionPct}%`} meta={`${data.kpis.activeSprints} active sprints`} icon={Kanban} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ChartCard
          title="Project Delivery & Health"
          subtitle="Read-only portfolio overview"
          className="lg:col-span-6"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.charts.projectDeliveryChart}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="key" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="deliveryPct" name="Completion %" fill="#71717a" radius={[4, 4, 0, 0]} />
              <Bar dataKey="healthScore" name="Health" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Delivery Trend"
          subtitle="Tasks completed over time"
          className="lg:col-span-6"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.charts.taskCompletionTrend}>
              <CartesianGrid vertical={false} stroke="rgba(113,113,122,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#71717a" }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Area type="monotone" dataKey="remaining" name="Active" stroke="#71717a" fill="#71717a" fillOpacity={0.14} />
              <Area type="monotone" dataKey="completed" name="Done" stroke="#10b981" fill="#10b981" fillOpacity={0.22} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-sm font-semibold">Project Status Summary</h3>
          <Link href="/reports" className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            View Reports →
          </Link>
        </div>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              <th className="px-5 py-2.5">Project</th>
              <th className="px-5 py-2.5">Owner</th>
              <th className="px-5 py-2.5">Health</th>
              <th className="px-5 py-2.5">Target Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {data.projects.map((p) => (
              <tr key={p.id} className="hover:bg-[var(--bg-hover)]">
                <td className="px-5 py-3 font-medium">
                  <span className="font-mono text-[var(--text-muted)] mr-2">{p.key}</span>
                  {p.name}
                </td>
                <td className="px-5 py-3 text-[var(--text-secondary)]">{p.owner?.fullName ?? "—"}</td>
                <td className="px-5 py-3"><HealthBadge status={p.healthStatus} score={p.healthScore} /></td>
                <td className="px-5 py-3 tabular-nums text-[var(--text-secondary)]">{p.targetDate ? p.targetDate.slice(0, 10) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RoleSpecificDashboard({
  data,
  actions,
}: {
  data: DashboardPayload;
  actions: RoleActions;
}) {
  switch (data.roleKey) {
    case "SUPER_ADMIN":
      return <SuperAdminDashboard data={data} />;
    case "PROJECT_OWNER":
      return <ProjectOwnerDashboard data={data} />;
    case "PROJECT_MANAGER":
      return <ProjectManagerDashboard data={data} />;
    case "SCRUM_MASTER":
      return <ScrumMasterDashboard data={data} actions={actions} />;
    case "TEAM_LEAD":
      return <TeamLeadDashboard data={data} />;
    case "DEVELOPER":
      return <DeveloperDashboard data={data} actions={actions} />;
    case "QA_ENGINEER":
      return <QaEngineerDashboard data={data} actions={actions} />;
    case "VIEWER":
    default:
      return <ViewerDashboard data={data} />;
  }
}

export const ROLE_GREETING: Record<
  string,
  { title: string; subtitle: string }
> = {
  SUPER_ADMIN: {
    title: "Organization Overview",
    subtitle: "Super Admin · Governance, Users & Integrations",
  },
  PROJECT_OWNER: {
    title: "Portfolio Overview",
    subtitle: "Project Owner · Budgets, Delivery & Health",
  },
  PROJECT_MANAGER: {
    title: "Delivery Overview",
    subtitle: "Project Manager · Workload, Deadlines & Sprints",
  },
  SCRUM_MASTER: {
    title: "Scrum Overview",
    subtitle: "Scrum Master · Standups, Blockers & Velocity",
  },
  TEAM_LEAD: {
    title: "Engineering Overview",
    subtitle: "Team Lead · Merge Requests & CI Pipelines",
  },
  DEVELOPER: {
    title: "My Engineering Overview",
    subtitle: "Developer · Assigned Tasks, MRs & Standup",
  },
  QA_ENGINEER: {
    title: "Quality Overview",
    subtitle: "QA Engineer · Testing Queue & Defect Tracking",
  },
  VIEWER: {
    title: "Executive Summary",
    subtitle: "Viewer · Read-Only Project Health",
  },
};
