import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("reports:view");
  if (errorResponse) return errorResponse;

  const sp = req.nextUrl.searchParams;
  const projectId = sp.get("projectId") || undefined;
  const startParam = sp.get("startDate");
  const endParam = sp.get("endDate");
  const startDate = startParam
    ? new Date(startParam)
    : new Date(Date.now() - 30 * 86400000);
  const endDate = endParam ? new Date(endParam + "T23:59:59Z") : new Date();

  const [projects, sprints, issues, blockers, mergeRequests, commits, users, reviews] =
    await Promise.all([
      prisma.project.findMany({
        where: {
          organizationId: user.organizationId,
          ...(projectId ? { id: projectId } : {}),
        },
        include: {
          owner: { select: { fullName: true } },
          manager: { select: { fullName: true } },
          milestones: true,
        },
      }),
      prisma.sprint.findMany({
        where: {
          organizationId: user.organizationId,
          ...(projectId ? { projectId } : {}),
        },
        include: {
          project: { select: { key: true, name: true } },
          issues: { select: { status: true, storyPoints: true } },
        },
        orderBy: { startDate: "desc" },
      }),
      prisma.jiraIssue.findMany({
        where: {
          organizationId: user.organizationId,
          ...(projectId ? { projectId } : {}),
          updatedAt: { gte: startDate, lte: endDate },
        },
        include: {
          project: { select: { key: true } },
          assignee: { select: { fullName: true } },
        },
      }),
      prisma.blocker.findMany({
        where: {
          organizationId: user.organizationId,
          ...(projectId ? { projectId } : {}),
        },
        include: {
          project: { select: { key: true } },
          assignee: { select: { fullName: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.mergeRequest.findMany({
        where: {
          organizationId: user.organizationId,
          ...(projectId ? { projectId } : {}),
        },
        include: {
          project: { select: { key: true } },
          author: { select: { fullName: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.commit.findMany({
        where: {
          organizationId: user.organizationId,
          committedAt: { gte: startDate, lte: endDate },
          ...(projectId ? { repository: { projectId } } : {}),
        },
      }),
      prisma.user.findMany({
        where: { organizationId: user.organizationId, isActive: true },
        include: { role: { select: { key: true, name: true } } },
      }),
      prisma.review.findMany({
        where: { organizationId: user.organizationId },
      }),
    ]);

  const now = new Date();
  const canExecutive = hasPermission(user.roleKey, "reports:executive");

  const projectProgress = projects.map((p) => {
    const pIssues = issues.filter((i) => i.projectId === p.id);
    const done = pIssues.filter((i) => i.status === "DONE").length;
    return {
      key: p.key,
      name: p.name,
      owner: p.owner?.fullName ?? "—",
      manager: p.manager?.fullName ?? "—",
      healthStatus: p.healthStatus,
      healthScore: p.healthScore,
      totalTasks: pIssues.length,
      completedTasks: done,
      completionPct:
        pIssues.length > 0 ? Math.round((done / pIssues.length) * 100) : 0,
      targetDate: p.targetDate ? p.targetDate.toISOString().slice(0, 10) : "—",
      budgetUtilizationPct:
        canExecutive && p.budgetCents
          ? Math.round(((p.spentCents ?? 0) / p.budgetCents) * 100)
          : null,
    };
  });

  const sprintPerformance = sprints.map((s) => {
    const totalPts = s.issues.reduce((sum, i) => sum + i.storyPoints, 0);
    const donePts = s.issues
      .filter((i) => i.status === "DONE")
      .reduce((sum, i) => sum + i.storyPoints, 0);
    return {
      projectKey: s.project.key,
      name: s.name,
      status: s.status,
      startDate: s.startDate.toISOString().slice(0, 10),
      endDate: s.endDate.toISOString().slice(0, 10),
      committedPoints: totalPts || s.velocityPoints,
      completedPoints:
        s.status === "COMPLETED" && totalPts === 0 ? s.velocityPoints : donePts,
      velocityPoints: s.velocityPoints,
    };
  });

  const teamWorkload = users.map((u) => {
    const assigned = issues.filter((i) => i.assigneeId === u.id);
    const active = assigned.filter((i) => i.status !== "DONE");
    return {
      name: u.fullName,
      role: u.role.name,
      activeTasks: active.length,
      completedTasks: assigned.length - active.length,
      activePoints: active.reduce((s, i) => s + i.storyPoints, 0),
      overdueTasks: active.filter((i) => i.dueDate && i.dueDate < now).length,
    };
  });

  const developerActivity = users
    .filter((u) =>
      ["DEVELOPER", "TEAM_LEAD", "QA_ENGINEER"].includes(u.role.key)
    )
    .map((u) => {
      const uCommits = commits.filter((c) => c.authorId === u.id).length;
      const uMrs = mergeRequests.filter((m) => m.authorId === u.id);
      const uReviews = reviews.filter(
        (r) => r.reviewerId === u.id && r.status !== "PENDING"
      ).length;
      return {
        name: u.fullName,
        role: u.role.name,
        commits: uCommits,
        mrsRaised: uMrs.length,
        mrsMerged: uMrs.filter((m) => m.state === "MERGED").length,
        reviewsCompleted: uReviews,
        failedPipelines: uMrs.filter((m) => m.pipelineStatus === "FAILED")
          .length,
      };
    });

  const bugReport = issues
    .filter((i) => i.issueType === "BUG")
    .map((b) => ({
      key: b.key,
      projectKey: b.project.key,
      title: b.title,
      status: b.status,
      priority: b.priority,
      assignee: b.assignee?.fullName ?? "Unassigned",
      dueDate: b.dueDate ? b.dueDate.toISOString().slice(0, 10) : "—",
    }));

  const blockerReport = blockers.map((b) => ({
    projectKey: b.project.key,
    title: b.title,
    severity: b.severity,
    status: b.status,
    assignee: b.assignee?.fullName ?? "Unassigned",
    createdAt: b.createdAt.toISOString().slice(0, 10),
    resolvedAt: b.resolvedAt ? b.resolvedAt.toISOString().slice(0, 10) : "Open",
  }));

  const jiraTaskReport = issues.map((i) => ({
    key: i.key,
    projectKey: i.project.key,
    type: i.issueType,
    title: i.title,
    status: i.status,
    priority: i.priority,
    points: i.storyPoints,
    assignee: i.assignee?.fullName ?? "Unassigned",
    dueDate: i.dueDate ? i.dueDate.toISOString().slice(0, 10) : "—",
  }));

  const mrReport = mergeRequests.map((m) => ({
    iid: `!${m.externalIid}`,
    projectKey: m.project.key,
    title: m.title,
    state: m.state,
    pipeline: m.pipelineStatus,
    author: m.author?.fullName ?? "Unknown",
    jiraKey: m.jiraIssueKey ?? "—",
    approvals: `${m.approvalsCount}/${m.approvalsRequired}`,
    createdAt: m.createdAt.toISOString().slice(0, 10),
  }));

  const projectDelivery = projects.map((p) => {
    const totalMilestones = p.milestones.length;
    const completedMilestones = p.milestones.filter(
      (m) => m.status === "COMPLETED"
    ).length;
    return {
      key: p.key,
      name: p.name,
      status: p.status,
      healthStatus: p.healthStatus,
      healthScore: p.healthScore,
      milestonesCompleted: `${completedMilestones}/${totalMilestones}`,
      targetDate: p.targetDate ? p.targetDate.toISOString().slice(0, 10) : "—",
    };
  });

  return NextResponse.json({
    canExport: hasPermission(user.roleKey, "reports:export"),
    canExecutive,
    reports: {
      projectProgress,
      sprintPerformance,
      teamWorkload,
      developerActivity,
      jiraTaskReport,
      mrReport,
      bugReport,
      blockerReport,
      projectDelivery,
    },
  });
}
