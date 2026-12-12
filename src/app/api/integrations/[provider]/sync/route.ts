import { NextRequest, NextResponse } from "next/server";
import { IntegrationProvider } from "@/generated/prisma/enums";
import { requireApiAuth } from "@/lib/auth";
import { runIntegrationSync } from "@/lib/integrations/sync-runner";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { user, errorResponse } = await requireApiAuth("integrations:sync");
  if (errorResponse) return errorResponse;

  const { provider } = await context.params;
  const upper = provider.toUpperCase();
  if (upper !== "JIRA" && upper !== "GITLAB") {
    return NextResponse.json(
      { error: "Sync only supported for JIRA or GITLAB" },
      { status: 400 }
    );
  }

  try {
    const result = await runIntegrationSync(
      user.organizationId,
      upper as IntegrationProvider
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: 400 }
    );
  }
}
