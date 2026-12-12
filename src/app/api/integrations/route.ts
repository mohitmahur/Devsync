import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";
import {
  decryptJson,
  encryptJson,
  hashWebhookSecret,
  maskSecret,
} from "@/lib/crypto";
import { testJiraConnection } from "@/lib/integrations/jira";
import { testGitLabConnection } from "@/lib/integrations/gitlab";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth("projects:read");
  if (errorResponse) return errorResponse;

  const integrations = await prisma.integration.findMany({
    where: { organizationId: user.organizationId },
    include: {
      syncLogs: {
        orderBy: { startedAt: "desc" },
        take: 6,
      },
    },
    orderBy: { provider: "asc" },
  });

  const safeList = integrations.map((int) => {
    const cfg = decryptJson<Record<string, string>>(int.encryptedConfig) ?? {};
    return {
      id: int.id,
      provider: int.provider,
      name: int.name,
      baseUrl: int.baseUrl ?? "",
      status: int.status,
      lastSyncAt: int.lastSyncAt,
      lastSyncError: int.lastSyncError,
      syncIntervalMin: int.syncIntervalMin,
      staleTaskHours: int.staleTaskHours,
      isDemo: int.isDemo,
      hasCredentials: Boolean(cfg.apiToken || cfg.accessToken || cfg.apiKey),
      maskedConfig: {
        email: cfg.email ?? "",
        groupPath: cfg.groupPath ?? "",
        projectKeys: cfg.projectKeys ?? "",
        aiProvider: cfg.provider ?? "",
        aiModel: cfg.model ?? "",
        tokenPreview: maskSecret(cfg.apiToken || cfg.accessToken || cfg.apiKey),
      },
      syncLogs: int.syncLogs,
    };
  });

  return NextResponse.json({
    integrations: safeList,
    demoMode: user.demoMode,
    webhookUrls: {
      jira: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/webhooks/jira?orgId=${user.organizationId}`,
      gitlab: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/webhooks/gitlab?orgId=${user.organizationId}`,
    },
  });
}

const configSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("JIRA"),
    baseUrl: z.string().url(),
    email: z.string().email(),
    apiToken: z.string().min(4),
    projectKeys: z.string().optional(),
    webhookSecret: z.string().optional(),
    staleTaskHours: z.number().int().min(4).max(336).default(48),
    syncIntervalMin: z.number().int().min(5).max(1440).default(15),
  }),
  z.object({
    provider: z.literal("GITLAB"),
    baseUrl: z.string().url(),
    accessToken: z.string().min(4),
    groupPath: z.string().optional(),
    webhookSecret: z.string().optional(),
    syncIntervalMin: z.number().int().min(5).max(1440).default(15),
  }),
  z.object({
    provider: z.literal("AI_PROVIDER"),
    aiProvider: z.enum(["openai", "gemini"]),
    model: z.string().min(2).max(80),
    apiKey: z.string().min(8),
  }),
]);

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("integrations:manage");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = configSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid integration configuration" },
      { status: 400 }
    );
  }

  if (parsed.data.provider === "JIRA") {
    const projectKeys = parsed.data.projectKeys
      ? parsed.data.projectKeys
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
      : [];

    const check = await testJiraConnection({
      baseUrl: parsed.data.baseUrl,
      email: parsed.data.email,
      apiToken: parsed.data.apiToken,
      projectKeys,
    });

    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const encrypted = encryptJson({
      baseUrl: parsed.data.baseUrl,
      email: parsed.data.email,
      apiToken: parsed.data.apiToken,
      projectKeys,
    });

    await prisma.integration.upsert({
      where: {
        organizationId_provider: {
          organizationId: user.organizationId,
          provider: "JIRA",
        },
      },
      update: {
        baseUrl: parsed.data.baseUrl,
        status: "CONNECTED",
        encryptedConfig: encrypted,
        webhookSecretHash: parsed.data.webhookSecret
          ? hashWebhookSecret(parsed.data.webhookSecret)
          : undefined,
        staleTaskHours: parsed.data.staleTaskHours,
        syncIntervalMin: parsed.data.syncIntervalMin,
        lastSyncError: null,
        isDemo: false,
      },
      create: {
        organizationId: user.organizationId,
        provider: "JIRA",
        name: "Jira Cloud REST API v3",
        baseUrl: parsed.data.baseUrl,
        status: "CONNECTED",
        encryptedConfig: encrypted,
        webhookSecretHash: parsed.data.webhookSecret
          ? hashWebhookSecret(parsed.data.webhookSecret)
          : null,
        staleTaskHours: parsed.data.staleTaskHours,
        syncIntervalMin: parsed.data.syncIntervalMin,
        isDemo: false,
      },
    });

    return NextResponse.json({
      ok: true,
      message: `Connected Jira Cloud as ${check.accountName}`,
    });
  }

  if (parsed.data.provider === "GITLAB") {
    const check = await testGitLabConnection({
      baseUrl: parsed.data.baseUrl,
      accessToken: parsed.data.accessToken,
      groupPath: parsed.data.groupPath,
    });
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const encrypted = encryptJson({
      baseUrl: parsed.data.baseUrl,
      accessToken: parsed.data.accessToken,
      groupPath: parsed.data.groupPath ?? "",
    });

    await prisma.integration.upsert({
      where: {
        organizationId_provider: {
          organizationId: user.organizationId,
          provider: "GITLAB",
        },
      },
      update: {
        baseUrl: parsed.data.baseUrl,
        status: "CONNECTED",
        encryptedConfig: encrypted,
        webhookSecretHash: parsed.data.webhookSecret
          ? hashWebhookSecret(parsed.data.webhookSecret)
          : undefined,
        syncIntervalMin: parsed.data.syncIntervalMin,
        lastSyncError: null,
        isDemo: false,
      },
      create: {
        organizationId: user.organizationId,
        provider: "GITLAB",
        name: "GitLab REST API v4",
        baseUrl: parsed.data.baseUrl,
        status: "CONNECTED",
        encryptedConfig: encrypted,
        webhookSecretHash: parsed.data.webhookSecret
          ? hashWebhookSecret(parsed.data.webhookSecret)
          : null,
        syncIntervalMin: parsed.data.syncIntervalMin,
        isDemo: false,
      },
    });

    return NextResponse.json({
      ok: true,
      message: `Connected GitLab as @${check.username}`,
    });
  }

  // AI_PROVIDER
  const encrypted = encryptJson({
    provider: parsed.data.aiProvider,
    model: parsed.data.model,
    apiKey: parsed.data.apiKey,
  });

  await prisma.integration.upsert({
    where: {
      organizationId_provider: {
        organizationId: user.organizationId,
        provider: "AI_PROVIDER",
      },
    },
    update: {
      status: "CONNECTED",
      encryptedConfig: encrypted,
      lastSyncAt: new Date(),
      lastSyncError: null,
      isDemo: false,
    },
    create: {
      organizationId: user.organizationId,
      provider: "AI_PROVIDER",
      name: "AI Project Intelligence",
      status: "CONNECTED",
      encryptedConfig: encrypted,
      lastSyncAt: new Date(),
      isDemo: false,
    },
  });

  return NextResponse.json({
    ok: true,
    message: `AI Project Intelligence configured (${parsed.data.aiProvider} / ${parsed.data.model})`,
  });
}
