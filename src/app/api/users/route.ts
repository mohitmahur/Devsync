import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireApiAuth } from "@/lib/auth";
import { RoleKey } from "@/generated/prisma/enums";
import { ROLE_DEFINITIONS } from "@/lib/rbac";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth();
  if (errorResponse) return errorResponse;

  const [users, roles, teams] = await Promise.all([
    prisma.user.findMany({
      where: { organizationId: user.organizationId },
      include: {
        role: true,
        teamMemberships: {
          include: { team: { select: { id: true, name: true } } },
        },
        _count: {
          select: {
            assignedIssues: { where: { status: { not: "DONE" } } },
            mergeRequests: { where: { state: "OPENED" } },
          },
        },
      },
      orderBy: { fullName: "asc" },
    }),
    prisma.role.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.team.findMany({
      where: { organizationId: user.organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return NextResponse.json({
    users: users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      username: u.username,
      title: u.title,
      avatarColor: u.avatarColor,
      isActive: u.isActive,
      isDemo: u.isDemo,
      roleKey: u.role.key,
      roleName: u.role.name,
      roleId: u.roleId,
      teams: u.teamMemberships.map((m) => ({
        id: m.team.id,
        name: m.team.name,
        capacityHours: m.capacityHours,
      })),
      activeTasksCount: u._count.assignedIssues,
      openMrsCount: u._count.mergeRequests,
      lastActiveAt: u.lastActiveAt,
    })),
    roles,
    teams,
    roleDefinitions: Object.values(ROLE_DEFINITIONS),
  });
}

const createUserSchema = z.object({
  fullName: z.string().min(2).max(80),
  email: z.string().email(),
  title: z.string().min(2).max(80).default("Engineer"),
  roleKey: z.nativeEnum(RoleKey),
  password: z.string().min(8).default("DevSync@2026"),
  teamId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("users:manage");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid user payload" },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase().trim();
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    return NextResponse.json(
      { error: "Email already exists in DevSync." },
      { status: 409 }
    );
  }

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

  const username = email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "");
  const passwordHash = await hashPassword(parsed.data.password);

  const created = await prisma.user.create({
    data: {
      organizationId: user.organizationId,
      roleId: role.id,
      email,
      username,
      passwordHash,
      fullName: parsed.data.fullName.trim(),
      title: parsed.data.title.trim(),
      avatarColor: ROLE_DEFINITIONS[parsed.data.roleKey].accentColor,
      isDemo: false,
    },
    include: { role: true },
  });

  if (parsed.data.teamId) {
    await prisma.teamMember.create({
      data: { teamId: parsed.data.teamId, userId: created.id, capacityHours: 40 },
    });
  }

  await prisma.activity.create({
    data: {
      organizationId: user.organizationId,
      actorId: user.id,
      action: "USER_CREATED",
      entityType: "User",
      entityId: created.id,
      summary: `Added ${created.fullName} as ${created.role.name}`,
    },
  });

  return NextResponse.json(
    {
      user: {
        id: created.id,
        fullName: created.fullName,
        email: created.email,
        roleKey: created.role.key,
        roleName: created.role.name,
      },
    },
    { status: 201 }
  );
}
