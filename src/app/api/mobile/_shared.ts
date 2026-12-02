import "server-only";
import { NextResponse } from "next/server";
import type { PropertyInputs } from "@/lib/types";

// Helpers shared by the iPhone app's routes under /api/mobile.

export const unauthorized = () => NextResponse.json({ error: "unauthorized" }, { status: 401 });
export const badRequest = (error = "bad_request") => NextResponse.json({ error }, { status: 400 });
export const notFound = () => NextResponse.json({ error: "not_found" }, { status: 404 });

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const isNum = (v: unknown) => typeof v === "number" && Number.isFinite(v);

// The app sends the whole inputs object as the website stores it. Only the
// shape the calculations rely on is checked; unknown keys are kept.
export function parsePropertyBody(
  body: Record<string, unknown> | null,
): { name: string; address: string | null; inputs: PropertyInputs } | null {
  if (!body) return null;
  const name = typeof body.name === "string" ? body.name.slice(0, 200) : "";
  const address = typeof body.address === "string" ? body.address.slice(0, 300) : null;
  const inputs = body.inputs as Record<string, unknown> | undefined;
  if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) return null;
  const required = ["kaufpreis", "eigenanteil", "zins", "tilgung", "zinsbindung", "kaltmiete", "nichtUmlagefaehig", "leerstand", "ruecklagen"];
  if (!required.every((k) => isNum(inputs[k]))) return null;
  const nk = inputs.nebenkosten as Record<string, unknown> | undefined;
  if (!nk || !["grunderwerbsteuerPct", "notarGrundbuchPct", "maklerprovisionPct", "sonstigePct"].every((k) => isNum(nk[k]))) {
    return null;
  }
  if (typeof inputs.loanStartDate !== "string") return null;
  if (JSON.stringify(inputs).length > 50_000) return null;
  return { name: name || "Immobilie", address, inputs: inputs as unknown as PropertyInputs };
}
