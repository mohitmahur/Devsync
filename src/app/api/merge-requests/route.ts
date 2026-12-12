import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("gitlab:read");
  if (errorResponse) return errorResponse;

  const projectId = req.nextUrl.searchParams.get("projectId") || undefined;
  const state = req.nextUrl.searchParams.get("state") || undefined;

  const mergeRequests = await prisma.mergeRequest.findMany({
    where: {
      organizationId: user.organizationId,
      ...(projectId ? { projectId } : {}),
      ...(state ? { state: state as "OPENED" | "MERGED" | "CLOSED" } : {}),
    },
    include: {
      project: { select: { id: true, key: true, name: true } },
      repository: { select: { id: true, name: true, pathWithNamespace: true } },
      author: { select: { id: true, fullName: true, avatarColor: true } },
      issue: { select: { id: true, key: true, title: true, status: true } },
      reviews: {
        include: {
          reviewer: { select: { id: true, fullName: true, avatarColor: true } },
        },
      },
    },
    orderBy: [{ state: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ mergeRequests });
}
