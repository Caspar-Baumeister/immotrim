import "server-only";
import { randomUUID } from "node:crypto";
import { userRef } from "@/lib/data/users";
import type { Ticket, TicketItem } from "@/features/tickets/types";
import type { TicketInput } from "@/features/tickets/validate";

// users/{uid}/tickets/{id}. Used by the website's server actions and the app's
// /api/mobile/tickets routes.

const col = (uid: string) => userRef(uid).collection("tickets");

// JSON round trip drops undefined fields (Firestore rejects them nested).
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function toTicket(id: string, d: FirebaseFirestore.DocumentData): Ticket {
  return {
    id,
    title: d.title ?? "",
    status: d.status === "gebucht" ? "gebucht" : "entwurf",
    items: (d.items ?? []) as TicketItem[],
    created_at: d.created_at,
    updated_at: d.updated_at,
    booked_at: d.booked_at ?? null,
  };
}

export async function listTickets(uid: string): Promise<Ticket[]> {
  const q = await col(uid).orderBy("created_at", "desc").get();
  return q.docs.map((d) => toTicket(d.id, d.data()));
}

/** Items of all booked tickets, for the numbers and charts. */
export async function bookedItems(uid: string): Promise<TicketItem[]> {
  const q = await col(uid).where("status", "==", "gebucht").get();
  return q.docs.flatMap((d) => (d.get("items") ?? []) as TicketItem[]);
}

export async function getTicket(uid: string, id: string): Promise<Ticket | null> {
  const snap = await col(uid).doc(id).get();
  return snap.exists ? toTicket(snap.id, snap.data()!) : null;
}

export async function createTicket(uid: string, input: TicketInput): Promise<Ticket> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const status = input.status ?? "entwurf";
  const data = {
    title: input.title || "Neues Ticket",
    status,
    items: plain(input.items ?? []),
    created_at: now,
    updated_at: now,
    booked_at: status === "gebucht" ? now : null,
  };
  await col(uid).doc(id).set(data);
  return toTicket(id, data);
}

export async function updateTicket(uid: string, id: string, input: TicketInput): Promise<Ticket | null> {
  const ref = col(uid).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: now };
  if (input.title !== undefined) patch.title = input.title || "Neues Ticket";
  if (input.items !== undefined) patch.items = plain(input.items);
  if (input.status !== undefined) {
    patch.status = input.status;
    patch.booked_at = input.status === "gebucht" ? (snap.get("booked_at") ?? now) : null;
  }
  await ref.update(patch);
  return toTicket(id, { ...snap.data(), ...patch });
}

export async function deleteTicket(uid: string, id: string): Promise<void> {
  await col(uid).doc(id).delete();
}

/** Removes a deleted property's items from every ticket. */
export async function dropPropertyFromTickets(uid: string, propertyId: string): Promise<void> {
  const q = await col(uid).get();
  await Promise.all(
    q.docs.map(async (d) => {
      const items = (d.get("items") ?? []) as TicketItem[];
      const kept = items.filter((it) => it.propertyId !== propertyId);
      if (kept.length !== items.length) await d.ref.update({ items: kept, updated_at: new Date().toISOString() });
    }),
  );
}
