import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAuth } from "@/lib/auth";
import {
  gatherRealAiContext,
  getAiConfiguration,
  queryAiAssistant,
} from "@/lib/ai";

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("ai:query");
  if (errorResponse) return errorResponse;

  const projectId = req.nextUrl.searchParams.get("projectId") || null;
  const [config, context] = await Promise.all([
    getAiConfiguration(user.organizationId),
    gatherRealAiContext(user.organizationId, projectId),
  ]);

  return NextResponse.json({
    configured: config.configured,
    provider: config.provider,
    model: config.model,
    context,
  });
}

const askSchema = z.object({
  question: z.string().min(2).max(1500),
  projectId: z.string().nullable().optional(),
});

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("ai:query");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = askSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid question" }, { status: 400 });
  }

  const result = await queryAiAssistant(
    user.organizationId,
    parsed.data.question,
    parsed.data.projectId ?? null
  );

  return NextResponse.json(result);
}
