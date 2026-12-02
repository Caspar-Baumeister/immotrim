import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { deletePropertyFor, updatePropertyFor } from "@/lib/data/portfolio";
import { badRequest, notFound, parsePropertyBody, readJson, unauthorized } from "../../_shared";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

// PATCH  /api/mobile/properties/{id} { name, address, inputs } → { property }
// DELETE /api/mobile/properties/{id} → { ok } (documents and files go with it)
export async function PATCH(request: Request, { params }: Ctx) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  const input = parsePropertyBody(await readJson(request));
  if (!input) return badRequest("invalid_property");
  const property = await updatePropertyFor(user.uid, (await params).id, input);
  return property ? NextResponse.json({ property }) : notFound();
}

export async function DELETE(request: Request, { params }: Ctx) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  await deletePropertyFor(user.uid, (await params).id);
  return NextResponse.json({ ok: true });
}
