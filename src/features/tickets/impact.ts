import { calculateMortgage } from "@/features/mortgage/calculations";
import { projectPortfolio, type PropertyYear } from "@/features/portfolio/chart-calculations";
import type { PortfolioProperty } from "@/features/portfolio/calculations";
import { ahkWarning, itemDeltas, parseYm, taxRateOf, type AhkWarning } from "./engine";
import type { TicketItem } from "./types";

// Before and after a draft ticket, for one property or the whole portfolio.
// "Before" already contains the booked tickets; "after" adds the draft.

export const IMPACT_YEARS = 10;

export type ImpactYear = {
  year: number;
  cashBefore: number;
  cashAfter: number;
  /** Tax saving of the draft in that year, € (negative = more tax). */
  taxSaving: number;
  debtBefore: number;
  debtAfter: number;
  wealthBefore: number;
  wealthAfter: number;
};

export type Impact = {
  years: ImpactYear[];
  /** One-off payments of the draft (costs negative, income positive), €. */
  oneTime: number;
  /** First year the draft touches, and the first year after all of it started. */
  firstYear: number;
  steadyYear: number;
  monthlyCashBefore: number;
  monthlyCashAfter: number;
  monthlyRentBefore: number;
  monthlyRentAfter: number;
  /** Tax saving of the draft in its first year and per year afterwards, €. */
  taxFirstYear: number;
  taxSteady: number;
  grossYieldBefore: number;
  grossYieldAfter: number;
  debtEndBefore: number;
  debtEndAfter: number;
  /** Cash after tax over the whole horizon: after minus before, €. */
  cumulativeDelta: number;
  /** Marginal tax rate used, % (from the property or the default). */
  taxRates: number[];
  warnings: AhkWarning[];
};

const ONE_OFF = new Set(["handwerker", "einmalzahlung", "sondertilgung", "modernisierung"]);

function oneOffCash(item: TicketItem): number {
  if (!ONE_OFF.has(item.type) || !("amount" in item)) return 0;
  if (item.type === "einmalzahlung" && item.direction === "einnahme") return item.amount;
  return -item.amount;
}

/**
 * `scope` is a property id or "portfolio". `properties` carry their booked items.
 */
export function ticketImpact(properties: PortfolioProperty[], draft: TicketItem[], scope: string): Impact {
  const inScope = scope === "portfolio" ? properties : properties.filter((p) => p.id === scope);
  const draftIn = draft.filter((it) => inScope.some((p) => p.id === it.propertyId));
  const withDraft = inScope.map((p) => ({
    ...p,
    items: [...(p.items ?? []), ...draftIn.filter((it) => it.propertyId === p.id)],
  }));
  const before = projectPortfolio(inScope);
  const after = projectPortfolio(withDraft);

  const now = new Date().getFullYear();
  const years = Array.from({ length: IMPACT_YEARS }, (_, k) => now + k);
  const sum = (proj: typeof before, year: number, f: (r: PropertyYear) => number) =>
    proj.rows.reduce((acc, rows) => acc + rows.filter((r) => r.calendarYear === year).reduce((a, r) => a + f(r), 0), 0);

  // Tax saving of the draft, per property at its own marginal rate.
  const taxByYear = new Map<number, number>();
  for (const p of inScope) {
    const own = draftIn.filter((it) => it.propertyId === p.id);
    if (!own.length) continue;
    const firstItemYear = Math.min(...own.map((it) => parseYm(it.date).y));
    const deltas = itemDeltas(
      p.inputs,
      calculateMortgage(p.inputs),
      own,
      Math.min(now, firstItemYear),
      now + IMPACT_YEARS + 5,
      now,
    );
    const rate = taxRateOf(p.inputs) / 100;
    for (const [y, d] of deltas) taxByYear.set(y, (taxByYear.get(y) ?? 0) - d.taxable * rate);
  }

  const rows: ImpactYear[] = years.map((year) => ({
    year,
    cashBefore: sum(before, year, (r) => r.cashFlow),
    cashAfter: sum(after, year, (r) => r.cashFlow),
    taxSaving: taxByYear.get(year) ?? 0,
    debtBefore: sum(before, year, (r) => r.restschuld),
    debtAfter: sum(after, year, (r) => r.restschuld),
    wealthBefore: sum(before, year, (r) => r.wealthTotal),
    wealthAfter: sum(after, year, (r) => r.wealthTotal),
  }));

  const itemYears = draftIn.map((it) => parseYm(it.date).y);
  const firstYear = itemYears.length ? Math.max(now, Math.min(...itemYears)) : now;
  const steadyYear = Math.min(now + IMPACT_YEARS - 1, (itemYears.length ? Math.max(now, ...itemYears) : now) + 1);
  const rent = (proj: typeof before) => sum(proj, steadyYear, (r) => r.annualColdRent);
  const price = inScope.reduce((a, p) => a + p.inputs.kaufpreis, 0);
  const last = years[years.length - 1];

  return {
    years: rows,
    oneTime: draftIn.reduce((a, it) => a + oneOffCash(it), 0),
    firstYear,
    steadyYear,
    monthlyCashBefore: sum(before, steadyYear, (r) => r.cashFlow) / 12,
    monthlyCashAfter: sum(after, steadyYear, (r) => r.cashFlow) / 12,
    monthlyRentBefore: rent(before) / 12,
    monthlyRentAfter: rent(after) / 12,
    taxFirstYear: taxByYear.get(firstYear) ?? 0,
    taxSteady: taxByYear.get(steadyYear) ?? 0,
    grossYieldBefore: price > 0 ? (rent(before) / price) * 100 : 0,
    grossYieldAfter: price > 0 ? (rent(after) / price) * 100 : 0,
    debtEndBefore: sum(before, last, (r) => r.restschuld),
    debtEndAfter: sum(after, last, (r) => r.restschuld),
    cumulativeDelta: rows.reduce((a, r) => a + (r.cashAfter - r.cashBefore) + r.taxSaving, 0),
    taxRates: [...new Set(inScope.filter((p) => draftIn.some((it) => it.propertyId === p.id)).map((p) => taxRateOf(p.inputs)))],
    warnings: inScope
      .map((p) => ahkWarning(p.id, p.inputs, [...(p.items ?? []), ...draftIn.filter((it) => it.propertyId === p.id)]))
      .filter((w): w is AhkWarning => w !== null),
  };
}
