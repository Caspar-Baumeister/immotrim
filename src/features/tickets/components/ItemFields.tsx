"use client";

import { Trash2 } from "lucide-react";
import type { Property } from "@/lib/types";
import {
  COST_TAX_LABELS,
  ITEM_HINTS,
  ITEM_LABELS,
  type CostTax,
  type TicketItem,
} from "@/features/tickets/types";

export const FIELD =
  "w-full rounded-lg bg-card border border-border px-3 py-2 text-sm text-foreground outline-none focus:border-[#6c5ce7]/60";

function Label({ children }: { children: React.ReactNode }) {
  return <span className="mb-1 block text-xs text-muted-foreground">{children}</span>;
}

function Euro({
  label,
  value,
  onChange,
  suffix = "€",
}: {
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  suffix?: string;
}) {
  return (
    <label className="block">
      <Label>{label}</Label>
      <div className="relative">
        <input
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          className={`${FIELD} pr-10 tabular-nums`}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
          {suffix}
        </span>
      </div>
    </label>
  );
}

function CostTaxSelect({
  value,
  years,
  allowNone,
  onChange,
}: {
  value: CostTax;
  years: number | undefined;
  allowNone?: boolean;
  onChange: (tax: CostTax, years?: number) => void;
}) {
  const options: CostTax[] = allowNone ? ["sofort", "verteilt", "afa", "keine"] : ["sofort", "verteilt", "afa"];
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
      <label className="block">
        <Label>Steuerlich</Label>
        <select className={FIELD} value={value} onChange={(e) => onChange(e.target.value as CostTax, years)}>
          {options.map((o) => (
            <option key={o} value={o}>
              {COST_TAX_LABELS[o]}
            </option>
          ))}
        </select>
      </label>
      {value === "verteilt" && (
        <label className="block">
          <Label>Jahre</Label>
          <select className={FIELD} value={years ?? 3} onChange={(e) => onChange(value, Number(e.target.value))}>
            {[2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/** One item of a ticket: property, month, and the fields of its template. */
export function ItemFields({
  item,
  properties,
  onChange,
  onRemove,
}: {
  item: TicketItem;
  properties: Property[];
  onChange: (next: TicketItem) => void;
  onRemove: () => void;
}) {
  const set = (patch: Partial<TicketItem>) => onChange({ ...item, ...patch } as TicketItem);

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[var(--ink)]">{ITEM_LABELS[item.type]}</p>
          <p className="text-xs text-muted-foreground">{ITEM_HINTS[item.type]}</p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Position entfernen"
          className="rounded-md p-1.5 text-muted-foreground hover:bg-foreground/5 hover:text-red-400"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <Label>Immobilie</Label>
          <select className={FIELD} value={item.propertyId} onChange={(e) => set({ propertyId: e.target.value })}>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <Label>{item.type === "miete" || item.type === "kosten" ? "Ab Monat" : "Monat"}</Label>
          <input type="month" className={FIELD} value={item.date} onChange={(e) => e.target.value && set({ date: e.target.value })} />
        </label>

        {(item.type === "handwerker" || item.type === "modernisierung") && (
          <>
            <Euro label="Kosten brutto" value={item.amount || undefined} onChange={(v) => set({ amount: v ?? 0 })} />
            <label className="block">
              <Label>Notiz</Label>
              <input className={FIELD} value={item.label ?? ""} placeholder="zum Beispiel Heizung" onChange={(e) => set({ label: e.target.value })} />
            </label>
            <div className="sm:col-span-2">
              <CostTaxSelect
                value={item.tax}
                years={item.years}
                onChange={(tax, years) => set({ tax: tax as Exclude<CostTax, "keine">, years })}
              />
            </div>
            {item.type === "modernisierung" && (
              <Euro
                label="Kaltmiete danach pro Monat (leer lassen, wenn gleich)"
                value={item.newRent}
                onChange={(v) => set({ newRent: v })}
              />
            )}
          </>
        )}

        {item.type === "miete" && (
          <Euro label="Neue Kaltmiete pro Monat" value={item.newRent} onChange={(v) => set({ newRent: v ?? 0 })} />
        )}

        {item.type === "einmalzahlung" && (
          <>
            <label className="block">
              <Label>Art</Label>
              <select
                className={FIELD}
                value={item.direction}
                onChange={(e) => set({ direction: e.target.value as "einnahme" | "ausgabe" })}
              >
                <option value="ausgabe">Ausgabe</option>
                <option value="einnahme">Einnahme</option>
              </select>
            </label>
            <Euro label="Betrag" value={item.amount || undefined} onChange={(v) => set({ amount: v ?? 0 })} />
            <label className="block sm:col-span-2">
              <Label>Notiz</Label>
              <input className={FIELD} value={item.label ?? ""} placeholder="zum Beispiel Nebenkostennachzahlung" onChange={(e) => set({ label: e.target.value })} />
            </label>
            <div className="sm:col-span-2">
              {item.direction === "ausgabe" ? (
                <CostTaxSelect
                  value={item.costTax ?? "sofort"}
                  years={item.years}
                  allowNone
                  onChange={(costTax, years) => set({ costTax, years })}
                />
              ) : (
                <label className="block">
                  <Label>Steuerlich</Label>
                  <select
                    className={FIELD}
                    value={item.incomeTax ?? "steuerpflichtig"}
                    onChange={(e) => set({ incomeTax: e.target.value as "steuerpflichtig" | "steuerfrei" })}
                  >
                    <option value="steuerpflichtig">Steuerpflichtige Einnahme aus Vermietung</option>
                    <option value="steuerfrei">Nicht steuerpflichtig</option>
                  </select>
                </label>
              )}
            </div>
          </>
        )}

        {item.type === "sondertilgung" && (
          <Euro label="Betrag" value={item.amount || undefined} onChange={(v) => set({ amount: v ?? 0 })} />
        )}

        {item.type === "mietausfall" && (
          <Euro label="Monate ohne Miete" suffix="Mon." value={item.months} onChange={(v) => set({ months: Math.max(1, Math.round(v ?? 1)) })} />
        )}

        {item.type === "kosten" && (
          <>
            <Euro
              label="Nicht umlagefähige Kosten pro Monat"
              value={item.newNichtUmlagefaehig}
              onChange={(v) => set({ newNichtUmlagefaehig: v })}
            />
            <Euro label="Rücklage pro Monat" value={item.newRuecklagen} onChange={(v) => set({ newRuecklagen: v })} />
          </>
        )}
      </div>
    </div>
  );
}
