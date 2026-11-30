import "server-only";
import { GoogleGenAI } from "@google/genai";
import { getMonthlyUsage, consumeMonthlyUsage } from "@/lib/data/users";
import { extractFromDocs } from "@/lib/extraction/core";
import { buildPatch, FIELD_ORDER } from "@/features/property-input/extraction-apply";
import type { ExtractedFieldKey, ExtractedFields } from "@/features/property-input/extraction-types";
import {
  attachDocumentsFor,
  createPropertyFor,
  getDocumentFor,
  getPropertyFor,
  updatePropertyFor,
} from "@/lib/data/portfolio";
import type { Property, PropertyInputs } from "@/lib/types";

// Upload → read → property. The caller has already uploaded and registered the
// documents. Gemini reads them; the values found either create a new property
// or are written into an existing one, and the documents are attached to it.

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Start of a property built only from documents: nothing is assumed that the
// documents did not say, so missing numbers stay 0 and show up as gaps.
function emptyInputs(): PropertyInputs {
  return {
    kaufpreis: 0,
    nebenkosten: { grunderwerbsteuerPct: 6, notarGrundbuchPct: 1.5, maklerprovisionPct: 0, sonstigePct: 0 },
    eigenanteil: 0,
    zins: 0,
    tilgung: 0,
    zinsbindung: 10,
    loanStartDate: currentMonth(),
    kaltmiete: 0,
    nichtUmlagefaehig: 0,
    leerstand: 0,
    ruecklagen: 0,
  };
}

export type ImportResult =
  | { ok: true; property: Property; created: boolean; applied: ExtractedFieldKey[]; fields: ExtractedFields }
  | { ok: false; status: number; error: string };

// Reads documents without saving anything: the app shows the values for review
// on an existing property and saves what the user picks.
export async function extractDocuments(
  uid: string,
  documentIds: string[],
  opts: { plus: boolean },
): Promise<{ ok: true; fields: ExtractedFields } | { ok: false; status: number; error: string }> {
  const ids = [...new Set(documentIds)].slice(0, 10);
  if (ids.length === 0) return { ok: false, status: 400, error: "no_documents" };
  const docs = (await Promise.all(ids.map((id) => getDocumentFor(uid, id)))).filter((d) => d !== null);
  if (docs.length !== ids.length) return { ok: false, status: 404, error: "document_not_found" };
  const { used, limit } = await getMonthlyUsage(uid, opts.plus);
  if (used >= limit) return { ok: false, status: 429, error: "limit" };
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { ok: false, status: 503, error: "not_configured" };
  const result = await extractFromDocs(
    new GoogleGenAI({ apiKey }),
    uid,
    docs.map((d) => ({ path: d.file_path, name: d.file_name })),
    "property",
  );
  if (!result.ok) return { ok: false, status: result.status, error: result.code };
  if (!result.empty) await consumeMonthlyUsage(uid);
  return { ok: true, fields: result.fields as ExtractedFields };
}

export async function importDocuments(
  uid: string,
  documentIds: string[],
  propertyId: string | null,
  opts: { plus: boolean },
): Promise<ImportResult> {
  const ids = [...new Set(documentIds)].slice(0, 10);
  if (ids.length === 0) return { ok: false, status: 400, error: "no_documents" };

  const docs = (await Promise.all(ids.map((id) => getDocumentFor(uid, id)))).filter((d) => d !== null);
  if (docs.length !== ids.length) return { ok: false, status: 404, error: "document_not_found" };

  const existing = propertyId ? await getPropertyFor(uid, propertyId) : null;
  if (propertyId && !existing) return { ok: false, status: 404, error: "property_not_found" };

  const { used, limit } = await getMonthlyUsage(uid, opts.plus);
  if (used >= limit) return { ok: false, status: 429, error: "limit" };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { ok: false, status: 503, error: "not_configured" };

  const result = await extractFromDocs(
    new GoogleGenAI({ apiKey }),
    uid,
    docs.map((d) => ({ path: d.file_path, name: d.file_name })),
    "property",
  );
  if (!result.ok) return { ok: false, status: result.status, error: result.code };
  if (!result.empty) await consumeMonthlyUsage(uid);

  const fields = result.fields as ExtractedFields;
  const applied = FIELD_ORDER.filter((k) => fields[k] !== undefined);
  const base = existing
    ? { name: existing.name, address: existing.address ?? "", inputs: existing.inputs }
    : { name: "", address: "", inputs: emptyInputs() };
  const patch = buildPatch(applied, fields, base);
  const inputs = { ...base.inputs, ...(patch.inputs ?? {}) } as PropertyInputs;
  // An existing property keeps its name and, if it has one, its address.
  const address = existing?.address || patch.address || "";
  const name =
    existing?.name ||
    patch.name ||
    address.split(",")[0]?.trim() ||
    inputs.report?.stadt ||
    "Neue Immobilie";

  let property: Property | null;
  if (existing) {
    property = await updatePropertyFor(uid, existing.id, { name, address: address || null, inputs });
    if (!property) return { ok: false, status: 404, error: "property_not_found" };
  } else {
    property = await createPropertyFor(uid, { name, address: address || null, inputs });
  }
  await attachDocumentsFor(uid, ids, property.id);
  return { ok: true, property, created: !existing, applied, fields };
}
