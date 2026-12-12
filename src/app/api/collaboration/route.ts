import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { CommentThreadType } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { createNotification } from "@/lib/notifications";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("collaboration:read");
  if (errorResponse) return errorResponse;

  const projectId = req.nextUrl.searchParams.get("projectId") || undefined;
  const threadType = req.nextUrl.searchParams.get("threadType") || undefined;

  const [threads, activities, users] = await Promise.all([
    prisma.comment.findMany({
      where: {
        organizationId: user.organizationId,
        parentId: null,
        ...(projectId ? { projectId } : {}),
        ...(threadType ? { threadType: threadType as CommentThreadType } : {}),
      },
      include: {
        author: {
          select: { id: true, fullName: true, username: true, avatarColor: true, title: true },
        },
        project: { select: { id: true, key: true, name: true } },
        sprint: { select: { id: true, name: true } },
        issue: { select: { id: true, key: true, title: true } },
        attachments: { select: { id: true, fileName: true, sizeBytes: true, mimeType: true } },
        replies: {
          include: {
            author: {
              select: { id: true, fullName: true, username: true, avatarColor: true, title: true },
            },
            attachments: { select: { id: true, fileName: true, sizeBytes: true, mimeType: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.activity.findMany({
      where: {
        organizationId: user.organizationId,
        ...(projectId ? { projectId } : {}),
      },
      include: {
        actor: { select: { id: true, fullName: true, avatarColor: true } },
        project: { select: { id: true, key: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.user.findMany({
      where: { organizationId: user.organizationId, isActive: true },
      select: { id: true, username: true, fullName: true },
    }),
  ]);

  return NextResponse.json({ threads, activities, mentionableUsers: users });
}

const createCommentSchema = z.object({
  threadType: z.nativeEnum(CommentThreadType).default("PROJECT_DISCUSSION"),
  title: z.string().max(160).optional(),
  body: z.string().min(1).max(4000),
  projectId: z.string().nullable().optional(),
  sprintId: z.string().nullable().optional(),
  issueId: z.string().nullable().optional(),
  mergeRequestId: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  attachmentIds: z.array(z.string()).optional(),
});

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("collaboration:write");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid discussion post" },
      { status: 400 }
    );
  }

  if (
    parsed.data.threadType === "ANNOUNCEMENT" &&
    !hasPermission(user.roleKey, "collaboration:announce")
  ) {
    return NextResponse.json(
      { error: "Only Admins, Project Owners, PMs, or Scrum Masters can post announcements." },
      { status: 403 }
    );
  }

  const mentionMatches = Array.from(
    parsed.data.body.matchAll(/@([a-zA-Z0-9._-]+)/g)
  ).map((m) => m[1].toLowerCase());
  const uniqueMentions = Array.from(new Set(mentionMatches));

  const comment = await prisma.comment.create({
    data: {
      organizationId: user.organizationId,
      threadType: parsed.data.threadType,
      title: parsed.data.title?.trim() || null,
      body: parsed.data.body.trim(),
      projectId: parsed.data.projectId || null,
      sprintId: parsed.data.sprintId || null,
      issueId: parsed.data.issueId || null,
      mergeRequestId: parsed.data.mergeRequestId || null,
      parentId: parsed.data.parentId || null,
      authorId: user.id,
      mentions: uniqueMentions,
    },
    include: {
      author: { select: { id: true, fullName: true, username: true, avatarColor: true } },
    },
  });

  if (parsed.data.attachmentIds && parsed.data.attachmentIds.length > 0) {
    await prisma.attachment.updateMany({
      where: {
        id: { in: parsed.data.attachmentIds },
        organizationId: user.organizationId,
        uploaderId: user.id,
      },
      data: { commentId: comment.id },
    });
  }

  if (uniqueMentions.length > 0) {
    const mentionedUsers = await prisma.user.findMany({
      where: {
        organizationId: user.organizationId,
        username: { in: uniqueMentions },
        id: { not: user.id },
      },
      select: { id: true },
    });
    for (const mu of mentionedUsers) {
      await createNotification({
        organizationId: user.organizationId,
        userId: mu.id,
        type: "MENTION",
        severity: "INFO",
        title: `${user.fullName} mentioned you`,
        message: parsed.data.body.slice(0, 140),
        linkUrl: "/collaboration",
      });
    }
  }

  await prisma.activity.create({
    data: {
      organizationId: user.organizationId,
      projectId: parsed.data.projectId || null,
      actorId: user.id,
      action:
        parsed.data.threadType === "ANNOUNCEMENT"
          ? "ANNOUNCEMENT_POSTED"
          : "DISCUSSION_POSTED",
      entityType: "Comment",
      entityId: comment.id,
      summary: `${user.fullName} posted in ${parsed.data.threadType
        .toLowerCase()
        .replace("_", " ")}`,
    },
  });

  return NextResponse.json({ comment }, { status: 201 });
}
