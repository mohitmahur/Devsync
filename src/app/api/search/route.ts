import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("projects:read");
  if (errorResponse) return errorResponse;

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json({
      projects: [],
      issues: [],
      mergeRequests: [],
      users: [],
    });
  }

  const [projects, issues, mergeRequests, users] = await Promise.all([
    prisma.project.findMany({
      where: {
        organizationId: user.organizationId,
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { key: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, key: true, name: true, healthStatus: true },
      take: 5,
    }),
    prisma.jiraIssue.findMany({
      where: {
        organizationId: user.organizationId,
        OR: [
          { key: { contains: q, mode: "insensitive" } },
          { title: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, key: true, title: true, status: true, issueType: true },
      take: 6,
    }),
    prisma.mergeRequest.findMany({
      where: {
        organizationId: user.organizationId,
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { jiraIssueKey: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, externalIid: true, title: true, state: true },
      take: 5,
    }),
    prisma.user.findMany({
      where: {
        organizationId: user.organizationId,
        OR: [
          { fullName: { contains: q, mode: "insensitive" } },
          { username: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, fullName: true, title: true },
      take: 5,
    }),
  ]);

  return NextResponse.json({ projects, issues, mergeRequests, users });
}
