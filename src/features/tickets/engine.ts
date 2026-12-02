import type { PropertyInputs } from "@/lib/types";
import type { MortgageMetrics } from "@/features/mortgage/calculations";
import type { TicketItem } from "./types";

// What ticket items change in a property, calendar year by calendar year. The
// portfolio projection (features/portfolio/chart-calculations.ts) adds these
// deltas to its rows, so booked tickets show up in every chart, and the impact
// view compares the projection with and without a draft. Mirrored in the app
// (lib/domain/tickets.dart): keep both in sync.
//
// Simplifications, said in the UI too:
//   • Rent deltas grow with the property's expected rent growth like the rent.
//   • A Sondertilgung keeps the rate: the saved interest becomes extra
//     principal, so the reduction grows by the interest rate each year until
//     the loan is gone; after that the rate is no longer paid.
//   • Tax is the marginal-rate effect of the change, not a full tax return.

export const DEFAULT_TAX_RATE = 35;

export type YearDelta = {
  /** Pre-tax cash flow change, € in that year. */
  cash: number;
  /** Change of the taxable rental result, € (positive = more tax). */
  taxable: number;
  /** Change of the loan balance at year end, € (negative = less debt). */
  debt: number;
  /** Change of principal paid in that year, € (wealth build-up). */
  principal: number;
  /** Change of the cold rent received, €. */
  coldRent: number;
};

const empty = (): YearDelta => ({ cash: 0, taxable: 0, debt: 0, principal: 0, coldRent: 0 });

export function parseYm(ym: string): { y: number; m: number } {
  const [y, m] = ym.split("-").map((v) => parseInt(v, 10));
  return { y: y || new Date().getFullYear(), m: Math.min(12, Math.max(1, m || 1)) };
}

/** Months of [year] from the start month on (0 before, 12 after the first year). */
function monthsFrom(year: number, y0: number, m0: number): number {
  if (year < y0) return 0;
  if (year === y0) return 13 - m0;
  return 12;
}

export function taxRateOf(inputs: PropertyInputs): number {
  return inputs.tax?.steuersatz ?? DEFAULT_TAX_RATE;
}

function afaRateOf(inputs: PropertyInputs): number {
  return (inputs.tax?.afaPct ?? 2) / 100;
}

function spreadYears(years: number | undefined): number {
  return Math.min(5, Math.max(2, Math.round(years ?? 3)));
}

/**
 * Deltas of one property's items for every calendar year in [fromYear, toYear].
 * `currentYear` anchors rent growth, like the projection.
 */
export function itemDeltas(
  inputs: PropertyInputs,
  mortgage: MortgageMetrics,
  items: TicketItem[],
  fromYear: number,
  toYear: number,
  currentYear: number = new Date().getFullYear(),
): Map<number, YearDelta> {
  const out = new Map<number, YearDelta>();
  for (let y = fromYear; y <= toYear; y++) out.set(y, empty());
  const at = (y: number) => out.get(y);
  const growth = (y: number) => Math.pow(1 + (inputs.mietentwicklung ?? 0) / 100, Math.max(0, y - currentYear));
  const vacancy = inputs.leerstand / 100;

  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));

  // Rent and cost levels change step by step, each step relative to the last.
  let rentLevel = inputs.kaltmiete;
  let nichtLevel = inputs.nichtUmlagefaehig;
  let ruecklagenLevel = inputs.ruecklagen;

  const costTax = (amount: number, tax: string | undefined, years: number | undefined, y0: number, m0: number) => {
    if (tax === "sofort") {
      const d = at(y0);
      if (d) d.taxable -= amount;
    } else if (tax === "verteilt") {
      const n = spreadYears(years);
      for (let k = 0; k < n; k++) {
        const d = at(y0 + k);
        if (d) d.taxable -= amount / n;
      }
    } else if (tax === "afa") {
      const yearly = amount * afaRateOf(inputs);
      let left = amount;
      for (let y = y0; y <= toYear && left > 0; y++) {
        const part = Math.min(left, y === y0 ? (yearly * (13 - m0)) / 12 : yearly);
        left -= part;
        const d = at(y);
        if (d) d.taxable -= part;
      }
    }
  };

  const rentStep = (newRent: number, y0: number, m0: number) => {
    const delta = newRent - rentLevel;
    rentLevel = newRent;
    for (let y = Math.max(y0, fromYear); y <= toYear; y++) {
      const d = at(y)!;
      const cold = delta * monthsFrom(y, y0, m0) * growth(y);
      const net = cold * (1 - vacancy);
      d.coldRent += cold;
      d.cash += net;
      d.taxable += net;
    }
  };

  for (const item of sorted) {
    const { y: y0, m: m0 } = parseYm(item.date);
    switch (item.type) {
      case "miete":
        rentStep(item.newRent, y0, m0);
        break;
      case "handwerker":
      case "modernisierung": {
        const d = at(y0);
        if (d) d.cash -= item.amount;
        costTax(item.amount, item.tax, item.years, y0, m0);
        if (item.type === "modernisierung" && item.newRent != null && item.newRent > 0) {
          rentStep(item.newRent, y0, m0);
        }
        break;
      }
      case "einmalzahlung": {
        const d = at(y0);
        if (item.direction === "einnahme") {
          if (d) {
            d.cash += item.amount;
            if (item.incomeTax !== "steuerfrei") d.taxable += item.amount;
          }
        } else {
          if (d) d.cash -= item.amount;
          costTax(item.amount, item.costTax ?? "sofort", item.years, y0, m0);
        }
        break;
      }
      case "mietausfall": {
        // Lost rent month by month from the start month.
        let left = Math.max(0, Math.round(item.months));
        let y = y0;
        let m = m0;
        while (left > 0 && y <= toYear) {
          const d = at(y);
          if (d) {
            const cold = rentLevel * growth(y);
            const net = cold * (1 - vacancy);
            d.coldRent -= cold;
            d.cash -= net;
            d.taxable -= net;
          }
          left -= 1;
          m += 1;
          if (m > 12) {
            m = 1;
            y += 1;
          }
        }
        break;
      }
      case "kosten": {
        if (item.newNichtUmlagefaehig != null) {
          const delta = item.newNichtUmlagefaehig - nichtLevel;
          nichtLevel = item.newNichtUmlagefaehig;
          for (let y = Math.max(y0, fromYear); y <= toYear; y++) {
            const v = delta * monthsFrom(y, y0, m0);
            at(y)!.cash -= v;
            at(y)!.taxable -= v; // operating costs are deductible
          }
        }
        if (item.newRuecklagen != null) {
          const delta = item.newRuecklagen - ruecklagenLevel;
          ruecklagenLevel = item.newRuecklagen;
          for (let y = Math.max(y0, fromYear); y <= toYear; y++) {
            at(y)!.cash -= delta * monthsFrom(y, y0, m0); // only deductible once spent
          }
        }
        break;
      }
      case "sondertilgung":
        applySondertilgung(inputs, mortgage, item.amount, y0, m0, fromYear, toYear, at);
        break;
    }
  }
  return out;
}

/** Loan year index of a calendar year, as the projection uses it. */
function loanIndex(inputs: PropertyInputs, year: number): number {
  const start = inputs.loanStartDate ? parseYm(inputs.loanStartDate).y : new Date().getFullYear();
  return year - start;
}

function applySondertilgung(
  inputs: PropertyInputs,
  mortgage: MortgageMetrics,
  amount: number,
  y0: number,
  m0: number,
  fromYear: number,
  toYear: number,
  at: (y: number) => YearDelta | undefined,
) {
  if (amount <= 0) return;
  const i = inputs.zins / 100;
  const annualRate = mortgage.monthlyPayment * 12;
  const first = at(y0);
  if (first) {
    first.cash -= amount;
    first.principal += amount;
  }
  let prevReduction = amount;
  let paidOff = false;
  for (let y = y0; y <= toYear; y++) {
    const idx = loanIndex(inputs, y);
    const sched = idx >= 0 ? mortgage.schedule[idx] : undefined;
    const d = at(y);
    if (!sched) break; // the baseline loan is already gone
    if (paidOff) {
      // Paid off early: no rate, no interest, no principal any more.
      if (d) {
        d.cash += annualRate;
        d.taxable += sched.interest;
        d.principal -= sched.principal;
        d.debt -= sched.balance;
      }
      continue;
    }
    const monthsSince = (y - y0) * 12 + (13 - m0);
    const reduction = amount * Math.pow(1 + i, monthsSince / 12);
    if (reduction >= sched.balance) {
      // The loan ends this year: the rest of it is the extra principal.
      if (d) {
        d.debt -= sched.balance;
        const extra = Math.max(0, sched.balance - prevReduction);
        d.principal += extra;
        d.taxable += extra;
      }
      paidOff = true;
      continue;
    }
    const saved = reduction - prevReduction; // interest saved = extra principal
    if (d && y >= fromYear) {
      d.debt -= reduction;
      d.principal += saved;
      d.taxable += saved; // less interest to deduct
    }
    prevReduction = reduction;
  }
}

export type AhkWarning = { propertyId: string; total: number; limit: number };

/**
 * Anschaffungsnahe Herstellungskosten (§ 6 Abs. 1 Nr. 1a EStG): repairs within
 * three years of the purchase above 15 % of the building's cost (net of VAT)
 * may only be written off with the building. Flags the property when the
 * items that are set to "sofort" or "verteilt" cross that line.
 */
export function ahkWarning(propertyId: string, inputs: PropertyInputs, items: TicketItem[]): AhkWarning | null {
  const purchase = inputs.report?.kaufdatum?.slice(0, 7) || inputs.loanStartDate;
  if (!purchase) return null;
  const p = parseYm(purchase);
  const building =
    (inputs.tax?.bemessungsgrundlage ?? inputs.kaufpreis) * ((inputs.tax?.gebaeudeanteilPct ?? 80) / 100);
  const limit = building * 0.15;
  let total = 0;
  for (const it of items) {
    const { y, m } = parseYm(it.date);
    const months = (y - p.y) * 12 + (m - p.m);
    if (months < 0 || months >= 36) continue;
    const net = (gross: number) => gross / 1.19;
    if ((it.type === "handwerker" || it.type === "modernisierung") && it.tax !== "afa") total += net(it.amount);
    if (it.type === "einmalzahlung" && it.direction === "ausgabe" && (it.costTax === "sofort" || it.costTax === "verteilt")) {
      total += net(it.amount);
    }
  }
  return total > limit && limit > 0 ? { propertyId, total, limit } : null;
}

/**
 * The property as of today: rent and cost changes of booked items that have
 * already started count. For the "today" numbers (KPIs, forces); the
 * projection keeps the original inputs and adds the item deltas instead.
 */
export function effectiveInputs(inputs: PropertyInputs, items: TicketItem[], now: Date = new Date()): PropertyInputs {
  const cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const out: PropertyInputs = { ...inputs };
  for (const it of [...items].sort((a, b) => a.date.localeCompare(b.date))) {
    if (it.date > cur) continue;
    if (it.type === "miete") out.kaltmiete = it.newRent;
    if (it.type === "modernisierung" && it.newRent != null && it.newRent > 0) out.kaltmiete = it.newRent;
    if (it.type === "kosten") {
      if (it.newNichtUmlagefaehig != null) out.nichtUmlagefaehig = it.newNichtUmlagefaehig;
      if (it.newRuecklagen != null) out.ruecklagen = it.newRuecklagen;
    }
  }
  return out;
}
