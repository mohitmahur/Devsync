import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, requireApiAuth } from "@/lib/auth";
import { getRoleDefinition } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const roleDef = getRoleDefinition(user.roleKey);
  return NextResponse.json({
    user,
    permissions: roleDef.permissions,
    navSections: roleDef.navSections,
    dashboardFocus: roleDef.dashboardFocus,
  });
}

const patchMeSchema = z.object({
  fullName: z.string().min(2).max(80).optional(),
  title: z.string().min(2).max(80).optional(),
  themePreference: z.enum(["dark", "light"]).optional(),
  notificationPrefs: z
    .object({
      inApp: z.boolean().optional(),
      emailReady: z.boolean().optional(),
      slackReady: z.boolean().optional(),
      digestFrequency: z.enum(["realtime", "daily", "weekly"]).optional(),
      mutedTypes: z.array(z.string()).optional(),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth();
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = patchMeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile data" }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(parsed.data.fullName ? { fullName: parsed.data.fullName } : {}),
      ...(parsed.data.title ? { title: parsed.data.title } : {}),
      ...(parsed.data.themePreference
        ? { themePreference: parsed.data.themePreference }
        : {}),
      ...(parsed.data.notificationPrefs
        ? {
            notificationPrefs: {
              ...user.notificationPrefs,
              ...parsed.data.notificationPrefs,
            },
          }
        : {}),
    },
    select: {
      id: true,
      fullName: true,
      title: true,
      themePreference: true,
      notificationPrefs: true,
    },
  });

  return NextResponse.json({ user: updated });
}
