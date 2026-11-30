import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { getPropertyFor, registerDocumentFor } from "@/lib/data/portfolio";
import { badRequest, notFound, readJson, unauthorized } from "../_shared";

export const runtime = "nodejs";

// POST /api/mobile/documents { id, fileName, filePath, mimeType, size, propertyId? } → { document }
// The app uploads the file straight to Storage (users/{uid}/documents/{id}/…)
// and then records it here.
export async function POST(request: Request) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  const body = await readJson(request);
  if (!body) return badRequest();
  const { id, fileName, filePath, mimeType, size, propertyId } = body;
  if (typeof id !== "string" || typeof fileName !== "string" || typeof filePath !== "string" || typeof size !== "number") {
    return badRequest();
  }
  if (typeof propertyId === "string" && !(await getPropertyFor(user.uid, propertyId))) return notFound();
  try {
    const document = await registerDocumentFor(user.uid, {
      id,
      fileName,
      filePath,
      mimeType: typeof mimeType === "string" ? mimeType : null,
      size,
      propertyId: typeof propertyId === "string" ? propertyId : null,
    });
    return NextResponse.json({ document });
  } catch (e) {
    const code = e instanceof Error ? e.message : "failed";
    return NextResponse.json({ error: code }, { status: code === "missing_file" ? 404 : 400 });
  }
}
