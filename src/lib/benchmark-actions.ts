"use server";

import { verifySession } from "@/lib/dal";
import { getSp500Series } from "@/lib/data/benchmark";
import type { IndexSeries } from "@/features/benchmark/calculations";

// Prices for the dashboard's S&P 500 comparison (session checked like every action).
export async function sp500SeriesAction(): Promise<IndexSeries> {
  await verifySession();
  return getSp500Series();
}
