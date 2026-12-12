import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { runIntegrationSync } from "@/lib/integrations/sync-runner";
import { evaluateOrganizationAlerts } from "@/lib/notifications";

export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-cron-secret") || "";
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized cron call" }, { status: 401 });
  }

  const connected = await prisma.integration.findMany({
    where: {
      status: "CONNECTED",
      provider: { in: ["JIRA", "GITLAB"] },
    },
  });

  const results = [];
  for (const int of connected) {
    try {
      const r = await runIntegrationSync(int.organizationId, int.provider);
      results.push({ id: int.id, provider: int.provider, ...r });
    } catch (err) {
      results.push({
        id: int.id,
        provider: int.provider,
        ok: false,
        error: err instanceof Error ? err.message : "Sync error",
      });
    }
  }

  const orgs = await prisma.organization.findMany({ select: { id: true } });
  for (const o of orgs) {
    await evaluateOrganizationAlerts(o.id);
  }

  return NextResponse.json({ synced: results.length, results });
}
