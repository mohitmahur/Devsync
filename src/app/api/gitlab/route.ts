import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("gitlab:read");
  if (errorResponse) return errorResponse;

  const projectId = req.nextUrl.searchParams.get("projectId") || undefined;

  const [repositories, commits, mergeRequests, reviews, users] =
    await Promise.all([
      prisma.gitLabRepository.findMany({
        where: {
          organizationId: user.organizationId,
          ...(projectId ? { projectId } : {}),
        },
        include: {
          project: { select: { id: true, key: true, name: true } },
          _count: { select: { commits: true, mergeRequests: true } },
        },
      }),
      prisma.commit.findMany({
        where: {
          organizationId: user.organizationId,
          ...(projectId ? { repository: { projectId } } : {}),
        },
        include: {
          repository: { select: { id: true, name: true } },
          author: { select: { id: true, fullName: true, avatarColor: true } },
        },
        orderBy: { committedAt: "desc" },
        take: 60,
      }),
      prisma.mergeRequest.findMany({
        where: {
          organizationId: user.organizationId,
          ...(projectId ? { projectId } : {}),
        },
        include: {
          author: { select: { id: true, fullName: true, avatarColor: true } },
          project: { select: { id: true, key: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.review.findMany({
        where: { organizationId: user.organizationId },
        include: {
          mergeRequest: { select: { createdAt: true } },
        },
      }),
      prisma.user.findMany({
        where: { organizationId: user.organizationId, isActive: true },
        include: { role: { select: { key: true, name: true } } },
      }),
    ]);

  // Multi-signal developer activity (never commit-count-only!)
  const devMetrics = users
    .filter((u) =>
      ["DEVELOPER", "TEAM_LEAD", "QA_ENGINEER"].includes(u.role.key)
    )
    .map((u) => {
      const userCommits = commits.filter((c) => c.authorId === u.id);
      const userMrs = mergeRequests.filter((m) => m.authorId === u.id);
      const mergedMrs = userMrs.filter((m) => m.state === "MERGED");
      const openMrs = userMrs.filter((m) => m.state === "OPENED");
      const failedPipelines = userMrs.filter(
        (m) => m.pipelineStatus === "FAILED"
      );
      const userReviews = reviews.filter((r) => r.reviewerId === u.id);
      const completedReviews = userReviews.filter(
        (r) => r.status !== "PENDING" && r.reviewedAt
      );
      const pendingReviews = userReviews.filter((r) => r.status === "PENDING");

      const avgReviewHours =
        completedReviews.length > 0
          ? Math.round(
              (completedReviews.reduce(
                (s, r) =>
                  s +
                  Math.max(
                    1,
                    (r.reviewedAt!.getTime() - r.mergeRequest.createdAt.getTime()) /
                      3600000
                  ),
                0
              ) /
                completedReviews.length) *
                10
            ) / 10
          : null;

      return {
        userId: u.id,
        fullName: u.fullName,
        roleName: u.role.name,
        avatarColor: u.avatarColor,
        commitsCount: userCommits.length,
        mrsRaised: userMrs.length,
        mrsMerged: mergedMrs.length,
        pendingMrs: openMrs.length,
        reviewsCompleted: completedReviews.length,
        pendingCodeReviews: pendingReviews.length,
        failedPipelines: failedPipelines.length,
        avgReviewHours,
      };
    });

  // 7-day activity time series
  const now = new Date();
  const activityOverTime = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    activityOverTime.push({
      date: day.slice(5),
      commits: commits.filter(
        (c) => c.committedAt.toISOString().slice(0, 10) === day
      ).length,
      mrs: mergeRequests.filter(
        (m) => m.createdAt.toISOString().slice(0, 10) === day
      ).length,
      reviews: reviews.filter(
        (r) => r.reviewedAt && r.reviewedAt.toISOString().slice(0, 10) === day
      ).length,
    });
  }

  return NextResponse.json({
    repositories,
    commits,
    mergeRequests,
    developerMetrics: devMetrics,
    activityOverTime,
  });
}
