import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { evaluateOrganizationAlerts } from "@/lib/notifications";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth();
  if (errorResponse) return errorResponse;

  const notifications = await prisma.notification.findMany({
    where: { organizationId: user.organizationId, userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  return NextResponse.json({ notifications, unreadCount });
}

export async function POST() {
  const { user, errorResponse } = await requireApiAuth();
  if (errorResponse) return errorResponse;

  const createdCount = await evaluateOrganizationAlerts(user.organizationId);
  return NextResponse.json({ evaluated: true, createdCount });
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth();
  if (errorResponse) return errorResponse;

  const body = await req.json();
  if (body?.markAll === true) {
    await prisma.notification.updateMany({
      where: {
        organizationId: user.organizationId,
        userId: user.id,
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }

  if (typeof body?.id === "string") {
    await prisma.notification.updateMany({
      where: {
        id: body.id,
        organizationId: user.organizationId,
        userId: user.id,
      },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid notification action" }, { status: 400 });
}
