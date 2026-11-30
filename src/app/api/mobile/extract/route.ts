import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { extractDocuments } from "@/lib/import-documents";
import { badRequest, readJson, unauthorized } from "../_shared";

export const runtime = "nodejs";
export const maxDuration = 120;

// POST /api/mobile/extract { documentIds: string[] } → { fields }
// Reads uploaded documents without saving; the app lets the user pick values.
export async function POST(request: Request) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  const body = await readJson(request);
  const ids = Array.isArray(body?.documentIds) ? body.documentIds.filter((x): x is string => typeof x === "string") : [];
  if (ids.length === 0) return badRequest("no_documents");
  const result = await extractDocuments(user.uid, ids, { plus: true });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ fields: result.fields });
}
