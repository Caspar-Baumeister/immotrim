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
//   • Before tax, unless asked with tax (AfA) on the property side.
//   • Surpluses (SurplusMode): either each one goes into the same ETF on the
//     property side, or it stays cash and the index gives up the same amount
//     at the same moment, after capital gains tax.
//   • Outlook: optionally the same ledger runs on for some years. Rents stay as
//     they are (booked changes still apply), minus the flat vacancy and the
//     maintenance reserve (it stands in for repairs, which have no tickets
//     yet), no appreciation, the loan is paid down as planned, no new
//     investments. The index grows at its long-run average (SP500_OUTLOOK_RETURN).

/** Long-run average yearly return of the S&P 500 with dividends, used for the outlook. */
export const SP500_OUTLOOK_RETURN = 0.1;

// Selling ETF shares (withdraw mode): Abgeltungsteuer 25 % plus Soli, 30 %
// Teilfreistellung for equity funds, Sparerpauschbetrag of a jointly assessed
// couple per calendar year. Church tax and the Vorabpauschale are left out.
export const CAPITAL_GAINS_TAX = 0.26375;
export const EQUITY_FUND_EXEMPTION = 0.3;
export const SAVER_ALLOWANCE = 2000;

/**
 * What happens to the surpluses: "reinvest" puts each one into the same ETF on
 * the property side; "withdraw" keeps them as cash and takes the same amounts
 * out of the index (taxed on the gain) at the same moment.
 */
export type SurplusMode = "reinvest" | "withdraw";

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
  /** What those surpluses are worth (in the index when reinvested, else cash), €. */
  surplusValue: number;
  /** equity + surplusValue: the property side, €. */
  property: number;
  /** The same flows in the index, €, including the cash taken out after tax. null where no price is known. */
  index: number | null;
  /** Withdraw mode: cash taken out of the index after tax, and that tax, so far, €. */
  indexCash: number;
  indexTax: number;
  /** Outlook month (after today). */
  future: boolean;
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
  /** Their value today (in the index when reinvested, else cash), €. */
  surplusValue: number;
  surplusMode: SurplusMode;
  /** Withdraw mode: cash taken out of the index after tax, and that tax, €. */
  indexCash: number;
  indexTax: number;
  invested: number;
  /** Equity + closing costs + ticket payments: the base of the rent return, €. */
  capital: number;
  equity: number;
  /** equity + surplusValue, €. */
  property: number;
  index: number | null;
  /** Outlook: rent lost to the flat vacancy and the reserve in its first month, €. */
  outlookVacancy: number;
  outlookReserve: number;
  /** Index return since the first payment, % per year (plain % under 12 months). */
  indexReturnPct: number | null;
  indexAnnualised: boolean;
  firstYm: string | null;
  /** Income tax effect so far, €: positive = saving. 0 before tax. */
  tax: number;
  /** Depreciation so far, €. */
  afa: number;
  /** Properties with tax details that count in `tax`. */
  taxedCount: number;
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
  /** Equity, closing costs and ticket payments of the month, €. */
  flow: number;
  /** One-off income received in the month, €. */
  ticketIn: number;
  /** Outlook months: rent lost to the flat vacancy and the reserve, €. */
  vacancy: number;
  reserve: number;
  /** Rent minus costs and rate (can be negative), €. */
  running: number;
  /** Income tax effect of the month, €: positive = saving. 0 without tax. */
  tax: number;
  /** Depreciation of the month, €. 0 without tax. */
  afa: number;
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
function propertyMonths(
  p: BenchmarkProperty,
  nowIdx: number,
  endIdx: number,
  withTax: boolean,
): Map<number, PropertyMonth> | null {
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
    if (idx == null || idx > endIdx) continue;
    const at = Math.max(start, idx);
    byMonth.set(at, [...(byMonth.get(at) ?? []), it]);
  }

  const out = new Map<number, PropertyMonth>();
  let balance = mortgage.loanAmount;
  let rent = inputs.kaltmiete;
  let nicht = inputs.nichtUmlagefaehig;
  let ruecklagen = inputs.ruecklagen;
  let vacantMonths = 0;
  let cost = inputs.kaufpreis;
  let capital = 0;

  // Income tax (Vermietung und Verpachtung), month by month, as in features/tax:
  // rent minus AfA, interest, non-allocable costs and deductible tickets.
  const taxInfo = withTax ? inputs.tax : undefined;
  const afaRate = (taxInfo?.afaPct ?? 2) / 100;
  let afaBase = taxInfo ? taxInfo.bemessungsgrundlage * (taxInfo.gebaeudeanteilPct / 100) : 0;
  // AfA runs on: once a building is written off, the owner is assumed to start
  // a new one (sale, or a sale between spouses), so it does not stop.
  const rateTax = taxInfo ? taxInfo.steuersatz / 100 : 0;
  // Deductions spread over later months (Erhaltungsaufwand "verteilt").
  const spread = new Map<number, number>();
  const deduct = (from: number, amount: number, how: string | undefined, years: number | undefined) => {
    if (!taxInfo || amount <= 0) return 0;
    if (how === "keine") return 0;
    if (how === "afa") {
      afaBase += amount;
      return 0;
    }
    if (how === "verteilt") {
      const n = Math.min(5, Math.max(2, Math.round(years ?? 3))) * 12;
      for (let k = 0; k < n; k++) spread.set(from + k, (spread.get(from + k) ?? 0) + amount / n);
      return 0;
    }
    return amount; // "sofort"
  };

  for (let i = start; i <= endIdx; i++) {
    let ticketOut = 0;
    let ticketIn = 0;
    let deductible = spread.get(i) ?? 0;
    let taxableIncome = 0;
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
          deductible += deduct(i, it.amount, it.tax, it.years);
          break;
        case "modernisierung":
          ticketOut += it.amount;
          cost += it.amount;
          deductible += deduct(i, it.amount, it.tax, it.years);
          if (it.newRent != null && it.newRent > 0) rent = it.newRent;
          break;
        case "einmalzahlung":
          if (it.direction === "einnahme") {
            ticketIn += it.amount;
            if (it.incomeTax !== "steuerfrei") taxableIncome += it.amount;
          } else {
            ticketOut += it.amount;
            deductible += deduct(i, it.amount, it.costTax ?? "sofort", it.years);
          }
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
          if (it.newRuecklagen != null) ruecklagen = it.newRuecklagen;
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

    const future = i > nowIdx;
    let netRent = rent;
    if (vacantMonths > 0) {
      netRent = 0;
      vacantMonths -= 1;
    }
    // The past has the real lost rent and repairs (tickets); the outlook has no
    // tickets, so it carries the flat vacancy and the maintenance reserve.
    const vacancy = future ? netRent * (inputs.leerstand / 100) : 0;
    const reserve = future ? ruecklagen : 0;
    netRent -= vacancy;
    const operating = netRent - nicht - reserve;
    const afa = taxInfo ? (afaBase * afaRate) / 12 : 0;
    const taxable = netRent + taxableIncome - nicht - accruedInterest - afa - deductible;
    const tax = taxInfo ? -taxable * rateTax : 0;
    // The tax counts in the month it arises (in reality with the tax return).
    const running = operating - rate + tax;
    const gain = operating - accruedInterest + ticketIn + tax;
    capital += equityPaid + closingCosts + ticketOut;

    out.set(i, {
      flow: equityPaid + closingCosts + ticketOut,
      ticketIn,
      vacancy,
      reserve,
      running,
      tax,
      afa,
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
  opts: { withTax?: boolean; outlookYears?: number; surplus?: SurplusMode } = {},
): Benchmark {
  const nowIdx = now.getFullYear() * 12 + now.getMonth();
  const withTax = opts.withTax === true;
  const endIdx = nowIdx + Math.max(0, Math.round(opts.outlookYears ?? 0)) * 12;
  const perProperty = properties
    .map((p) => propertyMonths(p, nowIdx, endIdx, withTax))
    .filter((m): m is Map<number, PropertyMonth> => m != null && m.size > 0);

  const empty: Benchmark = {
    months: [],
    years: [],
    equityPaid: 0,
    closingCosts: 0,
    ticketPayments: 0,
    topUps: 0,
    received: 0,
    surplusValue: 0,
    surplusMode: opts.surplus ?? "reinvest",
    indexCash: 0,
    indexTax: 0,
    outlookVacancy: 0,
    outlookReserve: 0,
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
    tax: 0,
    afa: 0,
    taxedCount: withTax ? properties.filter((p) => p.inputs.tax).length : 0,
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
  // Index units bought with the surpluses on the property side.
  let surplusUnits = 0;
  let surplusCash = 0;
  const withdraw = opts.surplus === "withdraw";
  // Withdraw mode, index side: cost basis of the units held (average cost),
  // cash taken out after tax, the tax, and this year's unused allowance.
  let costBasis = 0;
  let indexCash = 0;
  let indexTax = 0;
  let allowanceYear = -1;
  let allowanceLeft = 0;
  const monthGains: number[] = [];
  const monthCapitals: number[] = [];
  const yearAcc = new Map<number, { gain: number; capitalSum: number; n: number; from: number; to: number }>();

  // Outlook prices: today's price growing at the long-run average.
  const nowPrice = indexUsable ? priceAt(nowIdx) : null;
  const outlookPrice = (i: number) =>
    nowPrice != null ? nowPrice * Math.pow(1 + SP500_OUTLOOK_RETURN, (i - nowIdx) / 12) : null;

  for (let i = first; i <= endIdx; i++) {
    const future = i > nowIdx;
    let flow = 0;
    let equity = 0;
    let gain = 0;
    let capital = 0;
    let running = 0;
    let surplusIn = 0;
    for (const m of perProperty) {
      const row = m.get(i);
      if (!row) continue;
      flow += row.flow;
      equity += row.equity;
      gain += row.gain;
      capital += row.capital;
      running += row.running;
      surplusIn += row.ticketIn;
      if (future && i === nowIdx + 1) {
        totals.outlookVacancy += row.vacancy;
        totals.outlookReserve += row.reserve;
      }
      if (future) continue;
      totals.equityPaid += row.equityPaid;
      totals.closingCosts += row.closingCosts;
      totals.ticketPayments += row.ticketPayments;
      totals.tax += row.tax;
      totals.afa += row.afa;
    }
    // Surpluses and shortfalls are netted across the portfolio: one flat's
    // surplus pays another's shortfall. Only a shortfall of the whole portfolio
    // is money out of pocket (and goes into the index too).
    const topUp = Math.max(0, -running);
    surplusIn += Math.max(0, running);
    received += surplusIn;
    flow += topUp;
    if (!future) totals.topUps += topUp;
    invested += flow;
    const price = !indexUsable ? null : future ? outlookPrice(i) : priceAt(i);
    if (price != null) {
      units += flow / price;
      costBasis += flow;
    }
    if (price != null && !withdraw) {
      surplusUnits += surplusIn / price;
    } else {
      surplusCash += surplusIn;
    }
    if (price != null && withdraw && surplusIn > 0 && units > 0) {
      // The same amount comes out of the index, taxed on its gain.
      const year = Math.floor(i / 12);
      if (year !== allowanceYear) {
        allowanceYear = year;
        allowanceLeft = SAVER_ALLOWANCE;
      }
      const amount = Math.min(surplusIn, units * price);
      const soldUnits = amount / price;
      const basis = costBasis * (soldUnits / units);
      units -= soldUnits;
      costBasis -= basis;
      const taxable = Math.max(0, amount - basis) * (1 - EQUITY_FUND_EXEMPTION);
      const free = Math.min(allowanceLeft, taxable);
      allowanceLeft -= free;
      const tax = (taxable - free) * CAPITAL_GAINS_TAX;
      indexTax += tax;
      indexCash += amount - tax;
    }
    const surplusValue = surplusCash + (price != null ? surplusUnits * price : 0);
    months.push({
      ym: toYm(i),
      flow,
      invested,
      equity,
      received,
      surplusValue,
      property: equity + surplusValue,
      index: price != null ? units * price + indexCash : null,
      indexCash,
      indexTax,
      future,
    });
    if (future) continue;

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

  const last = months[Math.min(months.length, nowIdx - first + 1) - 1];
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
    surplusValue: last.surplusValue,
    surplusMode: empty.surplusMode,
    indexCash: last.indexCash,
    indexTax: last.indexTax,
    outlookVacancy: totals.outlookVacancy,
    outlookReserve: totals.outlookReserve,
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
    tax: totals.tax,
    afa: totals.afa,
    taxedCount: totals.taxedCount,
  };
}
