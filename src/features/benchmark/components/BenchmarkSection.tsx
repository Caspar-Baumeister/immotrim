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
import { useState } from "react";
import { Info } from "lucide-react";
import { Tooltip as HoverTip, TooltipContent as HoverTipContent, TooltipTrigger as HoverTipTrigger } from "@/components/ui/tooltip";
import { formatCurrency, formatPercent } from "@/lib/utils";
import { SAVER_ALLOWANCE, SP500_OUTLOOK_RETURN, type Benchmark, type SurplusMode, type IndexSeries, type LedgerMonth, type YearReturn } from "../calculations";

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
  /** The comparison per surplus mode, before tax. */
  benchmarks: Record<SurplusMode, Benchmark>;
  /** The same with income tax on the property side (AfA, interest, costs). null without tax details. */
  benchmarksTax?: Record<SurplusMode, Benchmark> | null;
  series: IndexSeries | null;
  /** Today's yields from the portfolio KPIs, %. */
  grossYieldPct: number;
  netYieldPct: number;
  /** Cash flow plus principal of the next twelve months, € (today's rent and costs). Not used here any more. */
  rentResultPerYear?: number;
  /** Income tax on the running rental result, €/yr (positive = saving). null without tax details. */
  taxPerYear: number | null;
};

/**
 * "Dein Geld im Vergleich": two worlds with the same money out of pocket. The
 * properties at purchase price minus debt plus the surpluses received, against
 * an S&P 500 ETF bought with every euro paid in. Every number explains itself
 * on hover.
 */
export function BenchmarkSection({ benchmarks, benchmarksTax, series, grossYieldPct, netYieldPct, taxPerYear }: Props) {
  const [withTax, setWithTax] = useState(false);
  const [outlook, setOutlook] = useState<number>(10);
  const [mode, setMode] = useState<SurplusMode>("withdraw");
  const canTax = benchmarksTax != null && benchmarksTax.withdraw.taxedCount > 0;
  const taxOn = withTax && canTax;
  const b = (taxOn ? benchmarksTax! : benchmarks)[mode];
  const withdraw = mode === "withdraw";
  const surplusLabel = withdraw ? "Überschüsse als Geld" : "Überschüsse, im S&P 500 angelegt";
  if (b.months.length === 0) return null;

  // Months up to today plus the chosen outlook.
  const pastCount = b.months.filter((m) => !m.future).length;
  const chartMonths = b.months.slice(0, pastCount + outlook * 12);
  const outlookEnd = outlook > 0 && chartMonths.length > pastCount ? chartMonths[chartMonths.length - 1] : null;
  const outlookPct = Math.round(SP500_OUTLOOK_RETURN * 100);

  const rentReturnNow = b.trailingCapital > 0 ? (b.trailingGain / b.trailingMonths) * 12 / b.trailingCapital * 100 : 0;
  const rentReturnAfterTax =
    !taxOn && taxPerYear != null && b.trailingCapital > 0
      ? (((b.trailingGain / b.trailingMonths) * 12 + taxPerYear) / b.trailingCapital) * 100
      : null;
  const hasIndex = b.index != null;
  const sinceLabel = b.firstYm ? monthLabel(b.firstYm) : "";
  const debtNow = b.equity;
  const priceLabel = series ? `Kurs vom ${dateLabel(series.asOf)}${series.live ? "" : " (gespeicherter Stand)"}` : "";

  const paidIn = [
    {
      label: "Eigenkapital beim Kauf",
      value: b.equityPaid,
      hint: "Der Teil des Kaufpreises, den du nicht über den Kredit bezahlt hast. Zählt im Monat des Kreditbeginns.",
    },
    {
      label: "Kaufnebenkosten",
      value: b.closingCosts,
      hint: "Grunderwerbsteuer, Notar, Grundbuch und Makler, so wie bei der Immobilie eingetragen. Dieses Geld steckt nicht im Kaufpreis und ist auf der Immobilienseite weg.",
    },
    {
      label: "Tickets",
      value: b.ticketPayments,
      hint: "Gebuchte Reparaturen, Sanierungen und Einmalzahlungen wie die Abfindung oder Mietminderungen, im Monat der Zahlung.",
    },
    {
      label: "Zuzahlungen",
      value: b.topUps,
      hint: "Monate, in denen die Mieten aller Wohnungen zusammen Raten und nicht umlagefähige Kosten nicht gedeckt haben. Die Differenz hast du aus eigener Tasche gezahlt. Ein Überschuss der einen Wohnung deckt das Minus der anderen.",
    },
  ].filter((p) => Math.abs(p.value) >= 0.5);

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1.55fr_1fr]">
      <section className="bg-card border border-border rounded-xl p-5 flex flex-col gap-5 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--ink)]">Dein Geld im Vergleich zum S&amp;P 500</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Dasselbe Geld aus deiner Tasche, einmal in deinen Immobilien und einmal im S&amp;P 500. Fahr über eine Zahl
              für die Erklärung.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border border-border p-0.5 text-xs">
            {(
              [
                [
                  "withdraw",
                  "Entnehmen",
                  "Überschüsse kommen bei dir als Geld an und bleiben liegen. Beim S&P 500 wird im selben Moment derselbe Betrag verkauft und versteuert.",
                ],
                [
                  "reinvest",
                  "Anlegen",
                  "Überschüsse gehen sofort in denselben S&P-500-ETF. Auf der S&P-Seite bleibt alles im Depot.",
                ],
              ] as const
            ).map(([key, label, hint]) => (
              <Explain key={key} hint={hint}>
                <button
                  type="button"
                  onClick={() => setMode(key)}
                  aria-pressed={mode === key}
                  className={`rounded-full px-2.5 py-0.5 transition-colors ${mode === key ? "bg-white/10 text-[var(--ink)]" : "text-muted-foreground hover:text-[var(--ink)]"}`}
                >
                  {label}
                </button>
              </Explain>
            ))}
          </div>
          {canTax && (
            <Explain
              hint="Bei den Immobilien zählt jeden Monat die Steuer mit: Miete minus AfA, Zinsen und Kosten, mal deinem Steuersatz."
            >
              <button
                type="button"
                role="switch"
                aria-checked={taxOn}
                onClick={() => setWithTax((v) => !v)}
                className="flex shrink-0 items-center gap-2 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:text-[var(--ink)] transition-colors"
              >
                <span
                  aria-hidden="true"
                  className={`relative h-4 w-7 rounded-full transition-colors ${taxOn ? "bg-emerald-500" : "bg-white/15"}`}
                >
                  <span
                    className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${taxOn ? "left-3.5" : "left-0.5"}`}
                  />
                </span>
                Mit Steuern (AfA)
              </button>
            </Explain>
          )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            label="Aus deiner Tasche"
            value={eur(b.invested)}
            color={COLOR_INVESTED}
            hint={
              <>
                Alles, was du seit {sinceLabel} selbst bezahlt hast:
                <HintRows rows={paidIn.map((p) => [p.label, eur(p.value)])} total={["Summe", eur(b.invested)]} />
                Genau diese Beträge gehen in beiden Welten rein.
              </>
            }
          >
            seit {sinceLabel}
          </Stat>
          <Stat
            label="Deine Immobilien heute"
            value={eur(b.property)}
            color={COLOR_PROPERTY}
            hint={
              <>
                Was du heute aus den Immobilien hast:
                <HintRows
                  rows={[
                    ["Kaufpreis minus Restschuld", eur(debtNow)],
                    [surplusLabel, eur(b.surplusValue)],
                  ]}
                  total={["Summe", eur(b.property)]}
                />
                Die Wohnungen zählen mit dem Kaufpreis.
              </>
            }
          >
            <Delta value={b.property - b.invested} /> gegenüber deinem Geld
          </Stat>
          <Stat
            label="Im S&P 500 wären es"
            value={hasIndex ? eur(b.index!) : "kein Kurs"}
            color={COLOR_INDEX}
            hint={
              hasIndex ? (
                <>
                  Jeder Euro aus deiner Tasche geht im selben Monat in einen S&amp;P-500-ETF, mit Dividenden.
                  {withdraw && (
                    <HintRows
                      rows={[
                        ["Depot", eur(b.index! - b.indexCash)],
                        ["Entnommen, nach Steuer", eur(b.indexCash)],
                      ]}
                      total={["Summe", eur(b.index!)]}
                    />
                  )}
                  {withdraw && b.indexTax >= 0.5 && `Darin ${eur(b.indexTax)} Kapitalertragsteuer. `}
                  {priceLabel}.
                </>
              ) : (
                "Für Käufe vor Juni 2010 gibt es keinen Vergleichskurs."
              )
            }
          >
            {hasIndex ? (
              <>
                <Delta value={b.index! - b.invested} /> gegenüber deinem Geld
              </>
            ) : (
              "Für Käufe vor Juni 2010 gibt es keinen Vergleichskurs."
            )}
          </Stat>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Ausblick</span>
            <div className="flex rounded-full border border-border p-0.5 text-[11px]">
              {[0, 5, 10, 20].map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setOutlook(y)}
                  aria-pressed={outlook === y}
                  className={`rounded-full px-2.5 py-0.5 transition-colors ${outlook === y ? "bg-white/10 text-[var(--ink)]" : "text-muted-foreground hover:text-[var(--ink)]"}`}
                >
                  {y === 0 ? "Heute" : `${y} Jahre`}
                </button>
              ))}
            </div>
          </div>
          <MoneyChart months={chartMonths} showIndex={hasIndex} />
          {outlookEnd && (
            <div className="flex flex-wrap gap-1.5">
              <Chip hint="Die Mieten von heute laufen weiter. Gebuchte Änderungen gelten, sonst keine Mieterhöhungen.">
                Miete wie heute
              </Chip>
              {b.outlookVacancy >= 0.5 && (
                <Chip hint="Pauschaler Leerstand, wie bei jeder Wohnung eingetragen. Bis heute zählen nur echte Ausfälle aus Tickets.">
                  Leerstand −{eur(b.outlookVacancy)}/Monat
                </Chip>
              )}
              {b.outlookReserve >= 0.5 && (
                <Chip hint="Ab heute wird die Rücklage abgezogen. Sie steht für spätere Reparaturen, für die es noch keine Tickets gibt.">
                  Rücklage −{eur(b.outlookReserve)}/Monat
                </Chip>
              )}
              <Chip hint="Die Wohnungen bleiben beim Kaufpreis. Der Kredit wird weiter planmäßig getilgt.">
                Keine Wertsteigerung
              </Chip>
              <Chip hint="Du steckst kein neues Geld rein. Nur wenn alle Wohnungen zusammen im Minus sind, zahlst du drauf, und das geht auch in den S&P 500.">
                Kein neues Geld
              </Chip>
              {hasIndex && (
                <Chip hint="Langjähriger Schnitt des S&P 500 mit Dividenden. Der echte Kurs schwankt stark.">
                  S&amp;P 500 mit {outlookPct} % pro Jahr
                </Chip>
              )}
            </div>
          )}
          {outlookEnd && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <OutlookValue
                label={`Aus deiner Tasche ${outlookEnd.ym.slice(0, 4)}`}
                value={eur(outlookEnd.invested)}
                color={COLOR_INVESTED}
                hint={
                  outlookEnd.invested - b.invested >= 0.5
                    ? `Wie heute plus ${eur(outlookEnd.invested - b.invested)} Zuzahlungen in Monaten, in denen die Miete Rate und Kosten nicht deckt. Die gehen auch in den S&P 500.`
                    : "Wie heute. Du steckst nichts mehr nach, weil die Miete Rate und Kosten deckt."
                }
              />
              <OutlookValue
                label={`Immobilien ${outlookEnd.ym.slice(0, 4)}`}
                value={eur(outlookEnd.property)}
                color={COLOR_PROPERTY}
                delta={outlookEnd.property - outlookEnd.invested}
                hint={
                  <>
                    <HintRows
                      rows={[
                        ["Kaufpreis minus Restschuld", eur(outlookEnd.equity)],
                        [surplusLabel, eur(outlookEnd.surplusValue)],
                      ]}
                      total={["Summe", eur(outlookEnd.property)]}
                    />
                    Bis dahin kommen {eur(outlookEnd.received - b.received)} Überschüsse dazu.
                  </>
                }
              />
              {hasIndex && outlookEnd.index != null && (
                <OutlookValue
                  label={`S&P 500 ${outlookEnd.ym.slice(0, 4)}`}
                  value={eur(outlookEnd.index)}
                  color={COLOR_INDEX}
                  delta={outlookEnd.index - outlookEnd.invested}
                  hint={
                    withdraw ? (
                      <>
                        <HintRows
                          rows={[
                            ["Depot", eur(outlookEnd.index - outlookEnd.indexCash)],
                            ["Entnommen, nach Steuer", eur(outlookEnd.indexCash)],
                          ]}
                          total={["Summe", eur(outlookEnd.index)]}
                        />
                        Darin {eur(outlookEnd.indexTax)} Kapitalertragsteuer. Das Depot wächst mit rund {outlookPct} % pro Jahr.
                      </>
                    ) : (
                      `Das Depot von heute (${eur(b.index!)}) wächst mit rund ${outlookPct} % pro Jahr weiter.`
                    )
                  }
                />
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-x-8 gap-y-1.5 sm:grid-cols-2">
          {paidIn.map((p) => (
            <Explain key={p.label} hint={p.hint}>
              <div className="flex justify-between gap-3 text-xs">
                <span className="text-muted-foreground truncate underline decoration-dotted decoration-muted-foreground/40 underline-offset-2">
                  {p.label}
                </span>
                <span className="tabular-nums text-[var(--ink)]">{eur(p.value)}</span>
              </div>
            </Explain>
          ))}
          {taxOn && (
            <Explain
              hint={`Plus heißt Ersparnis, minus heißt Steuer. Darin ${eur(b.afa)} AfA seit ${sinceLabel}. Die Steuer steckt schon in den Überschüssen.`}
            >
              <div className="flex justify-between gap-3 text-xs">
                <span className="text-muted-foreground truncate underline decoration-dotted decoration-muted-foreground/40 underline-offset-2">
                  darin Steuer
                </span>
                <span className={`tabular-nums ${b.tax < 0 ? "text-red-400" : "text-emerald-400"}`}>{signedEur(b.tax)}</span>
              </div>
            </Explain>
          )}
          <Explain
            hint={
              withdraw
                ? "Was nach Raten und Kosten übrig blieb, über alle Wohnungen zusammen. Es liegt als Geld bei dir."
                : `Was nach Raten und Kosten übrig blieb, über alle Wohnungen zusammen. Jeder Überschuss ging sofort in den S&P 500 und ist heute ${eur(b.surplusValue)} wert.`
            }
          >
            <div className="flex justify-between gap-3 text-xs">
              <span className="text-muted-foreground truncate underline decoration-dotted decoration-muted-foreground/40 underline-offset-2">
                Überschüsse erhalten
              </span>
              <span className="tabular-nums text-emerald-400">{signedEur(b.received)}</span>
            </div>
          </Explain>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Chip hint="Die Wohnungen zählen mit dem Kaufpreis, ohne geschätzte Wertsteigerung. Kaufnebenkosten stecken nicht darin.">
            Kaufpreis statt Marktwert
          </Chip>
          <Chip hint="Bis heute zählt die Miete so, wie sie gebucht ist. Ausfälle und Minderungen kommen nur aus Tickets.">
            Miete wie gebucht
          </Chip>
          <Chip hint="Bis heute keine Rücklage als Kosten. Die echten Reparaturen stehen als Tickets drin.">
            Reparaturen aus Tickets
          </Chip>
          <Chip hint="Monate, in denen du selbst drin gewohnt hast, zählen mit der eingetragenen Miete. Die hast du dir gespart.">
            Selbst gewohnt
          </Chip>
          {withdraw ? (
            <Chip hint="Überschüsse liegen als Geld herum, ohne Zinsen. Beim S&P 500 wird im selben Moment derselbe Betrag entnommen.">
              Überschüsse entnommen
            </Chip>
          ) : (
            <Chip hint="Überschüsse gehen sofort in denselben S&P-500-ETF. Auf der S&P-Seite bleibt alles im Depot.">
              Überschüsse angelegt
            </Chip>
          )}
          {withdraw && hasIndex && (
            <Chip
              hint={`Auf den Gewinn im verkauften Teil: 26,4 % mit Soli, 30 % Teilfreistellung, ${eur(SAVER_ALLOWANCE)} Freibetrag im Jahr (zusammen veranlagt). Bisher ${eur(b.indexTax)}.`}
            >
              Kapitalertragsteuer
            </Chip>
          )}
          {taxOn && (
            <Chip hint="Die AfA bleibt gleich hoch. Läuft sie aus, wird angenommen, dass du verkaufst oder an deinen Ehepartner überträgst und neu abschreibst.">
              AfA läuft weiter
            </Chip>
          )}
          <Chip
            hint={
              taxOn
                ? "Immobilien nach Steuern mit AfA. Der S&P 500 ohne Steuer, weil nichts verkauft ist."
                : "Beide Seiten vor Steuern. Mit dem Schalter oben zählt die Steuer bei den Immobilien mit."
            }
          >
            {taxOn ? "Nach Steuern" : "Vor Steuern"}
          </Chip>
          {priceLabel && (
            <Chip hint="ETF auf den S&P 500 in Euro, mit Kursgewinnen und Dividenden. Die kleine jährliche Vorabpauschale ist nicht gerechnet.">
              {priceLabel}
            </Chip>
          )}
        </div>
      </section>

      <section className="bg-card border border-border rounded-xl p-5 flex flex-col gap-5 min-w-0">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ink)]">Rendite nur aus der Miete</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Ohne Wertsteigerung, Jahr für Jahr gegen den S&amp;P 500.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Stat
            label="EK-Rendite aus Miete"
            value={formatPercent(rentReturnNow, 1)}
            color={COLOR_PROPERTY}
            hint={
              <>
                Mietergebnis der letzten {b.trailingMonths} Monate aufs Jahr gerechnet: Kaltmiete minus nicht umlagefähige
                Kosten und Zinsen{taxOn ? ", plus Steuerwirkung" : ""} ({eur((b.trailingGain / Math.max(1, b.trailingMonths)) * 12)} pro Jahr), geteilt durch dein
                eingesetztes Geld aus Eigenkapital, Kaufnebenkosten und Tickets ({eur(b.trailingCapital)}). Die Tilgung
                zählt als Ertrag, weil die Miete sie bezahlt.
                {rentReturnAfterTax != null && " Nach Steuern: dasselbe plus die Steuerwirkung aus der Übersicht."}
              </>
            }
          >
            letzte 12 Monate{taxOn ? ", nach Steuern" : ""}
            {rentReturnAfterTax != null && `, nach Steuern ${formatPercent(rentReturnAfterTax, 1)}`}
          </Stat>
          <Stat
            label="S&P 500"
            value={b.indexReturnPct != null ? signedPct(b.indexReturnPct) : "kein Kurs"}
            color={COLOR_INDEX}
            hint={`Kursentwicklung des S&P 500 in Euro mit Dividenden seit ${sinceLabel}${b.indexAnnualised ? ", auf ein Jahr umgerechnet" : ""}. ${priceLabel}.`}
          >
            {b.indexAnnualised ? `pro Jahr seit ${sinceLabel}` : `seit ${sinceLabel}`}
          </Stat>
          <Stat
            label="Brutto-Mietrendite"
            value={formatPercent(grossYieldPct, 1)}
            hint="Jahreskaltmiete heute geteilt durch die Summe der Kaufpreise. Ohne Kosten und ohne Kredit."
          >
            Kaltmiete zu Kaufpreis
          </Stat>
          <Stat
            label="Netto-Mietrendite"
            value={formatPercent(netYieldPct, 1)}
            hint="Jahreskaltmiete minus Leerstand und nicht umlagefähige Kosten, geteilt durch Kaufpreis plus Kaufnebenkosten. Ohne Kredit."
          >
            nach Kosten, mit Nebenkosten
          </Stat>
        </div>

        <YearChart years={b.years} />

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Balken: Mietergebnis des Jahres (Kaltmiete minus nicht umlagefähige Kosten und Zinsen) geteilt durch dein
          eingesetztes Geld im Schnitt. Mietänderungen und Ausfälle aus Tickets gelten ab ihrem Monat. Angebrochene Jahre
          sind nicht hochgerechnet, der S&amp;P 500 läuft über dieselben Monate.
          {taxOn ? " Balken der Immobilien nach Steuern, S&P 500 ohne Steuer." : " Vor Steuern."}
        </p>
      </section>
    </div>
  );
}

/** Hover explanation for any element. */
function Explain({ hint, children }: { hint: React.ReactNode; children: React.ReactElement }) {
  return (
    <HoverTip>
      <HoverTipTrigger render={children} />
      <HoverTipContent side="top" className="max-w-[300px] block text-left leading-snug">
        {hint}
      </HoverTipContent>
    </HoverTip>
  );
}

function HintRows({ rows, total }: { rows: [string, string][]; total?: [string, string] }) {
  return (
    <span className="my-1.5 block space-y-0.5">
      {rows.map(([l, v]) => (
        <span key={l} className="flex justify-between gap-4">
          <span>{l}</span>
          <span className="tabular-nums">{v}</span>
        </span>
      ))}
      {total && (
        <span className="flex justify-between gap-4 border-t border-background/30 pt-0.5 font-medium">
          <span>{total[0]}</span>
          <span className="tabular-nums">{total[1]}</span>
        </span>
      )}
    </span>
  );
}

function Stat({
  label,
  value,
  color,
  hint,
  children,
}: {
  label: string;
  value: string;
  color?: string;
  hint?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const card = (
    <div className={`rounded-lg border border-border bg-white/[0.02] p-3.5 min-w-0${hint ? " cursor-help hover:border-white/20 transition-colors" : ""}`}>
      <div className="flex items-start gap-1.5">
        {color && <span aria-hidden="true" className="mt-1 h-2 w-2 rounded-full shrink-0" style={{ background: color }} />}
        <span className="text-xs font-medium leading-snug text-muted-foreground">{label}</span>
        {hint && <Info aria-hidden="true" className="ml-auto mt-0.5 h-3 w-3 shrink-0 text-muted-foreground/50" />}
      </div>
      <p className="mt-1 text-xl font-semibold tabular-nums tracking-[-0.01em] text-[var(--ink)] truncate">{value}</p>
      {children && <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{children}</p>}
    </div>
  );
  return hint ? <Explain hint={hint}>{card}</Explain> : card;
}

function Chip({ hint, children }: { hint: React.ReactNode; children: React.ReactNode }) {
  return (
    <Explain hint={hint}>
      <span className="cursor-help rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-[var(--ink)] hover:border-white/20 transition-colors">
        {children}
      </span>
    </Explain>
  );
}

function OutlookValue({
  label,
  value,
  color,
  delta,
  hint,
}: {
  label: string;
  value: string;
  color: string;
  delta?: number;
  hint: React.ReactNode;
}) {
  return (
    <Explain hint={hint}>
      <div className="flex items-baseline justify-between gap-2 rounded-lg border border-dashed border-border px-3 py-2 cursor-help min-w-0">
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground min-w-0">
          <span aria-hidden="true" className="h-2 w-2 rounded-full shrink-0" style={{ background: color }} />
          <span className="truncate">{label}</span>
        </span>
        <span className="text-right">
          <span className="block text-sm font-semibold tabular-nums text-[var(--ink)]">{value}</span>
          {delta != null && (
            <span className="block text-[10px]">
              <Delta value={delta} />
            </span>
          )}
        </span>
      </div>
    </Explain>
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

type ChartRow = LedgerMonth & {
  pastProperty?: number;
  pastIndex?: number | null;
  futureProperty?: number;
  futureIndex?: number | null;
};

function MoneyTooltip({ active, payload, showIndex }: TooltipProps<ChartRow> & { showIndex: boolean }) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  return (
    <div className="bg-popover border border-border rounded-lg px-3 py-2 text-xs shadow-xl space-y-0.5">
      <p className="text-muted-foreground mb-1">
        {monthLabel(row.ym)}
        {row.future ? " (Ausblick)" : ""}
      </p>
      <p style={{ color: COLOR_INVESTED }}>Aus deiner Tasche: {eur(row.invested)}</p>
      <p style={{ color: COLOR_PROPERTY }}>Immobilien: {eur(row.property)}</p>
      <p className="text-muted-foreground pl-2">
        Kaufpreis minus Restschuld {eur(row.equity)}, Überschüsse {eur(row.surplusValue)}
      </p>
      {showIndex && row.index != null && <p style={{ color: COLOR_INDEX }}>S&amp;P 500: {eur(row.index)}</p>}
    </div>
  );
}

function MoneyChart({ months, showIndex }: { months: LedgerMonth[]; showIndex: boolean }) {
  // Past lines solid, outlook dashed; today's month belongs to both so they meet.
  const lastPast = months.reduce((k, m, i) => (m.future ? k : i), 0);
  const rows: ChartRow[] = months.map((m, i) => ({
    ...m,
    pastProperty: i <= lastPast ? m.property : undefined,
    pastIndex: i <= lastPast ? m.index : undefined,
    futureProperty: i >= lastPast ? m.property : undefined,
    futureIndex: i >= lastPast ? m.index : undefined,
  }));
  const hasFuture = lastPast < months.length - 1;
  const todayYm = months[lastPast]?.ym;

  // Ticks on Januaries, thinned to at most eight; short histories get quarters.
  const januaries = months.filter((m) => m.ym.endsWith("-01")).map((m) => m.ym);
  const step = Math.max(1, Math.ceil(januaries.length / 8));
  const ticks =
    januaries.length >= 2
      ? januaries.filter((_, i) => i % step === 0)
      : months.filter((_, i) => i % Math.max(1, Math.ceil(months.length / 5)) === 0).map((m) => m.ym);
  const byYear = januaries.length >= 2;

  return (
    <div>
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={rows} margin={{ top: 14, right: 8, left: 0, bottom: 0 }}>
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
          {hasFuture && todayYm && (
            <ReferenceLine
              x={todayYm}
              stroke="var(--chart-reference)"
              strokeDasharray="2 3"
              label={{ value: "heute", position: "top", fontSize: 10, fill: "#8a8a8a" }}
            />
          )}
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
            dataKey="pastProperty"
            stroke={COLOR_PROPERTY}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3, fill: COLOR_PROPERTY }}
            isAnimationActive={false}
          />
          {hasFuture && (
            <Line
              type="linear"
              dataKey="futureProperty"
              stroke={COLOR_PROPERTY}
              strokeWidth={2}
              strokeDasharray="6 4"
              strokeOpacity={0.7}
              dot={false}
              activeDot={{ r: 3, fill: COLOR_PROPERTY }}
              isAnimationActive={false}
            />
          )}
          {showIndex && (
            <Line
              type="linear"
              dataKey="pastIndex"
              stroke={COLOR_INDEX}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 3, fill: COLOR_INDEX }}
              isAnimationActive={false}
            />
          )}
          {showIndex && hasFuture && (
            <Line
              type="linear"
              dataKey="futureIndex"
              stroke={COLOR_INDEX}
              strokeWidth={2}
              strokeDasharray="6 4"
              strokeOpacity={0.7}
              dot={false}
              activeDot={{ r: 3, fill: COLOR_INDEX }}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <LegendItem color={COLOR_INVESTED} dashed label="Aus deiner Tasche" />
        <LegendItem color={COLOR_PROPERTY} label="Immobilien (Kaufpreis minus Restschuld plus Überschüsse)" />
        {showIndex && <LegendItem color={COLOR_INDEX} label="S&P 500" />}
        {hasFuture && <span className="text-[10px] text-muted-foreground">gestrichelt: Ausblick</span>}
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
