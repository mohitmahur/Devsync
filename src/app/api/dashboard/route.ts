import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("projects:read");
  if (errorResponse) return errorResponse;

  const { searchParams } = req.nextUrl;
  const projectId = searchParams.get("projectId") || undefined;
  const teamId = searchParams.get("teamId") || undefined;
  const sprintId = searchParams.get("sprintId") || undefined;
  const assigneeId = searchParams.get("userId") || undefined;
  const days = Math.min(90, Math.max(7, Number(searchParams.get("days")) || 14));

  const now = new Date();
  const sinceDate = new Date(now.getTime() - days * 86400000);
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);

  const [projects, teams, users, sprints, milestones, integrations] =
    await Promise.all([
      prisma.project.findMany({
        where: {
          organizationId: user.organizationId,
          ...(projectId ? { id: projectId } : {}),
          ...(teamId ? { teamId } : {}),
        },
        include: {
          owner: { select: { id: true, fullName: true } },
          manager: { select: { id: true, fullName: true } },
          scrumMaster: { select: { id: true, fullName: true } },
          team: { select: { id: true, name: true } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.team.findMany({
        where: { organizationId: user.organizationId },
        include: {
          members: {
            include: { user: { select: { id: true, fullName: true } } },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.user.findMany({
        where: { organizationId: user.organizationId, isActive: true },
        select: {
          id: true,
          fullName: true,
          username: true,
          avatarColor: true,
          role: { select: { key: true, name: true } },
        },
        orderBy: { fullName: "asc" },
      }),
      prisma.sprint.findMany({
        where: {
          organizationId: user.organizationId,
          ...(projectId ? { projectId } : {}),
        },
        include: { project: { select: { id: true, key: true, name: true } } },
        orderBy: { startDate: "desc" },
      }),
      prisma.milestone.findMany({
        where: {
          project: {
            organizationId: user.organizationId,
            ...(projectId ? { id: projectId } : {}),
          },
        },
        include: { project: { select: { id: true, key: true, name: true } } },
        orderBy: { dueDate: "asc" },
      }),
      prisma.integration.findMany({
        where: { organizationId: user.organizationId },
        select: {
          id: true,
          provider: true,
          name: true,
          status: true,
          lastSyncAt: true,
          lastSyncError: true,
          isDemo: true,
        },
      }),
    ]);

  const filteredProjectIds = projects.map((p) => p.id);

  const [
    issues,
    blockers,
    mergeRequests,
    reviews,
    commits,
    activities,
    notifications,
    todayStandups,
    retrospectives,
  ] = await Promise.all([
    prisma.jiraIssue.findMany({
      where: {
        organizationId: user.organizationId,
        ...(filteredProjectIds.length > 0 && (projectId || teamId)
          ? { projectId: { in: filteredProjectIds } }
          : {}),
        ...(sprintId ? { sprintId } : {}),
        ...(assigneeId ? { assigneeId } : {}),
      },
      include: {
        assignee: { select: { id: true, fullName: true, avatarColor: true } },
        project: { select: { id: true, key: true, name: true } },
        sprint: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.blocker.findMany({
      where: {
        organizationId: user.organizationId,
        ...(projectId ? { projectId } : {}),
        ...(sprintId ? { sprintId } : {}),
      },
      include: {
        project: { select: { id: true, key: true, name: true } },
        issue: { select: { key: true } },
        assignee: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.mergeRequest.findMany({
      where: {
        organizationId: user.organizationId,
        ...(projectId ? { projectId } : {}),
        ...(assigneeId ? { authorId: assigneeId } : {}),
      },
      include: {
        project: { select: { id: true, key: true } },
        author: { select: { id: true, fullName: true } },
        reviews: {
          include: { reviewer: { select: { id: true, fullName: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.review.findMany({
      where: {
        organizationId: user.organizationId,
        status: "PENDING",
        ...(assigneeId ? { reviewerId: assigneeId } : {}),
      },
    }),
    prisma.commit.findMany({
      where: {
        organizationId: user.organizationId,
        committedAt: { gte: sinceDate },
        ...(projectId ? { repository: { projectId } } : {}),
        ...(assigneeId ? { authorId: assigneeId } : {}),
      },
    }),
    prisma.activity.findMany({
      where: {
        organizationId: user.organizationId,
        ...(projectId ? { projectId } : {}),
      },
      include: {
        actor: { select: { id: true, fullName: true, avatarColor: true } },
        project: { select: { id: true, key: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    prisma.notification.findMany({
      where: {
        organizationId: user.organizationId,
        userId: user.id,
      },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.standup.findMany({
      where: {
        organizationId: user.organizationId,
        standupDate: { gte: todayStart },
      },
      include: {
        user: { select: { id: true, fullName: true } },
        team: { select: { id: true, name: true } },
      },
    }),
    prisma.retrospective.findMany({
      where: { organizationId: user.organizationId },
      include: { project: { select: { key: true } } },
      orderBy: { meetingDate: "desc" },
      take: 3,
    }),
  ]);

  const activeProjects = projects.filter((p) => p.status === "ACTIVE").length;
  const tasksCompleted = issues.filter((i) => i.status === "DONE").length;
  const tasksInProgress = issues.filter((i) =>
    ["IN_PROGRESS", "IN_REVIEW", "TESTING"].includes(i.status)
  ).length;
  const overdueTasks = issues.filter(
    (i) => i.status !== "DONE" && i.dueDate && i.dueDate < now
  ).length;
  const blockedTasks = issues.filter((i) => i.status === "BLOCKED").length;
  const openBugs = issues.filter(
    (i) => i.issueType === "BUG" && i.status !== "DONE"
  ).length;

  const activeSprintsList = sprints.filter((s) => s.status === "ACTIVE");
  const activeSprintIds = new Set(activeSprintsList.map((s) => s.id));
  const activeSprintIssues = issues.filter(
    (i) => i.sprintId && activeSprintIds.has(i.sprintId)
  );
  const totalSprintPts = activeSprintIssues.reduce(
    (s, i) => s + i.storyPoints,
    0
  );
  const doneSprintPts = activeSprintIssues
    .filter((i) => i.status === "DONE")
    .reduce((s, i) => s + i.storyPoints, 0);
  const sprintCompletionPct =
    totalSprintPts > 0 ? Math.round((doneSprintPts / totalSprintPts) * 100) : 0;

  const openMergeRequests = mergeRequests.filter(
    (m) => m.state === "OPENED"
  ).length;
  const pendingCodeReviews = reviews.length;

  const avgHealthScore =
    projects.length > 0
      ? Math.round(
          projects.reduce((s, p) => s + p.healthScore, 0) / projects.length
        )
      : 0;

  // Chart series
  const dayBuckets: string[] = [];
  for (let d = Math.min(days, 14) - 1; d >= 0; d--) {
    const dt = new Date(now.getTime() - d * 86400000);
    dayBuckets.push(dt.toISOString().slice(0, 10));
  }

  const taskCompletionTrend = dayBuckets.map((day) => {
    const completedOnDay = issues.filter(
      (i) =>
        i.status === "DONE" && i.lastActivityAt.toISOString().slice(0, 10) === day
    ).length;
    const activeByDay = issues.filter(
      (i) =>
        i.status !== "DONE" && i.createdAt.toISOString().slice(0, 10) <= day
    ).length;
    return {
      date: day.slice(5),
      completed: completedOnDay,
      remaining: activeByDay,
    };
  });

  const sprintProgressChart = sprints.slice(0, 6).map((s) => {
    const spIssues = issues.filter((i) => i.sprintId === s.id);
    const total = spIssues.reduce((sum, i) => sum + i.storyPoints, 0);
    const done = spIssues
      .filter((i) => i.status === "DONE")
      .reduce((sum, i) => sum + i.storyPoints, 0);
    return {
      name: s.name,
      completed: s.status === "COMPLETED" && total === 0 ? s.velocityPoints : done,
      remaining: Math.max(0, total - done),
      velocity: s.velocityPoints,
    };
  });

  const teamWorkloadChart = users
    .map((u) => {
      const assigned = issues.filter(
        (i) => i.assigneeId === u.id && i.status !== "DONE"
      );
      const completed = issues.filter(
        (i) => i.assigneeId === u.id && i.status === "DONE"
      );
      return {
        name: u.fullName.split(" ")[0],
        activePoints: assigned.reduce((s, i) => s + i.storyPoints, 0),
        completedPoints: completed.reduce((s, i) => s + i.storyPoints, 0),
        activeTasks: assigned.length,
      };
    })
    .filter((u) => u.activeTasks > 0 || u.completedPoints > 0);

  const developmentActivityChart = dayBuckets.map((day) => ({
    date: day.slice(5),
    commits: commits.filter(
      (c) => c.committedAt.toISOString().slice(0, 10) === day
    ).length,
    mrsOpened: mergeRequests.filter(
      (m) => m.createdAt.toISOString().slice(0, 10) === day
    ).length,
    mrsMerged: mergeRequests.filter(
      (m) => m.mergedAt && m.mergedAt.toISOString().slice(0, 10) === day
    ).length,
  }));

  const mrActivityChart = [
    {
      status: "Opened",
      count: mergeRequests.filter((m) => m.state === "OPENED").length,
    },
    {
      status: "Merged",
      count: mergeRequests.filter((m) => m.state === "MERGED").length,
    },
    {
      status: "Closed",
      count: mergeRequests.filter((m) => m.state === "CLOSED").length,
    },
    {
      status: "Failed CI",
      count: mergeRequests.filter(
        (m) => m.state === "OPENED" && m.pipelineStatus === "FAILED"
      ).length,
    },
  ];

  const projectDeliveryChart = projects.map((p) => {
    const pIssues = issues.filter((i) => i.projectId === p.id);
    const done = pIssues.filter((i) => i.status === "DONE").length;
    const total = pIssues.length;
    return {
      key: p.key,
      name: p.name,
      deliveryPct: total > 0 ? Math.round((done / total) * 100) : 0,
      healthScore: p.healthScore,
      healthStatus: p.healthStatus,
      openBlockers: blockers.filter(
        (b) => b.projectId === p.id && b.status !== "RESOLVED"
      ).length,
    };
  });

  // Role-specific insights
  const canViewBudget = hasPermission(user.roleKey, "projects:budget");
  const submittedUserIds = new Set(todayStandups.map((s) => s.userId));
  const missingStandupMap = new Map<
    string,
    { id: string; fullName: string; teamName: string }
  >();
  const allSquadMemberIds = new Set<string>();
  for (const t of teams) {
    for (const m of t.members) {
      allSquadMemberIds.add(m.user.id);
      if (!submittedUserIds.has(m.user.id)) {
        missingStandupMap.set(m.user.id, {
          id: m.user.id,
          fullName: m.user.fullName,
          teamName: t.name,
        });
      }
    }
  }

  const roleCountsMap = new Map<string, number>();
  for (const u of users) {
    roleCountsMap.set(u.role.name, (roleCountsMap.get(u.role.name) ?? 0) + 1);
  }

  const openBlockersList = blockers.filter((b) => b.status !== "RESOLVED");
  const overdueIssuesList = issues.filter(
    (i) => i.status !== "DONE" && i.dueDate && i.dueDate < now
  );
  const myTasks = issues.filter((i) => i.assigneeId === user.id);
  const myMrs = mergeRequests.filter(
    (m) =>
      m.authorId === user.id ||
      (m.state === "OPENED" &&
        m.reviews.some((r) => r.reviewerId === user.id && r.status === "PENDING"))
  );
  const qaTestingQueue = issues.filter((i) => i.status === "TESTING");
  const openBugsList = issues.filter(
    (i) => i.issueType === "BUG" && i.status !== "DONE"
  );

  return NextResponse.json({
    demoMode: user.demoMode,
    roleKey: user.roleKey,
    kpis: {
      activeProjects,
      totalTeamMembers: users.length,
      tasksCompleted,
      tasksInProgress,
      overdueTasks,
      activeSprints: activeSprintsList.length,
      sprintCompletionPct,
      openMergeRequests,
      pendingCodeReviews,
      openBugs,
      blockedTasks,
      projectHealthScore: avgHealthScore,
    },
    charts: {
      taskCompletionTrend,
      sprintProgressChart,
      teamWorkloadChart,
      developmentActivityChart,
      mrActivityChart,
      projectDeliveryChart,
    },
    projects: projects.map((p) => ({
      ...p,
      budgetCents: canViewBudget ? p.budgetCents : null,
      spentCents: canViewBudget ? p.spentCents : null,
    })),
    activities,
    notifications,
    roleInsights: {
      usersByRole: Array.from(roleCountsMap.entries()).map(([role, count]) => ({
        role,
        count,
      })),
      integrations: hasPermission(user.roleKey, "integrations:manage")
        ? integrations
        : [],
      budgets: canViewBudget
        ? projects.map((p) => ({
            id: p.id,
            key: p.key,
            name: p.name,
            budgetCents: p.budgetCents ?? 0,
            spentCents: p.spentCents ?? 0,
            utilizationPct: p.budgetCents
              ? Math.round(((p.spentCents ?? 0) / p.budgetCents) * 100)
              : 0,
            targetDate: p.targetDate,
            healthStatus: p.healthStatus,
            healthScore: p.healthScore,
          }))
        : [],
      milestones,
      standupSummary: {
        submittedToday: todayStandups.length,
        totalSquadMembers: allSquadMemberIds.size,
        mySubmittedToday: submittedUserIds.has(user.id),
        missingMembers: Array.from(missingStandupMap.values()),
        recentUpdates: todayStandups.slice(0, 6),
      },
      openBlockers: openBlockersList,
      overdueIssues: overdueIssuesList.slice(0, 10),
      pendingReviewsQueue: mergeRequests.filter((m) => m.state === "OPENED"),
      failedPipelines: mergeRequests.filter(
        (m) => m.state === "OPENED" && m.pipelineStatus === "FAILED"
      ),
      myTasks,
      myMrs,
      qaTestingQueue,
      openBugsList,
      retrospectives,
    },
    filters: {
      projects: projects.map((p) => ({ id: p.id, key: p.key, name: p.name })),
      teams: teams.map((t) => ({ id: t.id, name: t.name })),
      sprints: sprints.map((s) => ({
        id: s.id,
        name: s.name,
        projectKey: s.project.key,
        status: s.status,
      })),
      users: users.map((u) => ({ id: u.id, fullName: u.fullName })),
    },
  });
}
