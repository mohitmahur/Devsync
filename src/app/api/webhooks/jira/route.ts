import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyWebhookSecret } from "@/lib/crypto";
import { mapJiraPriority, mapJiraStatus } from "@/lib/integrations/jira";
import { recomputeProjectHealth } from "@/lib/health";

export async function POST(req: NextRequest) {
  const orgId = req.nextUrl.searchParams.get("orgId");
  if (!orgId) {
    return NextResponse.json({ error: "Missing orgId" }, { status: 400 });
  }

  const integration = await prisma.integration.findUnique({
    where: { organizationId_provider: { organizationId: orgId, provider: "JIRA" } },
  });
  if (!integration || integration.status === "DISCONNECTED") {
    return NextResponse.json(
      { error: "Jira integration not active for this organization" },
      { status: 404 }
    );
  }

  if (integration.webhookSecretHash) {
    const provided =
      req.headers.get("x-hub-signature") ||
      req.headers.get("x-jira-webhook-secret");
    if (!verifyWebhookSecret(provided, integration.webhookSecretHash)) {
      return NextResponse.json({ error: "Invalid webhook secret" }, { status: 401 });
    }
  }

  const payload = (await req.json()) as {
    webhookEvent?: string;
    issue?: {
      key?: string;
      fields?: {
        summary?: string;
        status?: { name?: string };
        priority?: { name?: string };
        project?: { key?: string };
      };
    };
  };

  const issueKey = payload.issue?.key;
  if (!issueKey) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const existing = await prisma.jiraIssue.findUnique({
    where: { organizationId_key: { organizationId: orgId, key: issueKey } },
  });
  if (existing) {
    await prisma.jiraIssue.update({
      where: { id: existing.id },
      data: {
        ...(payload.issue?.fields?.summary
          ? { title: payload.issue.fields.summary }
          : {}),
        ...(payload.issue?.fields?.status?.name
          ? { status: mapJiraStatus(payload.issue.fields.status.name) }
          : {}),
        ...(payload.issue?.fields?.priority?.name
          ? { priority: mapJiraPriority(payload.issue.fields.priority.name) }
          : {}),
        lastActivityAt: new Date(),
        syncedAt: new Date(),
      },
    });
    await recomputeProjectHealth(existing.projectId);
  }

  await prisma.integration.update({
    where: { id: integration.id },
    data: { lastSyncAt: new Date() },
  });

  return NextResponse.json({ ok: true, issueKey });
}
