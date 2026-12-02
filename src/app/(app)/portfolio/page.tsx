"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PlusCircle, Edit2, BarChart3, MapPin, Plus, Sparkles } from "lucide-react";
import { TopBar } from "@/components/layout/TopBar";
import { PortfolioAnalytics } from "@/features/portfolio/components/PortfolioAnalytics";
import { useAccount } from "@/features/account/account-context";
import { Button } from "@/components/ui/button";
import { getAllProperties } from "@/lib/property-service";
import { bookedItemsAction } from "@/lib/ticket-actions";
import type { TicketItem } from "@/features/tickets/types";
import { type Property } from "@/lib/types";
import { calculatePortfolioKpis } from "@/features/portfolio/calculations";
import { formatCurrency, formatPercent } from "@/lib/utils";
import { cn } from "@/lib/utils";

export default function PortfolioPage() {
  const t = useTranslations();
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const { plus, freePropertyLimit } = useAccount();

  const [booked, setBooked] = useState<TicketItem[]>([]);

  const loadProperties = () => {
    Promise.all([getAllProperties(), bookedItemsAction().catch(() => [] as TicketItem[])]).then(([ps, items]) => {
      setProperties(ps);
      setBooked(items);
      setLoading(false);
    });
  };

  useEffect(() => {
    loadProperties();
  }, []);

  const portfolioInputs = properties.map((p) => ({
    id: p.id,
    name: p.name,
    address: p.address,
    inputs: p.inputs,
    items: booked.filter((it) => it.propertyId === p.id),
  }));

  // Free accounts track one property; the next one needs Plus.
  const atLimit = !plus && properties.length >= freePropertyLimit;
  const newHref = atLimit ? "/pricing?reason=properties" : "/property/new";

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar title={t("nav.immobilien")} />

      <div className="flex-1 p-4 sm:p-6 flex flex-col gap-6 overflow-auto">
        {/* Aggregate portfolio dashboard: KPI panel + six portfolio charts. */}
        {properties.length > 0 && (
          <PortfolioAnalytics portfolioInputs={portfolioInputs} />
        )}

        {/* Header row */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-sm font-semibold text-muted-foreground">
            {properties.length} {t("portfolio.properties")}
          </h2>
          <Link href={newHref}>
            <Button
              size="sm"
              className="bg-[#6c5ce7] hover:bg-[#7b6cf0] text-white font-semibold gap-1.5"
            >
              {atLimit ? <Sparkles className="h-3.5 w-3.5" /> : <PlusCircle className="h-3.5 w-3.5" />}
              {t("nav.newProperty")}
            </Button>
          </Link>
        </div>

        {/* Empty state */}
        {!loading && properties.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 py-16 sm:py-24 px-4">
            <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center">
              <BarChart3 className="h-7 w-7 text-muted-foreground" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-foreground">
                {t("portfolio.empty")}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {t("portfolio.emptyDesc")}
              </p>
            </div>
            <Link href={`/property/new`}>
              <Button className="bg-[#6c5ce7] hover:bg-[#7b6cf0] text-white font-semibold">
                {t("portfolio.addFirst")}
              </Button>
            </Link>
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div className="flex items-center justify-center py-24">
            <div className="w-6 h-6 border-2 border-[#6c5ce7] border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {/* Property cards */}
        {!loading && properties.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {properties.map((property) => (
              <PropertyCard
                key={property.id}
                property={property}
                t={t}
              />
            ))}
            <AddPropertyTile
              href={newHref}
              label={t("nav.newProperty")}
              note={atLimit ? "Weitere Immobilien mit Immotrim Plus" : undefined}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function PropertyCard({
  property,
  t,
}: {
  property: Property;
  t: ReturnType<typeof useTranslations>;
}) {
  // Reuse the exact portfolio KPI definitions for this single property so the
  // card and the dashboard panel above always agree.
  const k = calculatePortfolioKpis([
    {
      id: property.id,
      name: property.name,
      address: property.address,
      inputs: property.inputs,
    },
  ]);
  const eur = (v: number) => formatCurrency(v, "de-DE");

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden hover:border-foreground/15 transition-colors">
      {/* Card header */}
      <div className="px-5 py-4 border-b border-border">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--ink)] truncate">
              {property.name}
            </h3>
            {property.address && (
              <div className="flex items-center gap-1 mt-0.5">
                <MapPin className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                <span className="text-xs text-muted-foreground truncate">
                  {property.address}
                </span>
              </div>
            )}
          </div>
          <Link
            href={`/property/${property.id}/edit`}
            className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded flex-shrink-0"
            aria-label={t("actions.edit")}
          >
            <Edit2 className="h-3.5 w-3.5" />
          </Link>
        </div>

      </div>

      {/* Metrics grid */}
      <div className="px-5 py-4 grid grid-cols-2 gap-x-4 gap-y-3">
        <Metric label="Gesamtkosten" value={eur(k.totalInvestmentCost)} />
        <Metric label="Investiertes EK" value={eur(k.investedEquity)} />
        <Metric
          label="Cashflow mtl./jährl."
          value={`${formatCurrency(k.monthlyCashFlowBeforeTax)} / ${eur(k.cashFlowBeforeTax)}`}
        />
        <Metric
          label="Brutto/Netto-Rendite"
          value={`${formatPercent(k.grossRentalYield)} / ${formatPercent(k.netRentalYield)}`}
        />
        <Metric
          label="EK-Rendite v. St."
          value={formatPercent(k.returnOnEquityBeforeTax)}
        />
        <Metric
          label="Steuereffekt"
          value={k.tax ? eur(k.tax.taxImpact) : "nicht hinterlegt"}
        />
      </div>

      {/* Footer action */}
      <div className="px-5 pb-4">
        <Link href={`/property/${property.id}`} className="block">
          <Button
            variant="outline"
            size="sm"
            className="w-full border-border hover:bg-muted/50 text-xs gap-1.5"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            {t("actions.viewInsights")}
          </Button>
        </Link>
      </div>
    </div>
  );
}

function AddPropertyTile({ href, label, note }: { href: string; label: string; note?: string }) {
  return (
    <Link
      href={href}
      className="group flex min-h-55 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/50 text-muted-foreground hover:border-[#6c5ce7]/50 hover:text-[var(--violet)] hover:bg-[#6c5ce7]/3 transition-colors"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-background group-hover:border-[#6c5ce7]/40 transition-colors">
        <Plus className="h-5 w-5" />
      </span>
      <span className="text-sm font-medium">{label}</span>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </Link>
  );
}

function Metric({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] text-muted-foreground">
        {label}
      </span>
      <span className={cn("text-sm font-semibold tabular-nums", valueClass ?? "text-foreground")}>
        {value}
      </span>
    </div>
  );
}
