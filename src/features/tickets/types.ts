// Tickets: changes to one or more properties, built from templates. A ticket is
// a draft (preview only) until it is booked; booked tickets count in every
// number and chart. The iPhone app stores the same shape (lib/domain/tickets).

/** How a cost is treated for income tax (Vermietung und Verpachtung). */
export type CostTax =
  | "sofort" // Erhaltungsaufwand, in the year it is paid
  | "verteilt" // Erhaltungsaufwand spread evenly over 2 to 5 years (§ 82b EStDV)
  | "afa" // Herstellungskosten, written off with the building (linear AfA)
  | "keine"; // not deductible

/** How an extra income is treated for income tax. */
export type IncomeTax = "steuerpflichtig" | "steuerfrei";

type Base = {
  id: string;
  propertyId: string;
  /** "YYYY-MM": when the change takes effect or the payment is made. */
  date: string;
  /** Optional note, e.g. "Heizung Therme". */
  label?: string;
};

export type TicketItem =
  | (Base & { type: "handwerker"; amount: number; tax: Exclude<CostTax, "keine">; years?: number })
  | (Base & { type: "miete"; newRent: number })
  | (Base & {
      type: "einmalzahlung";
      direction: "einnahme" | "ausgabe";
      amount: number;
      costTax?: CostTax;
      incomeTax?: IncomeTax;
      years?: number;
    })
  | (Base & { type: "sondertilgung"; amount: number })
  | (Base & {
      type: "modernisierung";
      amount: number;
      tax: Exclude<CostTax, "keine">;
      years?: number;
      /** Cold rent per month after the work, if it rises. */
      newRent?: number;
    })
  | (Base & { type: "mietausfall"; months: number })
  | (Base & { type: "kosten"; newNichtUmlagefaehig?: number; newRuecklagen?: number });

export type TicketItemType = TicketItem["type"];

export type TicketStatus = "entwurf" | "gebucht";

export type Ticket = {
  id: string;
  title: string;
  status: TicketStatus;
  items: TicketItem[];
  created_at: string;
  updated_at: string;
  booked_at: string | null;
};

export const ITEM_TYPES: TicketItemType[] = [
  "handwerker",
  "miete",
  "einmalzahlung",
  "sondertilgung",
  "modernisierung",
  "mietausfall",
  "kosten",
];

export const ITEM_LABELS: Record<TicketItemType, string> = {
  handwerker: "Handwerker",
  miete: "Mietänderung",
  einmalzahlung: "Einmalzahlung",
  sondertilgung: "Sondertilgung",
  modernisierung: "Modernisierung",
  mietausfall: "Mietausfall",
  kosten: "Kosten ändern",
};

export const ITEM_HINTS: Record<TicketItemType, string> = {
  handwerker: "Reparatur oder Instandhaltung, zum Beispiel Heizung, Dach, Malerarbeiten.",
  miete: "Neue Kaltmiete ab einem Monat, als Erhöhung oder Senkung.",
  einmalzahlung: "Einmalige Einnahme oder Ausgabe, zum Beispiel Nachzahlung oder Abfindung.",
  sondertilgung: "Einmalig mehr tilgen. Die Rate bleibt, die Restschuld sinkt schneller.",
  modernisierung: "Wertsteigernde Arbeiten, meist mit Mieterhöhung danach.",
  mietausfall: "Einige Monate keine Miete, zum Beispiel beim Mieterwechsel.",
  kosten: "Nicht umlagefähige Kosten oder Rücklage ändern sich ab einem Monat.",
};

export const COST_TAX_LABELS: Record<CostTax, string> = {
  sofort: "Sofort absetzen (Erhaltungsaufwand)",
  verteilt: "Auf 2 bis 5 Jahre verteilen (§ 82b EStDV)",
  afa: "Über die Gebäude-AfA abschreiben (Herstellungskosten)",
  keine: "Steuerlich nicht absetzbar",
};

export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
