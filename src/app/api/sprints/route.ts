import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { recomputeProjectHealth } from "@/lib/health";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("sprints:read");
  if (errorResponse) return errorResponse;

  const projectId = req.nextUrl.searchParams.get("projectId") || undefined;

  const sprints = await prisma.sprint.findMany({
    where: {
      organizationId: user.organizationId,
      ...(projectId ? { projectId } : {}),
    },
    include: {
      project: { select: { id: true, key: true, name: true } },
      issues: {
        include: {
          assignee: {
            select: { id: true, fullName: true, avatarColor: true },
          },
          mergeRequests: {
            select: { id: true, externalIid: true, state: true, pipelineStatus: true },
          },
        },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      },
    },
    orderBy: [{ status: "asc" }, { startDate: "desc" }],
  });

  const enriched = sprints.map((sprint) => {
    const totalPoints = sprint.issues.reduce((s, i) => s + i.storyPoints, 0);
    const completedPoints = sprint.issues
      .filter((i) => i.status === "DONE")
      .reduce((s, i) => s + i.storyPoints, 0);

    // Build burndown series across sprint days
    const start = sprint.startDate.getTime();
    const end = sprint.endDate.getTime();
    const totalDays = Math.max(2, Math.round((end - start) / 86400000));
    const now = Date.now();
    const burndown: Array<{ day: string; ideal: number; actual: number | null }> = [];

    for (let d = 0; d <= Math.min(totalDays, 14); d++) {
      const dayTs = start + (d / Math.min(totalDays, 14)) * (end - start);
      const label = new Date(dayTs).toISOString().slice(5, 10);
      const ideal = Math.max(
        0,
        Math.round(totalPoints * (1 - d / Math.min(totalDays, 14)))
      );
      let actual: number | null = null;
      if (dayTs <= now || sprint.status === "COMPLETED") {
        const doneByDay = sprint.issues
          .filter(
            (i) =>
              i.status === "DONE" && i.lastActivityAt.getTime() <= dayTs + 86400000
          )
          .reduce((s, i) => s + i.storyPoints, 0);
        actual = Math.max(0, totalPoints - doneByDay);
      }
      burndown.push({ day: label, ideal, actual });
    }

    return {
      ...sprint,
      metrics: {
        totalTasks: sprint.issues.length,
        completedTasks: sprint.issues.filter((i) => i.status === "DONE").length,
        blockedTasks: sprint.issues.filter((i) => i.status === "BLOCKED").length,
        totalPoints,
        completedPoints,
        completionPct:
          totalPoints > 0 ? Math.round((completedPoints / totalPoints) * 100) : 0,
      },
      burndown,
    };
  });

  return NextResponse.json({ sprints: enriched });
}

const createSprintSchema = z.object({
  projectId: z.string().min(1),
  name: z.string().min(2).max(100),
  goal: z.string().max(400).optional(),
  startDate: z.string(),
  endDate: z.string(),
  status: z.enum(["PLANNED", "ACTIVE"]).default("PLANNED"),
});

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("sprints:manage");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createSprintSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid sprint input" }, { status: 400 });
  }

  const project = await prisma.project.findFirst({
    where: { id: parsed.data.projectId, organizationId: user.organizationId },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const sprint = await prisma.sprint.create({
    data: {
      organizationId: user.organizationId,
      projectId: project.id,
      name: parsed.data.name.trim(),
      goal: parsed.data.goal?.trim() ?? null,
      status: parsed.data.status,
      startDate: new Date(parsed.data.startDate),
      endDate: new Date(parsed.data.endDate),
      isDemo: false,
    },
  });

  await recomputeProjectHealth(project.id);

  await prisma.activity.create({
    data: {
      organizationId: user.organizationId,
      projectId: project.id,
      actorId: user.id,
      action: "SPRINT_CREATED",
      entityType: "Sprint",
      entityId: sprint.id,
      summary: `Created sprint "${sprint.name}" for ${project.key}`,
    },
  });

  return NextResponse.json({ sprint }, { status: 201 });
}
