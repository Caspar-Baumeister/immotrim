import { NextResponse } from "next/server";
import { getBearerUser } from "@/lib/firebase/bearer";
import { listProperties } from "@/lib/data/portfolio";
import { createTicket, listTickets } from "@/lib/data/tickets";
import { parseTicketInput } from "@/features/tickets/validate";
import { badRequest, readJson, unauthorized } from "../_shared";

export const runtime = "nodejs";

// GET  /api/mobile/tickets → { tickets }
// POST /api/mobile/tickets { title, status?, items } → { ticket }
export async function GET(request: Request) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  return NextResponse.json({ tickets: await listTickets(user.uid) });
}

export async function POST(request: Request) {
  const user = await getBearerUser(request);
  if (!user) return unauthorized();
  const ids = new Set((await listProperties(user.uid)).map((p) => p.id));
  const input = parseTicketInput(await readJson(request), ids);
  if (!input) return badRequest("invalid_ticket");
  return NextResponse.json({ ticket: await createTicket(user.uid, input) });
}
