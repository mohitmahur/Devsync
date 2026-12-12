import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth("projects:read");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const project = await prisma.project.findFirst({
    where: { id, organizationId: user.organizationId },
    include: {
      owner: { select: { id: true, fullName: true, email: true, title: true } },
      manager: { select: { id: true, fullName: true, email: true, title: true } },
      scrumMaster: { select: { id: true, fullName: true, email: true, title: true } },
      team: {
        include: {
          members: {
            include: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  username: true,
                  title: true,
                  avatarColor: true,
                  role: { select: { name: true, key: true } },
                },
              },
            },
          },
        },
      },
      milestones: { orderBy: { dueDate: "asc" } },
      sprints: { orderBy: { startDate: "desc" } },
      issues: {
        include: {
          assignee: { select: { id: true, fullName: true, avatarColor: true } },
        },
        orderBy: { updatedAt: "desc" },
      },
      blockers: {
        include: {
          assignee: { select: { id: true, fullName: true } },
          reporter: { select: { id: true, fullName: true } },
          issue: { select: { id: true, key: true, title: true } },
        },
        orderBy: { createdAt: "desc" },
      },
      repositories: {
        include: {
          commits: {
            orderBy: { committedAt: "desc" },
            take: 10,
            include: {
              author: { select: { id: true, fullName: true } },
            },
          },
        },
      },
      mergeRequests: {
        include: {
          author: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: "desc" },
      },
      activities: {
        include: {
          actor: { select: { id: true, fullName: true, avatarColor: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      },
      comments: {
        where: { parentId: null },
        include: {
          author: { select: { id: true, fullName: true, username: true, avatarColor: true } },
          replies: {
            include: {
              author: { select: { id: true, fullName: true, username: true, avatarColor: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const now = new Date();
  const canViewBudget = hasPermission(user.roleKey, "projects:budget");
  const activeSprint =
    project.sprints.find((s) => s.status === "ACTIVE") ?? null;

  const doneIssues = project.issues.filter((i) => i.status === "DONE").length;
  const openBugs = project.issues.filter(
    (i) => i.issueType === "BUG" && i.status !== "DONE"
  );
  const overdueIssues = project.issues.filter(
    (i) => i.status !== "DONE" && i.dueDate && i.dueDate < now
  );
  const upcomingDeadlines = [
    ...project.milestones
      .filter((m) => m.status !== "COMPLETED")
      .map((m) => ({
        type: "Milestone",
        title: m.title,
        dueDate: m.dueDate,
        status: m.status,
      })),
    ...project.issues
      .filter(
        (i) =>
          i.status !== "DONE" &&
          i.dueDate &&
          i.dueDate >= now &&
          i.dueDate <= new Date(now.getTime() + 7 * 86400000)
      )
      .map((i) => ({
        type: i.key,
        title: i.title,
        dueDate: i.dueDate!,
        status: i.status,
      })),
  ].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());

  const recentCommits = project.repositories.flatMap((r) => r.commits);

  return NextResponse.json({
    project: {
      ...project,
      budgetCents: canViewBudget ? project.budgetCents : null,
      spentCents: canViewBudget ? project.spentCents : null,
      activeSprint,
      metrics: {
        totalIssues: project.issues.length,
        doneIssues,
        completionPct:
          project.issues.length > 0
            ? Math.round((doneIssues / project.issues.length) * 100)
            : 0,
        openBugsCount: openBugs.length,
        overdueCount: overdueIssues.length,
        openMrsCount: project.mergeRequests.filter((m) => m.state === "OPENED")
          .length,
        mergedMrsCount: project.mergeRequests.filter((m) => m.state === "MERGED")
          .length,
        failedPipelinesCount: project.mergeRequests.filter(
          (m) => m.state === "OPENED" && m.pipelineStatus === "FAILED"
        ).length,
        commitsCount: recentCommits.length,
      },
      upcomingDeadlines,
      recentCommits,
    },
  });
}

const milestoneSchema = z.object({
  title: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  dueDate: z.string(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth("milestones:manage");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const project = await prisma.project.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = milestoneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid milestone data" }, { status: 400 });
  }

  const milestone = await prisma.milestone.create({
    data: {
      projectId: project.id,
      title: parsed.data.title,
      description: parsed.data.description,
      dueDate: new Date(parsed.data.dueDate),
      status: "IN_PROGRESS",
    },
  });

  await prisma.activity.create({
    data: {
      organizationId: user.organizationId,
      projectId: project.id,
      actorId: user.id,
      action: "MILESTONE_CREATED",
      entityType: "Milestone",
      entityId: milestone.id,
      summary: `Added milestone "${milestone.title}" to ${project.key}`,
    },
  });

  return NextResponse.json({ milestone }, { status: 201 });
}
