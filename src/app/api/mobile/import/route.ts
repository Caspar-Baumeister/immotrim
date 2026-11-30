import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { importDocuments } from "@/lib/import-documents";
import { badRequest, readJson, unauthorized } from "../_shared";

export const runtime = "nodejs";
export const maxDuration = 120;

// POST /api/mobile/import { documentIds: string[], propertyId?: string }
// → { property, created, applied, fields }
// Reads the uploaded documents and creates a property from them, or fills the
// given property. The app is free for now: it gets the Plus reading quota.
export async function POST(request: Request) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  const body = await readJson(request);
  const ids = Array.isArray(body?.documentIds) ? body.documentIds.filter((x): x is string => typeof x === "string") : [];
  if (ids.length === 0) return badRequest("no_documents");
  const propertyId = typeof body?.propertyId === "string" ? body.propertyId : null;
  const result = await importDocuments(user.uid, ids, propertyId, { plus: true });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const { property, created, applied, fields } = result;
  return NextResponse.json({ property, created, applied, fields });
}
