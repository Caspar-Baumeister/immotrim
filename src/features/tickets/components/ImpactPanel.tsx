"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PortfolioProperty } from "@/features/portfolio/calculations";
import { ticketImpact } from "@/features/tickets/impact";
import type { TicketItem } from "@/features/tickets/types";
import { formatCurrency, formatPercent } from "@/lib/utils";

const eur = (v: number) => formatCurrency(Math.round(v), "de-DE");
const signed = (v: number) => (Math.round(v) > 0 ? "+" : "") + eur(v);

function Row({
  label,
  before,
  after,
  format = eur,
  good = "up",
}: {
  label: string;
  before: number;
  after: number;
  format?: (v: number) => string;
  good?: "up" | "down";
}) {
  const diff = after - before;
  const changed = Math.abs(diff) >= 0.5;
  const better = good === "up" ? diff > 0 : diff < 0;
  return (
    <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right tabular-nums">
        <span className="text-muted-foreground">{format(before)}</span>
        <span className="mx-1.5 text-muted-foreground">→</span>
        <span className={`font-semibold ${changed ? (better ? "text-emerald-400" : "text-red-400") : "text-[var(--ink)]"}`}>
          {format(after)}
        </span>
      </span>
    </div>
  );
}

/**
 * Before and after a draft for one property or the whole portfolio. `properties`
 * carry their booked items (without the ticket being edited).
 */
export function ImpactPanel({ properties, draft }: { properties: PortfolioProperty[]; draft: TicketItem[] }) {
  const touched = properties.filter((p) => draft.some((it) => it.propertyId === p.id));
  const [scope, setScope] = useState<string>("auto");
  const active = scope === "auto" ? (touched[0]?.id ?? "portfolio") : scope;
  const impact = ticketImpact(properties, draft, active);

  const chart = impact.years.map((y, k) => {
    const upTo = impact.years.slice(0, k + 1);
    return {
      year: y.year,
      Vorher: Math.round(upTo.reduce((s, r) => s + r.cashBefore, 0)),
      Nachher: Math.round(upTo.reduce((s, r) => s + r.cashAfter + r.taxSaving, 0)),
    };
  });

  if (draft.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
        Füge eine Vorlage hinzu. Hier siehst du dann, wie sich Immobilie und Portfolio verändern.
      </div>
    );
  }

  const rates = impact.taxRates;
  const rateText = rates.length === 1 ? formatPercent(rates[0], 0) : rates.map((r) => formatPercent(r, 0)).join(" und ");

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap gap-1.5">
        {[...touched.map((p) => ({ id: p.id, label: p.name })), { id: "portfolio", label: "Portfolio" }].map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setScope(s.id)}
            className={`max-w-[220px] truncate rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              active === s.id ? "bg-[#6c5ce7] text-white" : "bg-foreground/[0.06] text-muted-foreground hover:text-foreground"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="divide-y divide-border">
        <Row label={`Cashflow pro Monat ab ${impact.steadyYear}`} before={impact.monthlyCashBefore} after={impact.monthlyCashAfter} />
        <Row label="Kaltmiete pro Monat" before={impact.monthlyRentBefore} after={impact.monthlyRentAfter} />
        <Row
          label="Bruttomietrendite"
          before={impact.grossYieldBefore}
          after={impact.grossYieldAfter}
          format={(v) => formatPercent(v, 2)}
        />
        <Row
          label={`Restschuld ${impact.years[impact.years.length - 1]?.year}`}
          before={impact.debtEndBefore}
          after={impact.debtEndAfter}
          good="down"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-foreground/[0.04] p-3">
          <p className="text-xs text-muted-foreground">Einmalige Zahlung</p>
          <p className={`mt-1 text-lg font-semibold tabular-nums ${impact.oneTime < 0 ? "text-red-400" : "text-[var(--ink)]"}`}>
            {signed(impact.oneTime)}
          </p>
        </div>
        <div className="rounded-lg bg-foreground/[0.04] p-3">
          <p className="text-xs text-muted-foreground">Steuer {impact.firstYear}</p>
          <p className={`mt-1 text-lg font-semibold tabular-nums ${impact.taxFirstYear >= 0 ? "text-emerald-400" : "text-red-400"}`}>
            {impact.taxFirstYear >= 0 ? "spart " : "kostet "}
            {eur(Math.abs(impact.taxFirstYear))}
          </p>
          {Math.abs(impact.taxSteady) >= 1 && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              danach {impact.taxSteady >= 0 ? "spart" : "kostet"} es {eur(Math.abs(impact.taxSteady))} pro Jahr
            </p>
          )}
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <p className="text-sm font-semibold text-[var(--ink)]">Cashflow über 10 Jahre</p>
          <p className={`text-sm font-semibold tabular-nums ${impact.cumulativeDelta >= 0 ? "text-emerald-400" : "text-red-400"}`}>
            {signed(impact.cumulativeDelta)}
          </p>
        </div>
        <div className="h-[180px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chart} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="year" tick={{ fontSize: 10, fill: "#6b6b6b" }} tickLine={false} axisLine={false} />
              <YAxis
                tick={{ fontSize: 10, fill: "#6b6b6b" }}
                tickLine={false}
                axisLine={false}
                width={56}
                tickFormatter={(v: number) => formatCurrency(v, "de-DE", true)}
              />
              <Tooltip formatter={(v) => eur(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="Vorher" stroke="#6b6b6b" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="Nachher" stroke="#8b7df2" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Aufsummierter Cashflow, die Steuerwirkung des Tickets ist eingerechnet. Grenzsteuersatz {rateText}
          {touched.some((p) => !p.inputs.tax) ? ", wo keine Steuerangaben hinterlegt sind, mit angenommenen 35 %" : ""}.
        </p>
      </div>

      {impact.warnings.length > 0 && (
        <div className="flex gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            In den ersten drei Jahren nach dem Kauf liegen die Instandhaltungskosten über 15 % des Gebäudewerts (ohne
            Umsatzsteuer). Dann gelten sie als anschaffungsnahe Herstellungskosten und sind nur über die AfA absetzbar.
            Prüfe das mit deinem Steuerberater.
          </span>
        </div>
      )}
    </div>
  );
}
