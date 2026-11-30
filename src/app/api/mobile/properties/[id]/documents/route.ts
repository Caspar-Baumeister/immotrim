import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { listDocumentsFor } from "@/lib/data/portfolio";
import { unauthorized } from "../../../_shared";

export const runtime = "nodejs";

// GET /api/mobile/properties/{id}/documents → { documents }
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  return NextResponse.json({ documents: await listDocumentsFor(user.uid, (await params).id) });
}
