"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { TopBar } from "@/components/layout/TopBar";
import { getAllProperties } from "@/lib/property-service";
import { deleteTicketAction, listTicketsAction, saveTicketAction } from "@/lib/ticket-actions";
import { ItemFields, FIELD } from "@/features/tickets/components/ItemFields";
import { ImpactPanel } from "@/features/tickets/components/ImpactPanel";
import { effectiveInputs } from "@/features/tickets/engine";
import {
  ITEM_HINTS,
  ITEM_LABELS,
  ITEM_TYPES,
  currentMonth,
  type Ticket,
  type TicketItem,
  type TicketItemType,
} from "@/features/tickets/types";
import type { Property } from "@/lib/types";

function newItem(type: TicketItemType, property: Property, booked: TicketItem[]): TicketItem {
  const base = { id: crypto.randomUUID(), propertyId: property.id, date: currentMonth() };
  const now = effectiveInputs(property.inputs, booked.filter((it) => it.propertyId === property.id));
  switch (type) {
    case "handwerker":
      return { ...base, type, amount: 0, tax: "sofort" };
    case "miete":
      return { ...base, type, newRent: now.kaltmiete };
    case "einmalzahlung":
      return { ...base, type, direction: "ausgabe", amount: 0, costTax: "sofort" };
    case "sondertilgung":
      return { ...base, type, amount: 0 };
    case "modernisierung":
      return { ...base, type, amount: 0, tax: "afa" };
    case "mietausfall":
      return { ...base, type, months: 1 };
    case "kosten":
      return { ...base, type, newNichtUmlagefaehig: now.nichtUmlagefaehig, newRuecklagen: now.ruecklagen };
  }
}

function missing(item: TicketItem): boolean {
  if ("amount" in item && !(item.amount > 0)) return true;
  if (item.type === "miete" && !(item.newRent >= 0)) return true;
  return false;
}

// One ticket: templates on the left, before and after on the right.
export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: routeId } = use(params);
  const router = useRouter();
  const [properties, setProperties] = useState<Property[] | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [id, setId] = useState<string | null>(routeId === "neu" ? null : routeId);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<"entwurf" | "gebucht">("entwurf");
  const [items, setItems] = useState<TicketItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getAllProperties(), listTicketsAction()]).then(([props, list]) => {
      setProperties(props);
      setTickets(list);
      const t = list.find((x) => x.id === routeId);
      if (t) {
        setTitle(t.title);
        setStatus(t.status);
        setItems(t.items);
      }
    });
  }, [routeId]);

  // Booked items of every other ticket: the "before" of this one.
  const otherBooked = useMemo(
    () => tickets.filter((t) => t.status === "gebucht" && t.id !== id).flatMap((t) => t.items),
    [tickets, id],
  );
  const portfolio = useMemo(
    () =>
      (properties ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        address: p.address,
        inputs: p.inputs,
        items: otherBooked.filter((it) => it.propertyId === p.id),
      })),
    [properties, otherBooked],
  );

  const add = (type: TicketItemType) => {
    if (!properties?.length) return;
    const last = items[items.length - 1];
    const property = properties.find((p) => p.id === last?.propertyId) ?? properties[0];
    setItems((prev) => [...prev, newItem(type, property, otherBooked)]);
    if (!title) setTitle(ITEM_LABELS[type]);
  };

  const save = async (nextStatus: "entwurf" | "gebucht") => {
    setError(null);
    setNotice(null);
    if (items.length === 0) {
      setError("Füge mindestens eine Vorlage hinzu.");
      return;
    }
    if (items.some(missing)) {
      setError("Bitte trage bei jeder Position einen Betrag ein.");
      return;
    }
    setSaving(true);
    try {
      const res = await saveTicketAction(id, { title, status: nextStatus, items });
      if (!res.ok) {
        setError("Das Ticket konnte nicht gespeichert werden. Prüfe die Angaben.");
        return;
      }
      setId(res.ticket.id);
      setStatus(res.ticket.status);
      setTickets((prev) => [res.ticket, ...prev.filter((t) => t.id !== res.ticket.id)]);
      setNotice(
        nextStatus === "gebucht"
          ? "Gebucht. Das Ticket zählt jetzt in allen Zahlen und Grafiken."
          : status === "gebucht"
            ? "Buchung zurückgenommen. Das Ticket ist wieder ein Entwurf."
            : "Entwurf gespeichert.",
      );
      if (routeId === "neu") router.replace(`/tickets/${res.ticket.id}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!id || !confirm("Ticket löschen? Das lässt sich nicht rückgängig machen.")) return;
    await deleteTicketAction(id);
    router.push("/tickets");
  };

  if (!properties) {
    return (
      <div className="flex min-h-screen flex-col">
        <TopBar title="Ticket" />
        <div className="flex justify-center py-24">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--violet)]" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar title="Ticket" />
      <div className="flex-1 p-4 sm:p-6">
        <div className="mx-auto max-w-6xl">
          <Link href="/tickets" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Alle Tickets
          </Link>

          {properties.length === 0 ? (
            <p className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
              Lege zuerst eine Immobilie an, dann kannst du Tickets für sie erstellen.
            </p>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-start">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    className={`${FIELD} flex-1 text-base font-semibold`}
                    placeholder="Titel, zum Beispiel Heizung tauschen"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      status === "gebucht" ? "bg-emerald-500/15 text-emerald-400" : "bg-foreground/[0.08] text-muted-foreground"
                    }`}
                  >
                    {status === "gebucht" ? "Gebucht" : "Entwurf"}
                  </span>
                </div>

                {items.map((it, k) => (
                  <ItemFields
                    key={it.id}
                    item={it}
                    properties={properties}
                    onChange={(next) => setItems((prev) => prev.map((x, j) => (j === k ? next : x)))}
                    onRemove={() => setItems((prev) => prev.filter((_, j) => j !== k))}
                  />
                ))}

                <div>
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    {items.length ? "Weitere Position hinzufügen" : "Vorlage wählen"}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {ITEM_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => add(type)}
                        className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-[#6c5ce7]/50"
                      >
                        <Plus className="mt-0.5 h-4 w-4 shrink-0 text-[var(--violet)]" />
                        <span>
                          <span className="block text-sm font-medium text-[var(--ink)]">{ITEM_LABELS[type]}</span>
                          <span className="block text-xs leading-snug text-muted-foreground">{ITEM_HINTS[type]}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-4 lg:sticky lg:top-20">
                <ImpactPanel properties={portfolio} draft={items} />

                {error && <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</p>}
                {notice && (
                  <p className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {status === "entwurf" ? (
                    <>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => save("gebucht")}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#6c5ce7] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7b6cf0] disabled:opacity-60"
                      >
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                        Buchen
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => save("entwurf")}
                        className="flex-1 rounded-lg bg-foreground/10 px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-foreground/15 disabled:opacity-60"
                      >
                        Als Entwurf speichern
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => save("gebucht")}
                        className="flex-1 rounded-lg bg-[#6c5ce7] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7b6cf0] disabled:opacity-60"
                      >
                        Änderungen speichern
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => save("entwurf")}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-foreground/10 px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-foreground/15 disabled:opacity-60"
                      >
                        <RotateCcw className="h-4 w-4" /> Buchung zurücknehmen
                      </button>
                    </>
                  )}
                  {id && (
                    <button
                      type="button"
                      onClick={remove}
                      aria-label="Ticket löschen"
                      className="rounded-lg px-3 py-2.5 text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Ein Entwurf ist nur eine Vorschau. Gebuchte Tickets fließen in Übersicht, Grafiken und Bankenübersicht ein.
                  Die Steuerwirkung ist eine Schätzung mit deinem Grenzsteuersatz und ersetzt keine Steuerberatung.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
