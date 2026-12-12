import { NotificationSeverity } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

interface CreateNotificationInput {
  organizationId: string;
  userId: string;
  type: string;
  severity?: NotificationSeverity;
  title: string;
  message: string;
  linkUrl?: string;
  dedupeKey?: string;
}

export async function createNotification(input: CreateNotificationInput) {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { notificationPrefs: true, isActive: true },
  });
  if (!user || !user.isActive) return null;

  const prefs = (user.notificationPrefs as Record<string, unknown>) ?? {};
  const mutedTypes = Array.isArray(prefs.mutedTypes)
    ? (prefs.mutedTypes as string[])
    : [];
  if (mutedTypes.includes(input.type)) return null;

  const channelsSent: string[] = [];
  if (prefs.inApp !== false) channelsSent.push("in_app");
  if (prefs.emailReady === true) channelsSent.push("email_ready");
  if (prefs.slackReady === true) channelsSent.push("slack_ready");

  if (input.dedupeKey) {
    return prisma.notification.upsert({
      where: {
        userId_dedupeKey: {
          userId: input.userId,
          dedupeKey: input.dedupeKey,
        },
      },
      update: {},
      create: {
        organizationId: input.organizationId,
        userId: input.userId,
        type: input.type,
        severity: input.severity ?? "INFO",
        title: input.title,
        message: input.message,
        linkUrl: input.linkUrl,
        dedupeKey: input.dedupeKey,
        channelsSent,
      },
    });
  }

  return prisma.notification.create({
    data: {
      organizationId: input.organizationId,
      userId: input.userId,
      type: input.type,
      severity: input.severity ?? "INFO",
      title: input.title,
      message: input.message,
      linkUrl: input.linkUrl,
      channelsSent,
    },
  });
}

export async function evaluateOrganizationAlerts(organizationId: string) {
  const now = new Date();
  const dateBucket = now.toISOString().slice(0, 10);
  let createdCount = 0;

  const jiraIntegration = await prisma.integration.findUnique({
    where: {
      organizationId_provider: { organizationId, provider: "JIRA" },
    },
    select: { staleTaskHours: true },
  });
  const staleHours = jiraIntegration?.staleTaskHours ?? 48;
  const staleCutoff = new Date(now.getTime() - staleHours * 3600 * 1000);
  const soonCutoff = new Date(now.getTime() + 48 * 3600 * 1000);

  // 1. Overdue and approaching deadline tasks
  const activeIssues = await prisma.jiraIssue.findMany({
    where: { organizationId, status: { not: "DONE" } },
    include: {
      project: { select: { id: true, key: true, managerId: true, ownerId: true } },
    },
  });

  for (const issue of activeIssues) {
    if (issue.dueDate && issue.dueDate.getTime() < now.getTime()) {
      const recipients = new Set<string>();
      if (issue.assigneeId) recipients.add(issue.assigneeId);
      if (issue.project.managerId) recipients.add(issue.project.managerId);
      for (const uid of recipients) {
        const res = await createNotification({
          organizationId,
          userId: uid,
          type: "OVERDUE_TASK",
          severity: "CRITICAL",
          title: `Overdue Task: ${issue.key}`,
          message: `"${issue.title}" in ${issue.project.key} is past its due date.`,
          linkUrl: `/tasks?key=${issue.key}`,
          dedupeKey: `overdue:${issue.id}:${dateBucket}`,
        });
        if (res) createdCount++;
      }
    } else if (
      issue.dueDate &&
      issue.dueDate.getTime() <= soonCutoff.getTime() &&
      issue.assigneeId
    ) {
      const res = await createNotification({
        organizationId,
        userId: issue.assigneeId,
        type: "TASK_DEADLINE_APPROACHING",
        severity: "WARNING",
        title: `Deadline Approaching: ${issue.key}`,
        message: `"${issue.title}" is due within 48 hours.`,
        linkUrl: `/tasks?key=${issue.key}`,
        dedupeKey: `due-soon:${issue.id}:${dateBucket}`,
      });
      if (res) createdCount++;
    }

    if (
      issue.status !== "BACKLOG" &&
      issue.lastActivityAt.getTime() < staleCutoff.getTime() &&
      issue.assigneeId
    ) {
      const res = await createNotification({
        organizationId,
        userId: issue.assigneeId,
        type: "STALE_JIRA_TASK",
        severity: "WARNING",
        title: `Task Needs Update: ${issue.key}`,
        message: `"${issue.title}" has had no activity for over ${staleHours} hours.`,
        linkUrl: `/tasks?key=${issue.key}`,
        dedupeKey: `stale:${issue.id}:${dateBucket}`,
      });
      if (res) createdCount++;
    }
  }

  // 2. Active sprints ending within 48 hours
  const activeSprints = await prisma.sprint.findMany({
    where: {
      organizationId,
      status: "ACTIVE",
      endDate: { lte: soonCutoff, gte: now },
    },
    include: {
      project: { select: { id: true, key: true, scrumMasterId: true, managerId: true } },
    },
  });

  for (const sprint of activeSprints) {
    const recipients = [sprint.project.scrumMasterId, sprint.project.managerId].filter(
      (x): x is string => Boolean(x)
    );
    for (const uid of recipients) {
      const res = await createNotification({
        organizationId,
        userId: uid,
        type: "SPRINT_DEADLINE_APPROACHING",
        severity: "WARNING",
        title: `Sprint Ending Soon: ${sprint.name}`,
        message: `${sprint.project.key} sprint "${sprint.name}" ends within 48 hours.`,
        linkUrl: `/sprints?sprintId=${sprint.id}`,
        dedupeKey: `sprint-ending:${sprint.id}:${dateBucket}`,
      });
      if (res) createdCount++;
    }
  }

  // 3. Pending Merge Requests & Failed Pipelines
  const openMrs = await prisma.mergeRequest.findMany({
    where: { organizationId, state: "OPENED" },
    include: {
      project: { select: { key: true } },
      reviews: { where: { status: "PENDING" } },
    },
  });

  const mrStaleCutoff = new Date(now.getTime() - 24 * 3600 * 1000);
  for (const mr of openMrs) {
    if (mr.pipelineStatus === "FAILED" && mr.authorId) {
      const res = await createNotification({
        organizationId,
        userId: mr.authorId,
        type: "FAILED_PIPELINE",
        severity: "CRITICAL",
        title: `Pipeline Failed on !${mr.externalIid}`,
        message: `CI pipeline failed for "${mr.title}" (${mr.project.key}).`,
        linkUrl: `/merge-requests`,
        dedupeKey: `pipeline-failed:${mr.id}:${dateBucket}`,
      });
      if (res) createdCount++;
    }

    if (mr.createdAt.getTime() < mrStaleCutoff.getTime()) {
      for (const rev of mr.reviews) {
        if (rev.reviewerId) {
          const res = await createNotification({
            organizationId,
            userId: rev.reviewerId,
            type: "PENDING_MR_REVIEW",
            severity: "WARNING",
            title: `Pending Code Review: !${mr.externalIid}`,
            message: `"${mr.title}" has been awaiting your review for >24h.`,
            linkUrl: `/merge-requests`,
            dedupeKey: `pending-review:${mr.id}:${rev.reviewerId}:${dateBucket}`,
          });
          if (res) createdCount++;
        }
      }
    }
  }

  // 4. Unresolved high/critical blockers
  const openBlockers = await prisma.blocker.findMany({
    where: {
      organizationId,
      status: { not: "RESOLVED" },
      severity: { in: ["HIGH", "CRITICAL"] },
    },
    include: { project: { select: { key: true, scrumMasterId: true } } },
  });

  for (const blocker of openBlockers) {
    const recipients = new Set<string>();
    if (blocker.assigneeId) recipients.add(blocker.assigneeId);
    if (blocker.project.scrumMasterId) recipients.add(blocker.project.scrumMasterId);
    for (const uid of recipients) {
      const res = await createNotification({
        organizationId,
        userId: uid,
        type: "UNRESOLVED_BLOCKER",
        severity: blocker.severity === "CRITICAL" ? "CRITICAL" : "WARNING",
        title: `Active Blocker (${blocker.severity}): ${blocker.title}`,
        message: `Unresolved blocker in ${blocker.project.key} requires attention.`,
        linkUrl: `/scrum`,
        dedupeKey: `blocker:${blocker.id}:${dateBucket}`,
      });
      if (res) createdCount++;
    }
  }

  return createdCount;
}
