import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import { hasAnyPermission } from "@/lib/rbac";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth("projects:read");
  if (errorResponse) return errorResponse;

  const teams = await prisma.team.findMany({
    where: { organizationId: user.organizationId },
    include: {
      scrumMaster: { select: { id: true, fullName: true, avatarColor: true } },
      lead: { select: { id: true, fullName: true, avatarColor: true } },
      projects: { select: { id: true, key: true, name: true, healthStatus: true } },
      members: {
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              username: true,
              title: true,
              avatarColor: true,
              role: { select: { key: true, name: true } },
              assignedIssues: {
                where: { status: { not: "DONE" } },
                select: { storyPoints: true },
              },
            },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({
    teams: teams.map((t) => ({
      ...t,
      members: t.members.map((m) => ({
        id: m.id,
        capacityHours: m.capacityHours,
        user: {
          id: m.user.id,
          fullName: m.user.fullName,
          email: m.user.email,
          username: m.user.username,
          title: m.user.title,
          avatarColor: m.user.avatarColor,
          roleKey: m.user.role.key,
          roleName: m.user.role.name,
          activeTasks: m.user.assignedIssues.length,
          activeStoryPoints: m.user.assignedIssues.reduce(
            (s, i) => s + i.storyPoints,
            0
          ),
        },
      })),
    })),
  });
}

const createTeamSchema = z.object({
  action: z.enum(["create_team", "add_member"]),
  name: z.string().min(2).max(80).optional(),
  description: z.string().max(300).optional(),
  scrumMasterId: z.string().nullable().optional(),
  leadId: z.string().nullable().optional(),
  teamId: z.string().optional(),
  userId: z.string().optional(),
  capacityHours: z.number().int().min(4).max(60).optional(),
});

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth();
  if (errorResponse) return errorResponse;

  if (!hasAnyPermission(user.roleKey, ["scrum:manage", "users:manage"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = createTeamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid team payload" }, { status: 400 });
  }

  if (parsed.data.action === "create_team") {
    if (!parsed.data.name) {
      return NextResponse.json({ error: "Team name is required" }, { status: 400 });
    }
    const team = await prisma.team.create({
      data: {
        organizationId: user.organizationId,
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() ?? null,
        scrumMasterId: parsed.data.scrumMasterId || null,
        leadId: parsed.data.leadId || null,
        isDemo: false,
      },
    });
    return NextResponse.json({ team }, { status: 201 });
  }

  if (parsed.data.action === "add_member") {
    if (!parsed.data.teamId || !parsed.data.userId) {
      return NextResponse.json(
        { error: "teamId and userId are required" },
        { status: 400 }
      );
    }
    const member = await prisma.teamMember.upsert({
      where: {
        teamId_userId: {
          teamId: parsed.data.teamId,
          userId: parsed.data.userId,
        },
      },
      update: { capacityHours: parsed.data.capacityHours ?? 40 },
      create: {
        teamId: parsed.data.teamId,
        userId: parsed.data.userId,
        capacityHours: parsed.data.capacityHours ?? 40,
      },
    });
    return NextResponse.json({ member }, { status: 201 });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
