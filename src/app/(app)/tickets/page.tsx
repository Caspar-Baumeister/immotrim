"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Loader2, Plus } from "lucide-react";
import { TopBar } from "@/components/layout/TopBar";
import { getAllProperties } from "@/lib/property-service";
import { listTicketsAction } from "@/lib/ticket-actions";
import { ITEM_LABELS, type Ticket } from "@/features/tickets/types";
import type { Property } from "@/lib/types";

// All tickets: drafts first, then booked ones.
export default function TicketsPage() {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);

  useEffect(() => {
    Promise.all([listTicketsAction(), getAllProperties()]).then(([t, p]) => {
      setTickets(t);
      setProperties(p);
    });
  }, []);

  const nameOf = (id: string) => properties.find((p) => p.id === id)?.name ?? "Gelöschte Immobilie";
  const sorted = [...(tickets ?? [])].sort((a, b) =>
    a.status === b.status ? b.updated_at.localeCompare(a.updated_at) : a.status === "entwurf" ? -1 : 1,
  );

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar title="Tickets" />
      <div className="flex-1 p-4 sm:p-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold text-[var(--ink)]">Tickets</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Handwerker, Mietänderung, Sondertilgung und mehr. Sieh vorher, was sich ändert, und buche es dann.
              </p>
            </div>
            <Link
              href="/tickets/neu"
              className="inline-flex items-center gap-2 rounded-lg bg-[#6c5ce7] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#7b6cf0]"
            >
              <Plus className="h-4 w-4" /> Neues Ticket
            </Link>
          </div>

          {tickets === null ? (
            <div className="flex justify-center py-20">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--violet)]" />
            </div>
          ) : sorted.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
              <ClipboardList className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm font-medium text-[var(--ink)]">Noch keine Tickets</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Lege ein Ticket an, zum Beispiel für eine Handwerkerrechnung oder eine Mieterhöhung, und sieh, wie sich
                deine Zahlen ändern.
              </p>
            </div>
          ) : (
            sorted.map((t) => {
              const places = [...new Set(t.items.map((it) => nameOf(it.propertyId)))];
              const kinds = [...new Set(t.items.map((it) => ITEM_LABELS[it.type]))];
              return (
                <Link
                  key={t.id}
                  href={`/tickets/${t.id}`}
                  className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-[#6c5ce7]/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-[var(--ink)]">{t.title}</p>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        t.status === "gebucht" ? "bg-emerald-500/15 text-emerald-400" : "bg-foreground/[0.08] text-muted-foreground"
                      }`}
                    >
                      {t.status === "gebucht" ? "Gebucht" : "Entwurf"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{kinds.join(", ")}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{places.join(", ")}</p>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
