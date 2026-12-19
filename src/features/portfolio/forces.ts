import { calculateMortgage, currentLoanState } from "@/features/mortgage/calculations";
import type { PortfolioProperty } from "./calculations";

// What moves a rental portfolio's wealth in a year, in euros: the loan paid
// down, the cash flow, and the income tax on the rental result. No estimates:
// appreciation, market values and inflation are left out on purpose, because
// they are the owner's guess and not something the numbers can know.

// Bank lending limit used for the refinancing headroom.
export const REFINANCE_LTV_PCT = 80;

export type WealthForces = {
  /** Loan paid down this year (Tilgung), €/yr. */
  principal: number;
  /** Cash flow before tax, €/yr (can be negative). */
  cashFlow: number;
  /**
   * Income tax on the running rental result, €/yr: positive = saving (a loss
   * lowers other taxable income), negative = tax to pay. Only properties with
   * tax details count.
   */
  tax: number;
  /** Properties with tax details, and all properties. */
  taxedCount: number;
  propertyCount: number;
  /** Extra cold rent next year at each property's expected rent growth, €/yr. */
  rentIncrease: number;
  /** Sum of the forces above (principal, cash flow, tax), €/yr. */
  total: number;
  /** Return on the money put in with the loan, before tax, %. */
  leveredReturnPct: number;
  /** The same return if everything had been paid in cash, %. */
  unleveredReturnPct: number;
  /** Extra loan up to REFINANCE_LTV_PCT of the purchase prices, €. */
  refinanceHeadroom: number;
  /** Purchase prices of all properties, €. */
  purchasePrice: number;
  currentDebt: number;
};

export function calculateWealthForces(properties: PortfolioProperty[]): WealthForces {
  let principal = 0;
  let cashFlow = 0;
  let tax = 0;
  let taxedCount = 0;
  let rentIncrease = 0;
  let purchasePrice = 0;
  let currentDebt = 0;
  let investedEquity = 0;
  let totalCost = 0;
  let noi = 0;

  for (const { inputs } of properties) {
    const mortgage = calculateMortgage(inputs);
    const loan = currentLoanState(inputs, mortgage);
    const n = inputs.nebenkosten;
    const closing = inputs.kaufpreis * ((n.grunderwerbsteuerPct + n.notarGrundbuchPct + n.maklerprovisionPct + n.sonstigePct) / 100);
    const rent = inputs.kaltmiete * 12;
    const netRent = rent - rent * (inputs.leerstand / 100);
    const operating = netRent - inputs.nichtUmlagefaehig * 12 - inputs.ruecklagen * 12;

    principal += loan.principalNext12;
    cashFlow += operating - loan.interestNext12 - loan.principalNext12;
    rentIncrease += rent * ((inputs.mietentwicklung ?? 0) / 100);
    purchasePrice += inputs.kaufpreis;
    currentDebt += loan.balance;
    investedEquity += inputs.eigenanteil + closing;
    totalCost += inputs.kaufpreis + closing;
    noi += operating;

    // Taxable result as in features/tax, with the interest of the next twelve
    // rates instead of the first loan year: rent minus AfA, interest and
    // non-recoverable costs. Reserves only count once they are spent.
    if (inputs.tax) {
      const afa =
        inputs.tax.bemessungsgrundlage * (inputs.tax.gebaeudeanteilPct / 100) * ((inputs.tax.afaPct ?? 2) / 100);
      const taxable = netRent - afa - loan.interestNext12 - inputs.nichtUmlagefaehig * 12;
      tax += -taxable * (inputs.tax.steuersatz / 100);
      taxedCount += 1;
    }
  }

  const total = principal + cashFlow + tax;
  // Same yardstick for both, before tax: what the year adds (cash flow and
  // principal) relative to the money put in. Unlevered = all cash, no interest.
  const leveredReturnPct = investedEquity > 0 ? ((cashFlow + principal) / investedEquity) * 100 : 0;
  const unleveredReturnPct = totalCost > 0 ? (noi / totalCost) * 100 : 0;
  const refinanceHeadroom = Math.max(0, purchasePrice * (REFINANCE_LTV_PCT / 100) - currentDebt);

  return {
    principal,
    cashFlow,
    tax,
    taxedCount,
    propertyCount: properties.length,
    rentIncrease,
    total,
    leveredReturnPct,
    unleveredReturnPct,
    refinanceHeadroom,
    purchasePrice,
    currentDebt,
  };
}

export type DailyGain = {
  principal: number;
  cashFlow: number;
  tax: number;
  /** Sum of the rounded parts, so the shown rows always add up to it. */
  total: number;
};

/** The year's wealth forces as one day's share, in whole cents. */
export function calculateDailyGain(forces: WealthForces, now = new Date()): DailyGain {
  const year = now.getFullYear();
  const days = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
  const toCents = (perYear: number) => Math.round((perYear / days) * 100);
  const principal = toCents(forces.principal);
  const cashFlow = toCents(forces.cashFlow);
  const tax = toCents(forces.tax);
  return {
    principal: principal / 100,
    cashFlow: cashFlow / 100,
    tax: tax / 100,
    total: (principal + cashFlow + tax) / 100,
  };
}
