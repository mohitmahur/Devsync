import { IntegrationProvider } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { syncJiraForOrganization } from "@/lib/integrations/jira";
import { syncGitLabForOrganization } from "@/lib/integrations/gitlab";
import { recomputeOrganizationHealth } from "@/lib/health";
import { evaluateOrganizationAlerts } from "@/lib/notifications";

export async function runIntegrationSync(
  organizationId: string,
  provider: IntegrationProvider
) {
  const integration = await prisma.integration.findUnique({
    where: { organizationId_provider: { organizationId, provider } },
  });

  if (!integration) {
    throw new Error(`${provider} integration not found.`);
  }

  if (integration.isDemo && integration.status === "DISCONNECTED") {
    throw new Error(
      `${provider} is currently in demo/disconnected mode. Connect real credentials first to run an API sync.`
    );
  }

  await prisma.integration.update({
    where: { id: integration.id },
    data: { status: "SYNCING", lastSyncError: null },
  });

  const log = await prisma.integrationSyncLog.create({
    data: {
      integrationId: integration.id,
      status: "RUNNING",
      message: `Starting ${provider} sync...`,
    },
  });

  try {
    let result: { itemsSynced: number; message: string };
    if (provider === "JIRA") {
      result = await syncJiraForOrganization(organizationId);
    } else if (provider === "GITLAB") {
      result = await syncGitLabForOrganization(organizationId);
    } else {
      throw new Error(`Sync not applicable for provider ${provider}`);
    }

    await prisma.integration.update({
      where: { id: integration.id },
      data: {
        status: "CONNECTED",
        lastSyncAt: new Date(),
        lastSyncError: null,
        isDemo: false,
      },
    });

    await prisma.integrationSyncLog.update({
      where: { id: log.id },
      data: {
        status: "SUCCESS",
        itemsSynced: result.itemsSynced,
        message: result.message,
        finishedAt: new Date(),
      },
    });

    await recomputeOrganizationHealth(organizationId);
    await evaluateOrganizationAlerts(organizationId);

    return { ok: true, ...result };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Integration sync failed";

    await prisma.integration.update({
      where: { id: integration.id },
      data: {
        status: "SYNC_FAILED",
        lastSyncError: errorMessage,
      },
    });

    await prisma.integrationSyncLog.update({
      where: { id: log.id },
      data: {
        status: "FAILED",
        itemsSynced: 0,
        message: errorMessage,
        finishedAt: new Date(),
      },
    });

    throw err;
  }
}
