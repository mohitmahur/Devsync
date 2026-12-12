import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SprintStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { recomputeProjectHealth } from "@/lib/health";

const patchSprintSchema = z.object({
  status: z.nativeEnum(SprintStatus).optional(),
  goal: z.string().max(400).optional(),
  name: z.string().min(2).max(100).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth("sprints:manage");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const sprint = await prisma.sprint.findFirst({
    where: { id, organizationId: user.organizationId },
    include: { issues: true },
  });
  if (!sprint) {
    return NextResponse.json({ error: "Sprint not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchSprintSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid sprint update" }, { status: 400 });
  }

  let velocityPoints = sprint.velocityPoints;
  if (parsed.data.status === "COMPLETED") {
    velocityPoints = sprint.issues
      .filter((i) => i.status === "DONE")
      .reduce((s, i) => s + i.storyPoints, 0);

    // Move incomplete tasks back to Backlog so nothing is stranded
    await prisma.jiraIssue.updateMany({
      where: { sprintId: sprint.id, status: { not: "DONE" } },
      data: { sprintId: null, status: "BACKLOG" },
    });
  }

  const updated = await prisma.sprint.update({
    where: { id: sprint.id },
    data: {
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.goal !== undefined ? { goal: parsed.data.goal } : {}),
      ...(parsed.data.name ? { name: parsed.data.name } : {}),
      velocityPoints,
    },
  });

  await recomputeProjectHealth(sprint.projectId);

  await prisma.activity.create({
    data: {
      organizationId: user.organizationId,
      projectId: sprint.projectId,
      actorId: user.id,
      action: "SPRINT_UPDATED",
      entityType: "Sprint",
      entityId: sprint.id,
      summary: `Updated sprint "${updated.name}" (${updated.status})`,
    },
  });

  return NextResponse.json({ sprint: updated });
}
