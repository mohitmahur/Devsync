import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { BlockerSeverity } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { createNotification } from "@/lib/notifications";
import { recomputeProjectHealth } from "@/lib/health";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth("projects:read");
  if (errorResponse) return errorResponse;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [teams, standups, blockers, retrospectives, projects] = await Promise.all([
    prisma.team.findMany({
      where: { organizationId: user.organizationId },
      include: {
        scrumMaster: { select: { id: true, fullName: true } },
        lead: { select: { id: true, fullName: true } },
        members: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                username: true,
                title: true,
                avatarColor: true,
              },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.standup.findMany({
      where: { organizationId: user.organizationId },
      include: {
        user: { select: { id: true, fullName: true, avatarColor: true, title: true } },
        team: { select: { id: true, name: true } },
        project: { select: { id: true, key: true, name: true } },
      },
      orderBy: { submittedAt: "desc" },
      take: 40,
    }),
    prisma.blocker.findMany({
      where: { organizationId: user.organizationId },
      include: {
        project: { select: { id: true, key: true, name: true } },
        issue: { select: { id: true, key: true, title: true } },
        reporter: { select: { id: true, fullName: true } },
        assignee: { select: { id: true, fullName: true, avatarColor: true } },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
    prisma.retrospective.findMany({
      where: { organizationId: user.organizationId },
      include: {
        project: { select: { id: true, key: true, name: true } },
        sprint: { select: { id: true, name: true } },
        facilitator: { select: { id: true, fullName: true } },
      },
      orderBy: { meetingDate: "desc" },
    }),
    prisma.project.findMany({
      where: { organizationId: user.organizationId },
      select: { id: true, key: true, name: true },
    }),
  ]);

  const todaySubmittedIds = new Set(
    standups
      .filter((s) => s.standupDate.getTime() >= todayStart.getTime())
      .map((s) => s.userId)
  );

  const missingMembersMap = new Map<
    string,
    { id: string; fullName: string; teamName: string }
  >();
  for (const team of teams) {
    for (const m of team.members) {
      if (!todaySubmittedIds.has(m.user.id)) {
        missingMembersMap.set(m.user.id, {
          id: m.user.id,
          fullName: m.user.fullName,
          teamName: team.name,
        });
      }
    }
  }

  return NextResponse.json({
    teams,
    standups,
    missingStandupMembers: Array.from(missingMembersMap.values()),
    blockers,
    retrospectives,
    projects,
  });
}

const standupSchema = z.object({
  action: z.literal("submit_standup"),
  teamId: z.string().min(1),
  projectId: z.string().nullable().optional(),
  yesterday: z.string().min(2).max(1000),
  today: z.string().min(2).max(1000),
  blockersText: z.string().max(1000).optional(),
});

const blockerSchema = z.object({
  action: z.literal("create_blocker"),
  projectId: z.string().min(1),
  issueId: z.string().nullable().optional(),
  title: z.string().min(3).max(150),
  description: z.string().min(3).max(1500),
  severity: z.nativeEnum(BlockerSeverity).default("HIGH"),
  assigneeId: z.string().nullable().optional(),
});

const retroSchema = z.object({
  action: z.literal("create_retro"),
  projectId: z.string().min(1),
  title: z.string().min(3).max(150),
  wentWell: z.array(z.string()).default([]),
  toImprove: z.array(z.string()).default([]),
  actionItems: z
    .array(z.object({ owner: z.string(), task: z.string() }))
    .default([]),
});

const remindSchema = z.object({
  action: z.literal("remind_missing"),
  userIds: z.array(z.string()).min(1),
});

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth();
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const action = body?.action;

  if (action === "submit_standup") {
    if (!hasPermission(user.roleKey, "standups:submit")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const parsed = standupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid standup entry" }, { status: 400 });
    }
    const standupDate = new Date();
    standupDate.setHours(0, 0, 0, 0);
    const hasBlocker = Boolean(parsed.data.blockersText?.trim());

    const standup = await prisma.standup.upsert({
      where: {
        teamId_userId_standupDate: {
          teamId: parsed.data.teamId,
          userId: user.id,
          standupDate,
        },
      },
      update: {
        yesterday: parsed.data.yesterday.trim(),
        today: parsed.data.today.trim(),
        blockersText: parsed.data.blockersText?.trim() || null,
        hasBlocker,
        projectId: parsed.data.projectId || null,
        submittedAt: new Date(),
      },
      create: {
        organizationId: user.organizationId,
        teamId: parsed.data.teamId,
        projectId: parsed.data.projectId || null,
        userId: user.id,
        standupDate,
        yesterday: parsed.data.yesterday.trim(),
        today: parsed.data.today.trim(),
        blockersText: parsed.data.blockersText?.trim() || null,
        hasBlocker,
        isDemo: false,
      },
    });

    await prisma.activity.create({
      data: {
        organizationId: user.organizationId,
        projectId: parsed.data.projectId || null,
        actorId: user.id,
        action: "STANDUP_SUBMITTED",
        entityType: "Standup",
        entityId: standup.id,
        summary: `${user.fullName} submitted daily standup${
          hasBlocker ? " (with blocker)" : ""
        }`,
      },
    });

    return NextResponse.json({ standup }, { status: 201 });
  }

  if (action === "create_blocker") {
    if (!hasPermission(user.roleKey, "blockers:create")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const parsed = blockerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid blocker payload" }, { status: 400 });
    }
    const project = await prisma.project.findFirst({
      where: { id: parsed.data.projectId, organizationId: user.organizationId },
    });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const blocker = await prisma.blocker.create({
      data: {
        organizationId: user.organizationId,
        projectId: project.id,
        issueId: parsed.data.issueId || null,
        title: parsed.data.title.trim(),
        description: parsed.data.description.trim(),
        severity: parsed.data.severity,
        status: "OPEN",
        reporterId: user.id,
        assigneeId: parsed.data.assigneeId || project.scrumMasterId || null,
        isDemo: false,
      },
    });

    if (blocker.assigneeId) {
      await createNotification({
        organizationId: user.organizationId,
        userId: blocker.assigneeId,
        type: "NEW_BLOCKER",
        severity: blocker.severity === "CRITICAL" ? "CRITICAL" : "WARNING",
        title: `New Blocker Assigned: ${blocker.title}`,
        message: `${user.fullName} flagged a ${blocker.severity} blocker on ${project.key}.`,
        linkUrl: "/scrum",
      });
    }

    await recomputeProjectHealth(project.id);
    await prisma.activity.create({
      data: {
        organizationId: user.organizationId,
        projectId: project.id,
        actorId: user.id,
        action: "BLOCKER_CREATED",
        entityType: "Blocker",
        entityId: blocker.id,
        summary: `Logged ${blocker.severity} blocker: ${blocker.title}`,
      },
    });

    return NextResponse.json({ blocker }, { status: 201 });
  }

  if (action === "create_retro") {
    if (!hasPermission(user.roleKey, "scrum:manage")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const parsed = retroSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid retrospective payload" }, { status: 400 });
    }
    const retro = await prisma.retrospective.create({
      data: {
        organizationId: user.organizationId,
        projectId: parsed.data.projectId,
        facilitatorId: user.id,
        title: parsed.data.title.trim(),
        wentWell: parsed.data.wentWell,
        toImprove: parsed.data.toImprove,
        actionItems: parsed.data.actionItems,
        isDemo: false,
      },
    });
    return NextResponse.json({ retrospective: retro }, { status: 201 });
  }

  if (action === "remind_missing") {
    if (!hasPermission(user.roleKey, "scrum:manage")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const parsed = remindSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid userIds" }, { status: 400 });
    }
    const todayBucket = new Date().toISOString().slice(0, 10);
    let sent = 0;
    for (const uid of parsed.data.userIds) {
      const n = await createNotification({
        organizationId: user.organizationId,
        userId: uid,
        type: "MISSING_STANDUP",
        severity: "WARNING",
        title: "Daily Standup Reminder",
        message: `${user.fullName} requested your daily standup update in DevSync.`,
        linkUrl: "/scrum",
        dedupeKey: `manual-standup:${uid}:${todayBucket}`,
      });
      if (n) sent++;
    }
    return NextResponse.json({ sent });
  }

  return NextResponse.json({ error: "Unsupported scrum action" }, { status: 400 });
}
