import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { RoleKey } from "@/generated/prisma/enums";

const patchUserSchema = z.object({
  roleKey: z.nativeEnum(RoleKey).optional(),
  title: z.string().min(2).max(80).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth("users:manage");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const target = await prisma.user.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  let roleId = target.roleId;
  if (parsed.data.roleKey) {
    const role = await prisma.role.findUnique({
      where: {
        organizationId_key: {
          organizationId: user.organizationId,
          key: parsed.data.roleKey,
        },
      },
    });
    if (!role) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }
    roleId = role.id;
  }

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: {
      roleId,
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.isActive !== undefined
        ? { isActive: parsed.data.isActive }
        : {}),
    },
    include: { role: true },
  });

  await prisma.activity.create({
    data: {
      organizationId: user.organizationId,
      actorId: user.id,
      action: "USER_UPDATED",
      entityType: "User",
      entityId: updated.id,
      summary: `Updated ${updated.fullName} (${updated.role.name})`,
    },
  });

  return NextResponse.json({
    user: {
      id: updated.id,
      fullName: updated.fullName,
      roleKey: updated.role.key,
      roleName: updated.role.name,
      title: updated.title,
      isActive: updated.isActive,
    },
  });
}
