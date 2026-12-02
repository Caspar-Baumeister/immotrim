"use server";

import { verifySession } from "@/lib/dal";
import { listProperties } from "@/lib/data/portfolio";
import * as data from "@/lib/data/tickets";
import { parseTicketInput } from "@/features/tickets/validate";
import type { Ticket, TicketItem } from "@/features/tickets/types";

// Server actions for the website's ticket pages (session checked on every call).

export async function listTicketsAction(): Promise<Ticket[]> {
  const { uid } = await verifySession();
  return data.listTickets(uid);
}

export async function bookedItemsAction(): Promise<TicketItem[]> {
  const { uid } = await verifySession();
  return data.bookedItems(uid);
}

export async function getTicketAction(id: string): Promise<Ticket | null> {
  const { uid } = await verifySession();
  return data.getTicket(uid, id);
}

export async function saveTicketAction(
  id: string | null,
  raw: { title: string; status: "entwurf" | "gebucht"; items: TicketItem[] },
): Promise<{ ok: true; ticket: Ticket } | { ok: false; error: string }> {
  const { uid } = await verifySession();
  const ids = new Set((await listProperties(uid)).map((p) => p.id));
  const input = parseTicketInput(raw, ids);
  if (!input) return { ok: false, error: "invalid_ticket" };
  const ticket = id ? await data.updateTicket(uid, id, input) : await data.createTicket(uid, input);
  return ticket ? { ok: true, ticket } : { ok: false, error: "not_found" };
}

export async function deleteTicketAction(id: string): Promise<void> {
  const { uid } = await verifySession();
  await data.deleteTicket(uid, id);
}
