import type { CostTax, IncomeTax, TicketItem, TicketItemType, TicketStatus } from "./types";
import { ITEM_TYPES } from "./types";

// Checks and trims ticket input from the website or the app. Unknown fields are
// dropped, numbers must be finite and in a sane range.

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
const COST_TAX: CostTax[] = ["sofort", "verteilt", "afa", "keine"];
const INCOME_TAX: IncomeTax[] = ["steuerpflichtig", "steuerfrei"];

const num = (v: unknown, min = 0, max = 100_000_000): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null;
const str = (v: unknown, max: number): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;

export function parseItem(raw: unknown, propertyIds: Set<string>): TicketItem | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const type = r.type as TicketItemType;
  if (!ITEM_TYPES.includes(type)) return null;
  const id = str(r.id, 64);
  const propertyId = str(r.propertyId, 128);
  const date = typeof r.date === "string" && YM.test(r.date) ? r.date : null;
  if (!id || !propertyId || !propertyIds.has(propertyId) || !date) return null;
  const base = { id, propertyId, date, label: str(r.label, 120) };
  const years = num(r.years, 2, 5) ?? undefined;

  switch (type) {
    case "handwerker":
    case "modernisierung": {
      const amount = num(r.amount);
      const tax = r.tax as CostTax;
      if (amount === null || !["sofort", "verteilt", "afa"].includes(tax)) return null;
      if (type === "handwerker") return { ...base, type, amount, tax: tax as Exclude<CostTax, "keine">, years };
      const newRent = num(r.newRent) ?? undefined;
      return { ...base, type, amount, tax: tax as Exclude<CostTax, "keine">, years, newRent };
    }
    case "miete": {
      const newRent = num(r.newRent);
      return newRent === null ? null : { ...base, type, newRent };
    }
    case "einmalzahlung": {
      const amount = num(r.amount);
      const direction = r.direction === "einnahme" ? "einnahme" : r.direction === "ausgabe" ? "ausgabe" : null;
      if (amount === null || !direction) return null;
      const costTax = COST_TAX.includes(r.costTax as CostTax) ? (r.costTax as CostTax) : "sofort";
      const incomeTax = INCOME_TAX.includes(r.incomeTax as IncomeTax) ? (r.incomeTax as IncomeTax) : "steuerpflichtig";
      return direction === "einnahme"
        ? { ...base, type, direction, amount, incomeTax }
        : { ...base, type, direction, amount, costTax, years };
    }
    case "sondertilgung": {
      const amount = num(r.amount);
      return amount === null ? null : { ...base, type, amount };
    }
    case "mietausfall": {
      const months = num(r.months, 1, 60);
      return months === null ? null : { ...base, type, months: Math.round(months) };
    }
    case "kosten": {
      const newNichtUmlagefaehig = num(r.newNichtUmlagefaehig) ?? undefined;
      const newRuecklagen = num(r.newRuecklagen) ?? undefined;
      if (newNichtUmlagefaehig === undefined && newRuecklagen === undefined) return null;
      return { ...base, type, newNichtUmlagefaehig, newRuecklagen };
    }
  }
  return null;
}

export type TicketInput = { title?: string; status?: TicketStatus; items?: TicketItem[] };

/** Null when something is invalid; items must belong to `propertyIds`. */
export function parseTicketInput(raw: unknown, propertyIds: Set<string>): TicketInput | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const out: TicketInput = {};
  if (r.title !== undefined) out.title = (typeof r.title === "string" ? r.title.trim() : "").slice(0, 120);
  if (r.status !== undefined) {
    if (r.status !== "entwurf" && r.status !== "gebucht") return null;
    out.status = r.status;
  }
  if (r.items !== undefined) {
    if (!Array.isArray(r.items) || r.items.length > 50) return null;
    const items = r.items.map((it) => parseItem(it, propertyIds));
    if (items.some((it) => it === null)) return null;
    out.items = items as TicketItem[];
  }
  return out;
}
