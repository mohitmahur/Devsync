import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { ROLE_DEFINITIONS } from "../src/lib/rbac";
import { DEFAULT_HEALTH_RULES } from "../src/lib/health";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Resetting database to clean production state (no dummy data)...");

  // Remove any previously seeded organizations cleanly
  await prisma.organization.deleteMany({});

  const org = await prisma.organization.create({
    data: {
      name: "DevSync Workspace",
      slug: "devsync",
      demoMode: false,
      healthRules: DEFAULT_HEALTH_RULES as unknown as object,
    },
  });

  // 1. Seed all 8 RBAC roles
  const roleMap = new Map<string, string>();
  for (const def of Object.values(ROLE_DEFINITIONS)) {
    const role = await prisma.role.create({
      data: {
        organizationId: org.id,
        key: def.key,
        name: def.name,
        description: def.description,
        permissions: def.permissions,
      },
    });
    roleMap.set(def.key, role.id);
  }

  // 2. Seed clean role-based user accounts (no dummy projects/tasks/standups/MRs)
  const passwordHash = await bcrypt.hash("DevSync@2026", 10);
  const accounts = [
    {
      email: "admin@devsync.local",
      username: "admin",
      fullName: "Super Admin",
      title: "Organization Administrator",
      roleKey: "SUPER_ADMIN",
      avatarColor: "#52525b",
    },
    {
      email: "owner@devsync.local",
      username: "owner",
      fullName: "Project Owner",
      title: "Product & Portfolio Owner",
      roleKey: "PROJECT_OWNER",
      avatarColor: "#52525b",
    },
    {
      email: "pm@devsync.local",
      username: "pm",
      fullName: "Project Manager",
      title: "Technical Project Manager",
      roleKey: "PROJECT_MANAGER",
      avatarColor: "#52525b",
    },
    {
      email: "scrum@devsync.local",
      username: "scrum",
      fullName: "Scrum Master",
      title: "Agile Scrum Master",
      roleKey: "SCRUM_MASTER",
      avatarColor: "#52525b",
    },
    {
      email: "lead@devsync.local",
      username: "lead",
      fullName: "Team Lead",
      title: "Engineering Team Lead",
      roleKey: "TEAM_LEAD",
      avatarColor: "#52525b",
    },
    {
      email: "dev@devsync.local",
      username: "developer",
      fullName: "Developer",
      title: "Software Engineer",
      roleKey: "DEVELOPER",
      avatarColor: "#52525b",
    },
    {
      email: "qa@devsync.local",
      username: "qa",
      fullName: "QA Engineer",
      title: "Quality Assurance Engineer",
      roleKey: "QA_ENGINEER",
      avatarColor: "#52525b",
    },
    {
      email: "viewer@devsync.local",
      username: "viewer",
      fullName: "Stakeholder Viewer",
      title: "Read-Only Stakeholder",
      roleKey: "VIEWER",
      avatarColor: "#52525b",
    },
  ] as const;

  for (const acc of accounts) {
    await prisma.user.create({
      data: {
        organizationId: org.id,
        roleId: roleMap.get(acc.roleKey)!,
        email: acc.email,
        username: acc.username,
        passwordHash,
        fullName: acc.fullName,
        title: acc.title,
        avatarColor: acc.avatarColor,
        isDemo: false,
        themePreference: "dark",
      },
    });
  }

  // 3. Seed disconnected integration slots ready for real Jira / GitLab / AI credentials
  await prisma.integration.createMany({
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

  console.log("Clean workspace initialized with 8 role accounts and 0 dummy records.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
