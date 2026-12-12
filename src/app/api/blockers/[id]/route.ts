import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { BlockerSeverity, BlockerStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { recomputeProjectHealth } from "@/lib/health";

const patchBlockerSchema = z.object({
  status: z.nativeEnum(BlockerStatus).optional(),
  severity: z.nativeEnum(BlockerSeverity).optional(),
  assigneeId: z.string().nullable().optional(),
  resolutionNote: z.string().max(1000).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth("blockers:manage");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const existing = await prisma.blocker.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Blocker not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchBlockerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid blocker update" }, { status: 400 });
  }

  const updated = await prisma.blocker.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.severity ? { severity: parsed.data.severity } : {}),
      ...(parsed.data.assigneeId !== undefined
        ? { assigneeId: parsed.data.assigneeId }
        : {}),
      ...(parsed.data.resolutionNote !== undefined
        ? { resolutionNote: parsed.data.resolutionNote }
        : {}),
      ...(parsed.data.status === "RESOLVED"
        ? { resolvedAt: new Date() }
        : parsed.data.status
        ? { resolvedAt: null }
        : {}),
    },
  });

  await recomputeProjectHealth(existing.projectId);

  await prisma.activity.create({
    data: {
      organizationId: user.organizationId,
      projectId: existing.projectId,
      actorId: user.id,
      action:
        updated.status === "RESOLVED" ? "BLOCKER_RESOLVED" : "BLOCKER_UPDATED",
      entityType: "Blocker",
      entityId: updated.id,
      summary: `${
        updated.status === "RESOLVED" ? "Resolved" : "Updated"
      } blocker: ${updated.title}`,
    },
  });

  return NextResponse.json({ blocker: updated });
}
