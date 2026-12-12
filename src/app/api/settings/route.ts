import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { mergeHealthRules, recomputeOrganizationHealth } from "@/lib/health";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth();
  if (errorResponse) return errorResponse;

  const org = await prisma.organization.findUnique({
    where: { id: user.organizationId },
    select: {
      id: true,
      name: true,
      slug: true,
      demoMode: true,
      healthRules: true,
    },
  });

  return NextResponse.json({
    organization: {
      ...org,
      healthRules: mergeHealthRules(org?.healthRules),
    },
  });
}

const patchSettingsSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  demoMode: z.boolean().optional(),
  healthRules: z
    .object({
      staleTaskHours: z.number().int().min(4).max(336).optional(),
      overduePenaltyPerTask: z.number().int().min(1).max(30).optional(),
      criticalBlockerPenalty: z.number().int().min(1).max(40).optional(),
      healthyThreshold: z.number().int().min(50).max(95).optional(),
      atRiskThreshold: z.number().int().min(30).max(85).optional(),
      delayedThreshold: z.number().int().min(10).max(70).optional(),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("settings:org");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
  }

  const currentOrg = await prisma.organization.findUnique({
    where: { id: user.organizationId },
  });
  const mergedRules = {
    ...mergeHealthRules(currentOrg?.healthRules),
    ...(parsed.data.healthRules ?? {}),
  };

  const updated = await prisma.organization.update({
    where: { id: user.organizationId },
    data: {
      ...(parsed.data.name ? { name: parsed.data.name.trim() } : {}),
      ...(parsed.data.demoMode !== undefined
        ? { demoMode: parsed.data.demoMode }
        : {}),
      healthRules: mergedRules as unknown as object,
    },
  });

  await recomputeOrganizationHealth(user.organizationId);

  return NextResponse.json({ organization: updated });
}
