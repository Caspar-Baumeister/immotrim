import type { PropertyInputs } from "@/lib/types";
import type { TicketItem } from "@/features/tickets/types";
import { calculateMortgage } from "@/features/mortgage/calculations";

// "Dein Geld im Vergleich": what the owner has put into the properties so far,
// month by month, and what the same payments would be worth in an S&P 500 ETF.
//
// Two worlds with the same money out of pocket (rules said in the UI too):
//   • Property: equity and closing costs at the purchase, ticket payments and
//     months in which rent does not cover costs and rate go in. Surpluses and
//     one-off income come back to the owner and count as the property's gain.
//     Today's result: purchase price (plus modernisations) minus the loan,
//     plus all surpluses received.
//   • Index: every euro paid in goes into an S&P 500 ETF in the same month.
//     Nothing is taken out.
//   • The past only, up to the current month. No appreciation, no rent growth.
//     Rent counts as booked: no flat vacancy, only lost rent from tickets. The
//     maintenance reserve is not a cost here (it stays with the owners'
//     association; real repairs are tickets).
//   • Before tax.

export type BenchmarkProperty = {
  id: string;
  inputs: PropertyInputs;
  /** Booked ticket items of this property. */
  items?: TicketItem[];
};

/** One month-end price of the benchmark. `ym` is "YYYY-MM". */
export type IndexPoint = { ym: string; close: number };

export type IndexSeries = {
  /** Month-end closes, oldest first. The last entry may be the running month. */
  points: IndexPoint[];
  /** Date of the last price, "YYYY-MM-DD". */
  asOf: string;
  /** false when the bundled copy was used because the live source failed. */
  live: boolean;
};

export type LedgerMonth = {
  ym: string;
  /** Money paid in this month, €. */
  flow: number;
  /** Money paid in so far, €. */
  invested: number;
  /** Purchase prices (plus modernisations) minus the loans, €. */
  equity: number;
  /** Surpluses and one-off income received so far, €. */
  received: number;
  /** equity + received: the property side, €. */
  property: number;
  /** The same flows in the index, €. null where no price is known. */
  index: number | null;
};

export type YearReturn = {
  year: number;
  /** First month of the year with a property, 1 to 12. */
  fromMonth: number;
  /** Last month counted, 1 to 12 (the current month in the running year). */
  toMonth: number;
  /** Rent result (rent minus costs and interest) of the period, €. */
  gain: number;
  /** Average capital at work in the period, €. */
  capital: number;
  /** gain / capital for the period, %. Not annualised. */
  rentReturnPct: number;
  /** Index return over the same months, %. null where no price is known. */
  indexReturnPct: number | null;
};

export type Benchmark = {
  months: LedgerMonth[];
  years: YearReturn[];
  /** Parts of `invested`, €. */
  equityPaid: number;
  closingCosts: number;
  ticketPayments: number;
  /** Months in which rent did not cover costs and rate, summed, €. */
  topUps: number;
  /** Surpluses and one-off income received, €. */
  received: number;
  invested: number;
  /** Equity + closing costs + ticket payments: the base of the rent return, €. */
  capital: number;
  equity: number;
  /** equity + received, €. */
  property: number;
  index: number | null;
  /** Index return since the first payment, % per year (plain % under 12 months). */
  indexReturnPct: number | null;
  indexAnnualised: boolean;
  firstYm: string | null;
  /** Rent result of the last (up to) twelve months, €. */
  trailingGain: number;
  /** Average capital at work in those months, €. */
  trailingCapital: number;
  trailingMonths: number;
};

const toIndex = (ym: string): number | null => {
  const [y, m] = ym.split("-").map((v) => parseInt(v, 10));
  if (!y || !m || m < 1 || m > 12) return null;
  return y * 12 + (m - 1);
};

const toYm = (i: number): string => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;

type PropertyMonth = {
  /** Money paid in for this property in the month, €. */
  flow: number;
  /** Surplus or one-off income received in the month, €. */
  received: number;
  /** Shortfall paid on top in the month, €. */
  topUp: number;
  /** Rent minus costs and rate (can be negative), €. */
  running: number;
  /** Rent minus costs and the month's interest, €: the rent result. */
  gain: number;
  equity: number;
  capital: number;
  equityPaid: number;
  closingCosts: number;
  ticketPayments: number;
};

/**
 * One property from its first month to `nowIdx`, keyed by month index.
 * Returns null when the property has no usable start date.
 */
function propertyMonths(p: BenchmarkProperty, nowIdx: number): Map<number, PropertyMonth> | null {
  const { inputs } = p;
  // The loan start is the property's start everywhere else too (balance, charts);
  // the purchase date from the report details only steps in when it is missing.
  const start = toIndex(inputs.loanStartDate ?? "") ?? toIndex((inputs.report?.kaufdatum ?? "").slice(0, 7));
  if (start == null || start > nowIdx) return null;

  const mortgage = calculateMortgage(inputs);
  const r = inputs.zins / 100 / 12;
  const n = inputs.nebenkosten;
  const closing =
    inputs.kaufpreis *
    ((n.grunderwerbsteuerPct + n.notarGrundbuchPct + n.maklerprovisionPct + n.sonstigePct) / 100);

  // Booked items that are already paid or in effect, by month. Items dated
  // before the property's first month count in that month.
  const byMonth = new Map<number, TicketItem[]>();
  for (const it of [...(p.items ?? [])].sort((a, b) => a.date.localeCompare(b.date))) {
    const idx = toIndex(it.date);
    if (idx == null || idx > nowIdx) continue;
    const at = Math.max(start, idx);
    byMonth.set(at, [...(byMonth.get(at) ?? []), it]);
  }

  const out = new Map<number, PropertyMonth>();
  let balance = mortgage.loanAmount;
  let rent = inputs.kaltmiete;
  let nicht = inputs.nichtUmlagefaehig;
  let vacantMonths = 0;
  let cost = inputs.kaufpreis;
  let capital = 0;

  for (let i = start; i <= nowIdx; i++) {
    let ticketOut = 0;
    let ticketIn = 0;
    let equityPaid = 0;
    let closingCosts = 0;
    if (i === start) {
      equityPaid = Math.min(inputs.eigenanteil, inputs.kaufpreis);
      closingCosts = closing;
    }
    for (const it of byMonth.get(i) ?? []) {
      switch (it.type) {
        case "miete":
          rent = it.newRent;
          break;
        case "handwerker":
          ticketOut += it.amount;
          break;
        case "modernisierung":
          ticketOut += it.amount;
          cost += it.amount;
          if (it.newRent != null && it.newRent > 0) rent = it.newRent;
          break;
        case "einmalzahlung":
          if (it.direction === "einnahme") ticketIn += it.amount;
          else ticketOut += it.amount;
          break;
        case "sondertilgung": {
          const paid = Math.min(it.amount, balance);
          ticketOut += paid;
          balance -= paid;
          break;
        }
        case "mietausfall":
          vacantMonths += Math.max(0, Math.round(it.months));
          break;
        case "kosten":
          if (it.newNichtUmlagefaehig != null) nicht = it.newNichtUmlagefaehig;
          break;
      }
    }

    // The k-th rate is paid k months after the loan start, as in currentLoanState.
    let rate = 0;
    if (i > start && balance > 0.01) {
      const interest = balance * r;
      const principal = Math.min(Math.max(0, mortgage.monthlyPayment - interest), balance);
      balance -= principal;
      rate = interest + principal;
    }
    // Interest that builds up in this month (it is part of the next rate), so
    // the rent result carries a month's interest from the first month on.
    const accruedInterest = balance * r;

    let netRent = rent;
    if (vacantMonths > 0) {
      netRent = 0;
      vacantMonths -= 1;
    }
    const operating = netRent - nicht;
    const running = operating - rate;
    const gain = operating - accruedInterest + ticketIn;
    const topUp = Math.max(0, -running);
    capital += equityPaid + closingCosts + ticketOut;

    out.set(i, {
      flow: equityPaid + closingCosts + ticketOut + topUp,
      received: Math.max(0, running) + ticketIn,
      topUp,
      running,
      gain,
      equity: cost - balance,
      capital,
      equityPaid,
      closingCosts,
      ticketPayments: ticketOut,
    });
  }
  return out;
}

export function calculateBenchmark(
  properties: BenchmarkProperty[],
  series: IndexSeries | null,
  now: Date = new Date(),
): Benchmark {
  const nowIdx = now.getFullYear() * 12 + now.getMonth();
  const perProperty = properties
    .map((p) => propertyMonths(p, nowIdx))
    .filter((m): m is Map<number, PropertyMonth> => m != null && m.size > 0);

  const empty: Benchmark = {
    months: [],
    years: [],
    equityPaid: 0,
    closingCosts: 0,
    ticketPayments: 0,
    topUps: 0,
    received: 0,
    invested: 0,
    capital: 0,
    equity: 0,
    property: 0,
    index: null,
    indexReturnPct: null,
    indexAnnualised: false,
    firstYm: null,
    trailingGain: 0,
    trailingCapital: 0,
    trailingMonths: 0,
  };
  if (perProperty.length === 0) return empty;

  const first = Math.min(...perProperty.map((m) => Math.min(...m.keys())));

  // Price at the end of each month; the last known price holds for later months.
  const closes = new Map<number, number>();
  for (const pt of series?.points ?? []) {
    const idx = toIndex(pt.ym);
    if (idx != null && pt.close > 0) closes.set(idx, pt.close);
  }
  const lastPriced = closes.size > 0 ? Math.max(...closes.keys()) : null;
  const firstPriced = closes.size > 0 ? Math.min(...closes.keys()) : null;
  const priceAt = (i: number): number | null => {
    if (lastPriced == null || firstPriced == null || i < firstPriced) return null;
    for (let k = Math.min(i, lastPriced); k >= firstPriced; k--) {
      const c = closes.get(k);
      if (c != null) return c;
    }
    return null;
  };
  // The comparison needs a price for the very first payment.
  const indexUsable = priceAt(first) != null;

  const months: LedgerMonth[] = [];
  const totals = { ...empty };
  let invested = 0;
  let received = 0;
  let units = 0;
  const monthGains: number[] = [];
  const monthCapitals: number[] = [];
  const yearAcc = new Map<number, { gain: number; capitalSum: number; n: number; from: number; to: number }>();

  for (let i = first; i <= nowIdx; i++) {
    let flow = 0;
    let equity = 0;
    let gain = 0;
    let capital = 0;
    for (const m of perProperty) {
      const row = m.get(i);
      if (!row) continue;
      flow += row.flow;
      equity += row.equity;
      gain += row.gain;
      capital += row.capital;
      totals.equityPaid += row.equityPaid;
      totals.closingCosts += row.closingCosts;
      totals.ticketPayments += row.ticketPayments;
      totals.topUps += row.topUp;
      received += row.received;
    }
    invested += flow;
    const price = indexUsable ? priceAt(i) : null;
    if (price != null) units += flow / price;
    months.push({
      ym: toYm(i),
      flow,
      invested,
      equity,
      received,
      property: equity + received,
      index: price != null ? units * price : null,
    });

    const year = Math.floor(i / 12);
    const acc = yearAcc.get(year) ?? { gain: 0, capitalSum: 0, n: 0, from: (i % 12) + 1, to: (i % 12) + 1 };
    acc.gain += gain;
    acc.capitalSum += capital;
    acc.n += 1;
    acc.to = (i % 12) + 1;
    yearAcc.set(year, acc);
    totals.capital = capital;
    monthGains.push(gain);
    monthCapitals.push(capital);
  }
  const lastGains = monthGains.slice(-12);
  const lastCapitals = monthCapitals.slice(-12);
  const trailingMonths = lastGains.length;
  const trailingGain = lastGains.reduce((a, v) => a + v, 0);
  const trailingCapital = trailingMonths > 0 ? lastCapitals.reduce((a, v) => a + v, 0) / trailingMonths : 0;

  const years: YearReturn[] = [...yearAcc.entries()].map(([year, a]) => {
    const capital = a.n > 0 ? a.capitalSum / a.n : 0;
    // Index over the same months: from the close before the first month to the
    // close of the last one.
    const startPrice = indexUsable ? priceAt(year * 12 + a.from - 2) : null;
    const endPrice = indexUsable ? priceAt(year * 12 + a.to - 1) : null;
    return {
      year,
      fromMonth: a.from,
      toMonth: a.to,
      gain: a.gain,
      capital,
      rentReturnPct: capital > 0 ? (a.gain / capital) * 100 : 0,
      indexReturnPct: startPrice != null && endPrice != null ? (endPrice / startPrice - 1) * 100 : null,
    };
  });

  const last = months[months.length - 1];
  let indexReturnPct: number | null = null;
  let indexAnnualised = false;
  const p0 = indexUsable ? priceAt(first) : null;
  const p1 = indexUsable ? priceAt(nowIdx) : null;
  if (p0 != null && p1 != null) {
    const span = nowIdx - first;
    if (span >= 12) {
      indexReturnPct = (Math.pow(p1 / p0, 12 / span) - 1) * 100;
      indexAnnualised = true;
    } else {
      indexReturnPct = (p1 / p0 - 1) * 100;
    }
  }

  return {
    months,
    years,
    equityPaid: totals.equityPaid,
    closingCosts: totals.closingCosts,
    ticketPayments: totals.ticketPayments,
    topUps: totals.topUps,
    received: last.received,
    invested: last.invested,
    capital: totals.capital,
    equity: last.equity,
    property: last.property,
    index: last.index,
    indexReturnPct,
    indexAnnualised,
    firstYm: toYm(first),
    trailingGain,
    trailingCapital,
    trailingMonths,
  };
}
