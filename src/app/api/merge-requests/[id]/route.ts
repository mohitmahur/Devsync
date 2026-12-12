import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ReviewStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { recomputeProjectHealth } from "@/lib/health";

const patchMrSchema = z.object({
  action: z.enum(["submit_review", "assign_reviewers", "link_jira", "merge"]),
  status: z.nativeEnum(ReviewStatus).optional(),
  comment: z.string().max(1000).optional(),
  reviewerIds: z.array(z.string()).optional(),
  jiraIssueKey: z.string().nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const mr = await prisma.mergeRequest.findFirst({
    where: { id, organizationId: user.organizationId },
    include: { reviews: true },
  });
  if (!mr) {
    return NextResponse.json({ error: "Merge Request not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchMrSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid MR action" }, { status: 400 });
  }

  if (parsed.data.action === "submit_review") {
    if (!hasPermission(user.roleKey, "mr:review")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const status = parsed.data.status ?? "APPROVED";
    const existingReview = mr.reviews.find((r) => r.reviewerId === user.id);
    if (existingReview) {
      await prisma.review.update({
        where: { id: existingReview.id },
        data: {
          status,
          comment: parsed.data.comment ?? existingReview.comment,
          reviewedAt: new Date(),
        },
      });
    } else {
      await prisma.review.create({
        data: {
          organizationId: user.organizationId,
          mergeRequestId: mr.id,
          reviewerId: user.id,
          status,
          comment: parsed.data.comment ?? null,
          reviewedAt: new Date(),
          isDemo: false,
        },
      });
    }

    const approvedCount = await prisma.review.count({
      where: { mergeRequestId: mr.id, status: "APPROVED" },
    });
    await prisma.mergeRequest.update({
      where: { id: mr.id },
      data: {
        approvalsCount: approvedCount,
        commentsCount: parsed.data.comment ? mr.commentsCount + 1 : mr.commentsCount,
      },
    });

    await prisma.activity.create({
      data: {
        organizationId: user.organizationId,
        projectId: mr.projectId,
        actorId: user.id,
        action: "MR_REVIEWED",
        entityType: "MergeRequest",
        entityId: mr.id,
        summary: `${user.fullName} marked MR !${mr.externalIid} as ${status}`,
      },
    });
  } else if (parsed.data.action === "assign_reviewers") {
    if (!hasPermission(user.roleKey, "mr:assign_reviewer")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const ids = parsed.data.reviewerIds ?? [];
    await prisma.mergeRequest.update({
      where: { id: mr.id },
      data: { reviewerIds: ids },
    });
    for (const rid of ids) {
      const exists = mr.reviews.find((r) => r.reviewerId === rid);
      if (!exists) {
        await prisma.review.create({
          data: {
            organizationId: user.organizationId,
            mergeRequestId: mr.id,
            reviewerId: rid,
            status: "PENDING",
          },
        });
      }
    }
  } else if (parsed.data.action === "link_jira") {
    if (!hasPermission(user.roleKey, "mr:review")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const key = parsed.data.jiraIssueKey?.trim().toUpperCase() || null;
    const issue = key
      ? await prisma.jiraIssue.findUnique({
          where: {
            organizationId_key: { organizationId: user.organizationId, key },
          },
        })
      : null;

    await prisma.mergeRequest.update({
      where: { id: mr.id },
      data: {
        jiraIssueKey: key,
        issueId: issue?.id ?? null,
      },
    });
  } else if (parsed.data.action === "merge") {
    if (!hasPermission(user.roleKey, "mr:review")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await prisma.mergeRequest.update({
      where: { id: mr.id },
      data: { state: "MERGED", mergedAt: new Date() },
    });
    await recomputeProjectHealth(mr.projectId);
    await prisma.activity.create({
      data: {
        organizationId: user.organizationId,
        projectId: mr.projectId,
        actorId: user.id,
        action: "MR_MERGED",
        entityType: "MergeRequest",
        entityId: mr.id,
        summary: `Merged MR !${mr.externalIid}: ${mr.title}`,
      },
    });
  }

  return NextResponse.json({ ok: true });
}
