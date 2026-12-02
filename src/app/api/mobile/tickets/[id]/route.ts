import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { listProperties } from "@/lib/data/portfolio";
import { deleteTicket, updateTicket } from "@/lib/data/tickets";
import { parseTicketInput } from "@/features/tickets/validate";
import { badRequest, notFound, readJson, unauthorized } from "../../_shared";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

// PATCH  /api/mobile/tickets/{id} { title?, status?, items? } → { ticket }
// DELETE /api/mobile/tickets/{id} → { ok }
export async function PATCH(request: Request, { params }: Ctx) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  const ids = new Set((await listProperties(user.uid)).map((p) => p.id));
  const input = parseTicketInput(await readJson(request), ids);
  if (!input) return badRequest("invalid_ticket");
  const ticket = await updateTicket(user.uid, (await params).id, input);
  return ticket ? NextResponse.json({ ticket }) : notFound();
}

export async function DELETE(request: Request, { params }: Ctx) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  await deleteTicket(user.uid, (await params).id);
  return NextResponse.json({ ok: true });
}
