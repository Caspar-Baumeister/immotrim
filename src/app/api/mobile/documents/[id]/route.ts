import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { adminBucket } from "@/lib/firebase/admin";
import { deleteDocumentFor, getDocumentFor } from "@/lib/data/portfolio";
import { notFound, unauthorized } from "../../_shared";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

// GET    /api/mobile/documents/{id} → the file
// DELETE /api/mobile/documents/{id} → { ok }
export async function GET(request: Request, { params }: Ctx) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  const doc = await getDocumentFor(user.uid, (await params).id);
  if (!doc) return notFound();
  const file = adminBucket().file(doc.file_path);
  const [exists] = await file.exists();
  if (!exists) return notFound();
  const [buffer] = await file.download();
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": doc.mime_type || "application/octet-stream",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.file_name || "dokument")}`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  await deleteDocumentFor(user.uid, (await params).id);
  return NextResponse.json({ ok: true });
}
