import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  attachSessionCookie,
  hashPassword,
  signSessionToken,
} from "@/lib/auth";
import { ROLE_DEFINITIONS } from "@/lib/rbac";
import { DEFAULT_HEALTH_RULES } from "@/lib/health";

const registerSchema = z.object({
  organizationName: z.string().min(2).max(80),
  fullName: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8).max(100),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid registration input.",
        },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const baseSlug = parsed.data.organizationName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const slug = `${baseSlug || "org"}-${Date.now().toString(36)}`;
    const username = email.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "");
    const passwordHash = await hashPassword(parsed.data.password);

    const created = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: parsed.data.organizationName.trim(),
          slug,
          demoMode: false,
          healthRules: DEFAULT_HEALTH_RULES as unknown as object,
        },
      });

      let adminRoleId = "";
      for (const def of Object.values(ROLE_DEFINITIONS)) {
        const role = await tx.role.create({
          data: {
            organizationId: org.id,
            key: def.key,
            name: def.name,
            description: def.description,
            permissions: def.permissions,
          },
        });
        if (def.key === "SUPER_ADMIN") adminRoleId = role.id;
      }

      const user = await tx.user.create({
        data: {
          organizationId: org.id,
          roleId: adminRoleId,
          email,
          username,
          passwordHash,
          fullName: parsed.data.fullName.trim(),
          title: "Organization Super Admin",
          avatarColor: "#6366f1",
          isDemo: false,
        },
        include: { role: true, organization: true },
      });

      await tx.integration.createMany({
        data: [
          {
            organizationId: org.id,
            provider: "JIRA",
            name: "Jira Cloud REST API v3",
            status: "DISCONNECTED",
            isDemo: false,
          },
          {
            organizationId: org.id,
            provider: "GITLAB",
            name: "GitLab REST API v4",
            baseUrl: "https://gitlab.com",
            status: "DISCONNECTED",
            isDemo: false,
          },
          {
            organizationId: org.id,
            provider: "AI_PROVIDER",
            name: "AI Project Intelligence",
            status: "DISCONNECTED",
            isDemo: false,
          },
        ],
      });

      return user;
    });

    const token = await signSessionToken({
      userId: created.id,
      organizationId: created.organizationId,
      roleKey: created.role.key,
      email: created.email,
    });

    const res = NextResponse.json(
      {
        user: {
          id: created.id,
          fullName: created.fullName,
          email: created.email,
          roleKey: created.role.key,
          organizationName: created.organization.name,
        },
      },
      { status: 201 }
    );
    attachSessionCookie(res, token);
    return res;
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Failed to register workspace." },
      { status: 500 }
    );
  }
}
