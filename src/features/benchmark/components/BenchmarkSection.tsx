"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency, formatPercent } from "@/lib/utils";
import type { Benchmark, IndexSeries, LedgerMonth, YearReturn } from "../calculations";

const MONTHS = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."];

const COLOR_INVESTED = "#9ca3af";
const COLOR_PROPERTY = "#8b7df2";
const COLOR_INDEX = "#f59e0b";

const eur = (v: number) => formatCurrency(Math.round(v), "de-DE");
const signedEur = (v: number) =>
  new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
    signDisplay: "exceptZero",
  }).format(Math.round(v));
const signedPct = (v: number, decimals = 1) =>
  `${v.toLocaleString("de-DE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    signDisplay: "exceptZero",
  })} %`;

// Axis labels: "150 T€" stays short enough for the axis on a phone.
const thousands = (v: number) =>
  Math.abs(v) >= 1000 ? `${Math.round(v / 1000).toLocaleString("de-DE")}\u00a0T€` : `${Math.round(v)}\u00a0€`;

const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-").map((v) => parseInt(v, 10));
  return `${MONTHS[(m || 1) - 1]} ${y}`;
};
const dateLabel = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return d ? `${d}.${m}.${y}` : iso;
};

type Props = {
  benchmark: Benchmark;
  series: IndexSeries | null;
  /** Today's yields from the portfolio KPIs, %. */
  grossYieldPct: number;
  netYieldPct: number;
  /** Cash flow plus principal of the next twelve months, € (today's rent and costs). */
  rentResultPerYear: number;
  /** Income tax on the running rental result, €/yr (positive = saving). null without tax details. */
  taxPerYear: number | null;
};

/**
 * "Dein Geld im Vergleich": what was paid in, what the properties are worth at
 * their purchase price, and what the same payments would be in an S&P 500 ETF;
 * below it the return from rent alone, year by year against the index.
 */
export function BenchmarkSection({ benchmark: b, series, grossYieldPct, netYieldPct, rentResultPerYear, taxPerYear }: Props) {
  if (b.months.length === 0) return null;

  const rentReturnNow = b.capital > 0 ? (rentResultPerYear / b.capital) * 100 : 0;
  const rentReturnAfterTax =
    taxPerYear != null && b.capital > 0 ? ((rentResultPerYear + taxPerYear) / b.capital) * 100 : null;
  const hasIndex = b.index != null;
  const sinceLabel = b.firstYm ? monthLabel(b.firstYm) : "";

  const parts = [
    { label: "Eigenkapital beim Kauf", value: b.equityPaid },
    { label: "Kaufnebenkosten", value: b.closingCosts },
    { label: "Tickets (Reparaturen, Zahlungen)", value: b.ticketPayments },
    {
      label: b.runningNet <= 0 ? "Überschüsse aus der Miete" : "Laufende Zuzahlungen",
      value: b.runningNet,
    },
  ].filter((p) => Math.abs(p.value) >= 0.5);

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1.55fr_1fr]">
      <section className="bg-card border border-border rounded-xl p-5 flex flex-col gap-5 min-w-0">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ink)]">Dein Geld im Vergleich zum S&amp;P 500</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Jeder Euro, den du in deine Immobilien gesteckt hast, im selben Monat in einen S&amp;P-500-ETF angelegt.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat label="Unterm Strich investiert" value={eur(b.invested)} color={COLOR_INVESTED}>
            seit {sinceLabel}
          </Stat>
          <Stat label="Deine Immobilien heute" value={eur(b.equity)} color={COLOR_PROPERTY}>
            <Delta value={b.equity - b.invested} /> Kaufpreis minus Restschuld
          </Stat>
          <Stat label="Im S&P 500 wären es" value={hasIndex ? eur(b.index!) : "kein Kurs"} color={COLOR_INDEX}>
            {hasIndex ? (
              <>
                <Delta value={b.index! - b.invested} /> gleiche Ein- und Auszahlungen
              </>
            ) : (
              "Für Käufe vor Juni 2010 gibt es keinen Vergleichskurs."
            )}
          </Stat>
        </div>

        <MoneyChart months={b.months} showIndex={hasIndex} />

        <div className="grid grid-cols-1 gap-x-8 gap-y-1.5 sm:grid-cols-2">
          {parts.map((p) => (
            <div key={p.label} className="flex justify-between gap-3 text-xs">
              <span className="text-muted-foreground truncate">{p.label}</span>
              <span className="tabular-nums text-[var(--ink)]">{p.value < 0 ? signedEur(p.value) : eur(p.value)}</span>
            </div>
          ))}
        </div>

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Immobilien stehen hier mit dem Kaufpreis, ohne geschätzte Wertsteigerung. Kaufnebenkosten und Reparaturen
          stecken nicht im Kaufpreis, deshalb liegt ihre Linie am Anfang unter deinen Einzahlungen. Der S&amp;P 500 ist als
          thesaurierender ETF in Euro gerechnet, mit Kursgewinnen und Dividenden. Überschüsse aus der Miete sind im
          Vergleich genauso entnommen. Alles vor Steuern.
          {series ? ` Kurs vom ${dateLabel(series.asOf)}${series.live ? "" : " (gespeicherter Stand)"}.` : ""}
        </p>
      </section>

      <section className="bg-card border border-border rounded-xl p-5 flex flex-col gap-5 min-w-0">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ink)]">Rendite nur aus der Miete</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Ohne Wertsteigerung und ohne künftige Mieterhöhungen, Jahr für Jahr gegen den S&amp;P 500.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="EK-Rendite aus Miete" value={formatPercent(rentReturnNow, 1)} color={COLOR_PROPERTY}>
            heute, pro Jahr
            {rentReturnAfterTax != null && `, nach Steuern ${formatPercent(rentReturnAfterTax, 1)}`}
          </Stat>
          <Stat
            label="S&P 500"
            value={b.indexReturnPct != null ? signedPct(b.indexReturnPct) : "kein Kurs"}
            color={COLOR_INDEX}
          >
            {b.indexAnnualised ? `pro Jahr seit ${sinceLabel}` : `seit ${sinceLabel}`}
          </Stat>
          <Stat label="Brutto-Mietrendite" value={formatPercent(grossYieldPct, 1)}>
            Kaltmiete zu Kaufpreis
          </Stat>
          <Stat label="Netto-Mietrendite" value={formatPercent(netYieldPct, 1)}>
            nach Kosten, mit Nebenkosten
          </Stat>
        </div>

        <YearChart years={b.years} />

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          EK-Rendite aus Miete: Kaltmiete minus Leerstand, nicht umlagefähige Kosten, Rücklage und Zinsen, geteilt durch
          dein eingesetztes Geld (Eigenkapital, Kaufnebenkosten, Tickets). Die Tilgung zählt mit, weil die Miete sie
          bezahlt. Mietänderungen und Mietausfälle aus gebuchten Tickets gelten ab ihrem Monat. Angebrochene Jahre sind
          nicht hochgerechnet, der S&amp;P 500 läuft über dieselben Monate. Die Balken und der S&amp;P 500 sind vor Steuern.
        </p>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  color,
  children,
}: {
  label: string;
  value: string;
  color?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-white/[0.02] p-3.5 min-w-0">
      <div className="flex items-start gap-1.5">
        {color && <span aria-hidden="true" className="mt-1 h-2 w-2 rounded-full shrink-0" style={{ background: color }} />}
        <span className="text-xs font-medium leading-snug text-muted-foreground">{label}</span>
      </div>
      <p className="mt-1 text-xl font-semibold tabular-nums tracking-[-0.01em] text-[var(--ink)] truncate">{value}</p>
      {children && <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{children}</p>}
    </div>
  );
}

function Delta({ value }: { value: number }) {
  return (
    <span className={`font-medium tabular-nums ${value < 0 ? "text-red-400" : "text-emerald-400"}`}>
      {signedEur(value)}
    </span>
  );
}

type TooltipProps<T> = { active?: boolean; payload?: { payload: T }[] };

function MoneyTooltip({ active, payload, showIndex }: TooltipProps<LedgerMonth> & { showIndex: boolean }) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  return (
    <div className="bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-xl space-y-0.5">
      <p className="text-muted-foreground mb-1">{monthLabel(row.ym)}</p>
      <p style={{ color: COLOR_INVESTED }}>Investiert: {eur(row.invested)}</p>
      <p style={{ color: COLOR_PROPERTY }}>Immobilien: {eur(row.equity)}</p>
      {showIndex && row.index != null && <p style={{ color: COLOR_INDEX }}>S&amp;P 500: {eur(row.index)}</p>}
    </div>
  );
}

function MoneyChart({ months, showIndex }: { months: LedgerMonth[]; showIndex: boolean }) {
  // One tick per January; short histories get a tick per quarter instead.
  const januaries = months.filter((m) => m.ym.endsWith("-01")).map((m) => m.ym);
  const ticks =
    januaries.length >= 2
      ? januaries
      : months.filter((_, i) => i % Math.max(1, Math.ceil(months.length / 5)) === 0).map((m) => m.ym);
  const byYear = januaries.length >= 2;

  return (
    <div>
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={months} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="ym"
            ticks={ticks}
            tickFormatter={(ym: string) => (byYear ? ym.slice(0, 4) : monthLabel(ym))}
            tick={{ fontSize: 10, fill: "#6b6b6b" }}
            tickLine={false}
            axisLine={false}
            interval={0}
          />
          <YAxis
            tick={{ fontSize: 10, fill: "#6b6b6b" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={thousands}
            width={52}
          />
          <Tooltip content={<MoneyTooltip showIndex={showIndex} />} cursor={{ stroke: "var(--chart-reference)" }} />
          <Line
            type="linear"
            dataKey="invested"
            stroke={COLOR_INVESTED}
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={false}
            activeDot={{ r: 3, fill: COLOR_INVESTED }}
            isAnimationActive={false}
          />
          <Line
            type="linear"
            dataKey="equity"
            stroke={COLOR_PROPERTY}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3, fill: COLOR_PROPERTY }}
            isAnimationActive={false}
          />
          {showIndex && (
            <Line
              type="linear"
              dataKey="index"
              stroke={COLOR_INDEX}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 3, fill: COLOR_INDEX }}
              connectNulls
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <LegendItem color={COLOR_INVESTED} dashed label="Investiert" />
        <LegendItem color={COLOR_PROPERTY} label="Immobilien (Kaufpreis minus Restschuld)" />
        {showIndex && <LegendItem color={COLOR_INDEX} label="S&P 500" />}
      </div>
    </div>
  );
}

function LegendItem({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className="w-3.5"
        style={{ borderTop: `2px ${dashed ? "dashed" : "solid"} ${color}` }}
      />
      <span className="text-[10px] text-muted-foreground">{label}</span>
    </div>
  );
}

type YearRow = YearReturn & { label: string };

function YearTooltip({ active, payload }: TooltipProps<YearRow>) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  return (
    <div className="bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-xl space-y-0.5">
      <p className="text-muted-foreground mb-1">
        {row.fromMonth === 1 && row.toMonth === 12
          ? row.year
          : `${MONTHS[row.fromMonth - 1]} bis ${MONTHS[row.toMonth - 1]} ${row.year}`}
      </p>
      <p style={{ color: COLOR_PROPERTY }}>
        Aus Miete: {signedPct(row.rentReturnPct)} ({signedEur(row.gain)})
      </p>
      {row.indexReturnPct != null && <p style={{ color: COLOR_INDEX }}>S&amp;P 500: {signedPct(row.indexReturnPct)}</p>}
      <p className="text-muted-foreground border-t border-border pt-0.5 mt-0.5">
        Eingesetztes Geld im Schnitt: {eur(row.capital)}
      </p>
    </div>
  );
}

function YearChart({ years }: { years: YearReturn[] }) {
  // The last eight years keep the bars readable.
  const rows: YearRow[] = years.slice(-8).map((y) => ({
    ...y,
    label:
      y.fromMonth === 1 && y.toMonth === 12
        ? String(y.year)
        : y.fromMonth > 1
          ? `${y.year} ab ${MONTHS[y.fromMonth - 1]}`
          : `${y.year} bis ${MONTHS[y.toMonth - 1]}`,
  }));
  const showIndex = rows.some((r) => r.indexReturnPct != null);
  const pctLabel = (v: unknown) => (typeof v === "number" ? signedPct(v) : "");

  return (
    <div>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={rows} margin={{ top: 18, right: 4, left: 0, bottom: 0 }} barGap={3} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#6b6b6b" }} tickLine={false} axisLine={false} interval={0} />
          <YAxis
            tick={{ fontSize: 10, fill: "#6b6b6b" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => `${v.toLocaleString("de-DE")} %`}
            width={44}
          />
          <ReferenceLine y={0} stroke="var(--chart-reference)" />
          <Tooltip content={<YearTooltip />} cursor={{ fill: "var(--chart-cursor)" }} />
          <Bar dataKey="rentReturnPct" radius={[3, 3, 0, 0]} maxBarSize={34} isAnimationActive={false}>
            {rows.map((r) => (
              <Cell key={r.year} fill={COLOR_PROPERTY} />
            ))}
            <LabelList dataKey="rentReturnPct" position="top" formatter={pctLabel} fontSize={10} fill="#a3a3a3" />
          </Bar>
          {showIndex && (
            <Bar dataKey="indexReturnPct" radius={[3, 3, 0, 0]} maxBarSize={34} isAnimationActive={false}>
              {rows.map((r) => (
                <Cell key={r.year} fill={COLOR_INDEX} />
              ))}
              <LabelList dataKey="indexReturnPct" position="top" formatter={pctLabel} fontSize={10} fill="#a3a3a3" />
            </Bar>
          )}
        </BarChart>
      </ResponsiveContainer>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <div className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR_PROPERTY }} />
          <span className="text-[10px] text-muted-foreground">EK-Rendite aus Miete</span>
        </div>
        {showIndex && (
          <div className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR_INDEX }} />
            <span className="text-[10px] text-muted-foreground">S&amp;P 500</span>
          </div>
        )}
      </div>
    </div>
  );
}
