import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { requireApiAuth } from "@/lib/auth";

const UPLOAD_DIR = path.join(process.cwd(), ".uploads");
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireApiAuth("collaboration:write");
  if (errorResponse) return errorResponse;

  const formData = await req.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  if (file.size <= 0 || file.size > MAX_SIZE_BYTES) {
    return NextResponse.json(
      { error: "File size must be between 1 byte and 5 MB" },
      { status: 400 }
    );
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const safeOriginal = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
  const storageKey = `${crypto.randomUUID()}-${safeOriginal}`;
  const fullPath = path.join(UPLOAD_DIR, storageKey);
  const bytes = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(fullPath, bytes);

  const attachment = await prisma.attachment.create({
    data: {
      organizationId: user.organizationId,
      uploaderId: user.id,
      fileName: safeOriginal,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      storageKey,
    },
  });

  return NextResponse.json({ attachment }, { status: 201 });
}
