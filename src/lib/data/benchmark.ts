import "server-only";
import { unstable_cache } from "next/cache";
import bundled from "@/features/benchmark/sp500-eur.json";
import type { IndexPoint, IndexSeries } from "@/features/benchmark/calculations";

// Month-end prices of an accumulating S&P 500 ETF in euros (iShares Core
// S&P 500 UCITS ETF, Xetra: SXR8). Accumulating and quoted in euros, so the
// price alone is what a German investor's holding did, dividends included.
// Read from Yahoo's chart endpoint and kept for six hours; if that fails, the
// copy in the repository is used (prices up to the day it was written).

const SOURCE = "https://query1.finance.yahoo.com/v8/finance/chart/SXR8.DE?range=max&interval=1mo";

const berlin = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const berlinDate = (unixSeconds: number) => berlin.format(new Date(unixSeconds * 1000));

async function fetchLive(): Promise<IndexSeries> {
  const res = await fetch(SOURCE, {
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`benchmark source answered ${res.status}`);
  const json = (await res.json()) as {
    chart?: {
      result?: {
        meta?: { currency?: string; regularMarketTime?: number };
        timestamp?: number[];
        indicators?: { quote?: { close?: (number | null)[] }[] };
      }[];
    };
  };
  const result = json.chart?.result?.[0];
  const stamps = result?.timestamp ?? [];
  const closes = result?.indicators?.quote?.[0]?.close ?? [];
  if (result?.meta?.currency !== "EUR") throw new Error("benchmark source is not in EUR");
  const byMonth = new Map<string, number>();
  stamps.forEach((t, i) => {
    const close = closes[i];
    if (typeof close === "number" && close > 0) byMonth.set(berlinDate(t).slice(0, 7), Math.round(close * 100) / 100);
  });
  const points: IndexPoint[] = [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ym, close]) => ({ ym, close }));
  if (points.length < 24) throw new Error("benchmark source returned too few prices");
  const asOf = result?.meta?.regularMarketTime ? berlinDate(result.meta.regularMarketTime) : `${points[points.length - 1].ym}-01`;
  return { points, asOf, live: true };
}

const cachedLive = unstable_cache(fetchLive, ["benchmark-sp500-eur-v1"], { revalidate: 6 * 60 * 60 });

export function bundledSeries(): IndexSeries {
  return {
    points: (bundled.points as [string, number][]).map(([ym, close]) => ({ ym, close })),
    asOf: bundled.asOf,
    live: false,
  };
}

export async function getSp500Series(): Promise<IndexSeries> {
  try {
    return await cachedLive();
  } catch (err) {
    console.error("benchmark: live prices failed, using the bundled copy", err);
    return bundledSeries();
  }
}
