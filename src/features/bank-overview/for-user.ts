import "server-only";
import { getUserDoc } from "@/lib/data/users";
import { listProperties } from "@/lib/data/portfolio";
import { bookedItems } from "@/lib/data/tickets";
import { effectiveInputs } from "@/features/tickets/engine";
import { launchBrowser } from "@/lib/pdf/chromium";
import { buildBankOverview } from "./overview";
import { renderBankOverviewHtml } from "./render-html";

// The bank overview of one account, as HTML and as an A4 landscape PDF. Used by
// the website (session) and the iPhone app (Bearer token).

// `name` replaces the account's display name on the cover; `ids` limits the
// overview to those properties (in that order), the app's selection.
export async function bankOverviewHtml(
  uid: string,
  email: string | null,
  opts: { name?: string | null; ids?: string[] | null } = {},
): Promise<string> {
  const [doc, listed, booked] = await Promise.all([getUserDoc(uid), listProperties(uid), bookedItems(uid)]);
  // Booked tickets that already started (rent and cost changes) count.
  const all = listed.map((p) => ({
    ...p,
    inputs: effectiveInputs(p.inputs, booked.filter((it) => it.propertyId === p.id)),
  }));
  const properties = opts.ids?.length
    ? opts.ids.map((id) => all.find((p) => p.id === id)).filter((p) => p !== undefined)
    : all;
  const owner = opts.name?.trim() || doc?.displayName || email;
  return renderBankOverviewHtml(buildBankOverview(properties, owner ?? null));
}

export async function htmlToPdf(html: string): Promise<Uint8Array<ArrayBuffer>> {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({ format: "A4", landscape: true, printBackground: true, preferCSSPageSize: true });
    return new Uint8Array(pdf);
  } finally {
    await browser.close();
  }
}

export function pdfFileName(): string {
  return `Immotrim-Portfoliouebersicht-${new Date().toISOString().slice(0, 10)}.pdf`;
}
