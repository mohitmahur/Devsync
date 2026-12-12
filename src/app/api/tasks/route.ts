import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { IssueType, Priority, TaskStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { recomputeProjectHealth } from "@/lib/health";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("tasks:read");
  if (errorResponse) return errorResponse;

  const sp = req.nextUrl.searchParams;
  const projectId = sp.get("projectId") || undefined;
  const sprintId = sp.get("sprintId") || undefined;
  const status = sp.get("status") || undefined;
  const priority = sp.get("priority") || undefined;
  const issueType = sp.get("issueType") || undefined;
  const assigneeId = sp.get("assigneeId") || undefined;
  const search = sp.get("q")?.trim() || undefined;
  const onlyMine = sp.get("mine") === "true";

  const issues = await prisma.jiraIssue.findMany({
    where: {
      organizationId: user.organizationId,
      ...(projectId ? { projectId } : {}),
      ...(sprintId ? { sprintId } : {}),
      ...(status ? { status: status as TaskStatus } : {}),
      ...(priority ? { priority: priority as Priority } : {}),
      ...(issueType ? { issueType: issueType as IssueType } : {}),
      ...(onlyMine
        ? { assigneeId: user.id }
        : assigneeId
        ? { assigneeId }
        : {}),
      ...(search
        ? {
            OR: [
              { key: { contains: search, mode: "insensitive" } },
              { title: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      project: { select: { id: true, key: true, name: true } },
      sprint: { select: { id: true, name: true, status: true } },
      assignee: {
        select: { id: true, fullName: true, username: true, avatarColor: true },
      },
      reporter: { select: { id: true, fullName: true } },
      mergeRequests: {
        select: {
          id: true,
          externalIid: true,
          title: true,
          state: true,
          pipelineStatus: true,
        },
      },
      _count: { select: { comments: true, blockers: true } },
    },
    orderBy: [{ position: "asc" }, { updatedAt: "desc" }],
  });

  return NextResponse.json({ issues });
}

const createIssueSchema = z.object({
  projectId: z.string().min(1),
  sprintId: z.string().nullable().optional(),
  issueType: z.nativeEnum(IssueType).default("TASK"),
  title: z.string().min(3).max(200),
  description: z.string().max(3000).optional(),
  status: z.nativeEnum(TaskStatus).default("TODO"),
  priority: z.nativeEnum(Priority).default("MEDIUM"),
  storyPoints: z.number().int().min(0).max(50).default(3),
  assigneeId: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  labels: z.array(z.string()).optional(),
});

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("tasks:create");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createIssueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid task payload" },
      { status: 400 }
    );
  }

  const project = await prisma.project.findFirst({
    where: { id: parsed.data.projectId, organizationId: user.organizationId },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const count = await prisma.jiraIssue.count({
    where: { projectId: project.id },
  });
  const key = `${project.key}-${110 + count + 1}`;

  const issue = await prisma.jiraIssue.create({
    data: {
      organizationId: user.organizationId,
      projectId: project.id,
      sprintId: parsed.data.sprintId || null,
      key,
      issueType: parsed.data.issueType,
      title: parsed.data.title.trim(),
      description: parsed.data.description?.trim() ?? null,
      status: parsed.data.status,
      priority: parsed.data.priority,
      storyPoints: parsed.data.storyPoints,
      assigneeId: parsed.data.assigneeId || null,
      reporterId: user.id,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
      labels: parsed.data.labels ?? [],
      history: [
        {
          timestamp: new Date().toISOString(),
          actor: user.fullName,
          field: "created",
          from: null,
          to: parsed.data.status,
        },
      ],
      isDemo: false,
    },
    include: {
      project: { select: { id: true, key: true, name: true } },
      assignee: { select: { id: true, fullName: true, avatarColor: true } },
    },
  });

  if (issue.sprintId) {
    await prisma.sprintTask.create({
      data: {
        sprintId: issue.sprintId,
        issueId: issue.id,
        committedPoints: issue.storyPoints,
      },
    });
  }

  await recomputeProjectHealth(project.id);

  await prisma.activity.create({
    data: {
      organizationId: user.organizationId,
      projectId: project.id,
      actorId: user.id,
      action: "TASK_CREATED",
      entityType: "JiraIssue",
      entityId: issue.id,
      summary: `Created ${issue.key}: ${issue.title}`,
    },
  });

  return NextResponse.json({ issue }, { status: 201 });
}
