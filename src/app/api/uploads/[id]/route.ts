import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

const UPLOAD_DIR = path.join(process.cwd(), ".uploads");

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth("collaboration:read");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const attachment = await prisma.attachment.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!attachment) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  const resolved = path.resolve(UPLOAD_DIR, attachment.storageKey);
  if (!resolved.startsWith(path.resolve(UPLOAD_DIR))) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  try {
    const fileBytes = await fs.readFile(resolved);
    return new NextResponse(fileBytes, {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Disposition": `attachment; filename="${attachment.fileName}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "File missing on disk" }, { status: 404 });
  }
}
