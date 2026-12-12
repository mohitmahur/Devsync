import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { recomputeProjectHealth } from "@/lib/health";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth("projects:read");
  if (errorResponse) return errorResponse;

  const projects = await prisma.project.findMany({
    where: { organizationId: user.organizationId },
    include: {
      owner: { select: { id: true, fullName: true } },
      manager: { select: { id: true, fullName: true } },
      scrumMaster: { select: { id: true, fullName: true } },
      team: {
        include: {
          members: {
            include: { user: { select: { id: true, fullName: true, avatarColor: true } } },
          },
        },
      },
      sprints: {
        where: { status: "ACTIVE" },
        take: 1,
      },
      _count: {
        select: {
          issues: true,
          blockers: { where: { status: { not: "RESOLVED" } } },
          mergeRequests: { where: { state: "OPENED" } },
        },
      },
      issues: {
        select: { status: true, issueType: true, dueDate: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const now = new Date();
  return NextResponse.json({
    projects: projects.map((p) => {
      const doneCount = p.issues.filter((i) => i.status === "DONE").length;
      const openBugs = p.issues.filter(
        (i) => i.issueType === "BUG" && i.status !== "DONE"
      ).length;
      const overdueCount = p.issues.filter(
        (i) => i.status !== "DONE" && i.dueDate && i.dueDate < now
      ).length;
      return {
        id: p.id,
        key: p.key,
        name: p.name,
        description: p.description,
        status: p.status,
        healthStatus: p.healthStatus,
        healthScore: p.healthScore,
        healthReasons: p.healthReasons,
        owner: p.owner,
        manager: p.manager,
        scrumMaster: p.scrumMaster,
        team: p.team
          ? {
              id: p.team.id,
              name: p.team.name,
              members: p.team.members.map((m) => m.user),
            }
          : null,
        activeSprint: p.sprints[0] ?? null,
        budgetCents: p.budgetCents,
        spentCents: p.spentCents,
        startDate: p.startDate,
        targetDate: p.targetDate,
        jiraProjectKey: p.jiraProjectKey,
        gitlabGroupPath: p.gitlabGroupPath,
        isDemo: p.isDemo,
        stats: {
          totalTasks: p._count.issues,
          doneTasks: doneCount,
          completionPct:
            p._count.issues > 0
              ? Math.round((doneCount / p._count.issues) * 100)
              : 0,
          openBlockers: p._count.blockers,
          openMrs: p._count.mergeRequests,
          openBugs,
          overdueTasks: overdueCount,
        },
      };
    }),
  });
}

const createProjectSchema = z.object({
  key: z.string().min(2).max(10).regex(/^[A-Z0-9]+$/),
  name: z.string().min(2).max(100),
  description: z.string().min(5).max(1000),
  ownerId: z.string().optional(),
  managerId: z.string().optional(),
  scrumMasterId: z.string().optional(),
  teamId: z.string().optional(),
  budgetCents: z.number().int().nonnegative().optional(),
  startDate: z.string().optional(),
  targetDate: z.string().optional(),
  jiraProjectKey: z.string().optional(),
  gitlabGroupPath: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("projects:write");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid project data" },
      { status: 400 }
    );
  }

  const existing = await prisma.project.findUnique({
    where: {
      organizationId_key: {
        organizationId: user.organizationId,
        key: parsed.data.key,
      },
    },
  });
  if (existing) {
    return NextResponse.json(
      { error: `Project key ${parsed.data.key} already exists.` },
      { status: 409 }
    );
  }

  const project = await prisma.project.create({
    data: {
      organizationId: user.organizationId,
      key: parsed.data.key,
      name: parsed.data.name,
      description: parsed.data.description,
      ownerId: parsed.data.ownerId ?? user.id,
      managerId: parsed.data.managerId ?? user.id,
      scrumMasterId: parsed.data.scrumMasterId ?? null,
      teamId: parsed.data.teamId ?? null,
      budgetCents: parsed.data.budgetCents ?? null,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : new Date(),
      targetDate: parsed.data.targetDate ? new Date(parsed.data.targetDate) : null,
      jiraProjectKey: parsed.data.jiraProjectKey ?? parsed.data.key,
      gitlabGroupPath: parsed.data.gitlabGroupPath ?? null,
      isDemo: false,
    },
  });

  await recomputeProjectHealth(project.id);

  await prisma.activity.create({
    data: {
      organizationId: user.organizationId,
      projectId: project.id,
      actorId: user.id,
      action: "PROJECT_CREATED",
      entityType: "Project",
      entityId: project.id,
      summary: `Created project ${project.key} — ${project.name}`,
    },
  });

  return NextResponse.json({ project }, { status: 201 });
}
