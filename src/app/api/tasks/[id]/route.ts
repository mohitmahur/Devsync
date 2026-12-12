import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { IssueType, Priority, TaskStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { recomputeProjectHealth } from "@/lib/health";
import { pushIssueUpdateToJira } from "@/lib/integrations/jira";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth("tasks:read");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const issue = await prisma.jiraIssue.findFirst({
    where: { id, organizationId: user.organizationId },
    include: {
      project: { select: { id: true, key: true, name: true } },
      sprint: { select: { id: true, name: true, status: true } },
      assignee: { select: { id: true, fullName: true, username: true, avatarColor: true } },
      reporter: { select: { id: true, fullName: true } },
      mergeRequests: {
        include: { author: { select: { id: true, fullName: true } } },
      },
      blockers: true,
      comments: {
        include: {
          author: { select: { id: true, fullName: true, username: true, avatarColor: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!issue) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  return NextResponse.json({ issue });
}

const patchIssueSchema = z.object({
  title: z.string().min(3).max(200).optional(),
  description: z.string().max(3000).nullable().optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  issueType: z.nativeEnum(IssueType).optional(),
  storyPoints: z.number().int().min(0).max(50).optional(),
  assigneeId: z.string().nullable().optional(),
  sprintId: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  position: z.number().int().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const existing = await prisma.jiraIssue.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchIssueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const canUpdateAny = hasPermission(user.roleKey, "tasks:update_any");
  const canUpdateOwn =
    hasPermission(user.roleKey, "tasks:update_own") &&
    existing.assigneeId === user.id;
  const canQaUpdate =
    hasPermission(user.roleKey, "tasks:qa_update") &&
    (existing.issueType === "BUG" ||
      existing.status === "TESTING" ||
      parsed.data.status === "TESTING" ||
      parsed.data.status === "DONE" ||
      parsed.data.status === "IN_PROGRESS");

  if (!canUpdateAny && !canUpdateOwn && !canQaUpdate) {
    return NextResponse.json(
      {
        error:
          "You only have permission to update your own assigned tasks or QA verification tasks.",
      },
      { status: 403 }
    );
  }

  if (
    parsed.data.assigneeId !== undefined &&
    parsed.data.assigneeId !== existing.assigneeId &&
    !hasPermission(user.roleKey, "tasks:assign")
  ) {
    return NextResponse.json(
      { error: "Insufficient permissions to reassign tasks." },
      { status: 403 }
    );
  }

  const oldHistory = Array.isArray(existing.history)
    ? (existing.history as Array<Record<string, unknown>>)
    : [];
  const newHistory = [...oldHistory];
  if (parsed.data.status && parsed.data.status !== existing.status) {
    newHistory.push({
      timestamp: new Date().toISOString(),
      actor: user.fullName,
      field: "status",
      from: existing.status,
      to: parsed.data.status,
    });
  }

  const updated = await prisma.jiraIssue.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description }
        : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.priority !== undefined
        ? { priority: parsed.data.priority }
        : {}),
      ...(parsed.data.issueType !== undefined
        ? { issueType: parsed.data.issueType }
        : {}),
      ...(parsed.data.storyPoints !== undefined
        ? { storyPoints: parsed.data.storyPoints }
        : {}),
      ...(parsed.data.assigneeId !== undefined
        ? { assigneeId: parsed.data.assigneeId }
        : {}),
      ...(parsed.data.sprintId !== undefined
        ? { sprintId: parsed.data.sprintId }
        : {}),
      ...(parsed.data.dueDate !== undefined
        ? { dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null }
        : {}),
      ...(parsed.data.position !== undefined
        ? { position: parsed.data.position }
        : {}),
      lastActivityAt: new Date(),
      history: newHistory as unknown as object,
    },
    include: {
      project: { select: { id: true, key: true, name: true } },
      assignee: { select: { id: true, fullName: true, avatarColor: true } },
      sprint: { select: { id: true, name: true } },
    },
  });

  if (parsed.data.sprintId !== undefined && parsed.data.sprintId) {
    await prisma.sprintTask.upsert({
      where: {
        sprintId_issueId: {
          sprintId: parsed.data.sprintId,
          issueId: updated.id,
        },
      },
      update: {
        completedAt: updated.status === "DONE" ? new Date() : null,
      },
      create: {
        sprintId: parsed.data.sprintId,
        issueId: updated.id,
        committedPoints: updated.storyPoints,
        completedAt: updated.status === "DONE" ? new Date() : null,
      },
    });
  } else if (updated.sprintId && parsed.data.status !== undefined) {
    await prisma.sprintTask.updateMany({
      where: { sprintId: updated.sprintId, issueId: updated.id },
      data: { completedAt: updated.status === "DONE" ? new Date() : null },
    });
  }

  const jiraSync = await pushIssueUpdateToJira(
    user.organizationId,
    updated.key,
    {
      status: parsed.data.status,
      title: parsed.data.title,
      priority: parsed.data.priority,
      dueDate: parsed.data.dueDate,
    }
  );

  await recomputeProjectHealth(existing.projectId);

  await prisma.activity.create({
    data: {
      organizationId: user.organizationId,
      projectId: existing.projectId,
      actorId: user.id,
      action:
        parsed.data.status && parsed.data.status !== existing.status
          ? "TASK_MOVED"
          : "TASK_UPDATED",
      entityType: "JiraIssue",
      entityId: updated.id,
      summary:
        parsed.data.status && parsed.data.status !== existing.status
          ? `Moved ${updated.key} from ${existing.status} to ${updated.status}`
          : `Updated ${updated.key}`,
    },
  });

  return NextResponse.json({ issue: updated, jiraSync });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth("tasks:update_any");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const existing = await prisma.jiraIssue.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  await prisma.jiraIssue.delete({ where: { id: existing.id } });
  await recomputeProjectHealth(existing.projectId);
  return NextResponse.json({ ok: true });
}
