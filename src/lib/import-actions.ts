"use server";

import { verifySession } from "@/lib/dal";
import { importDocuments } from "@/lib/import-documents";

export type ImportActionResult =
  | { ok: true; propertyId: string; name: string; created: boolean; found: number }
  | { ok: false; error: string };

// The upload page: reads the documents the browser just uploaded and creates a
// property from them. Gets the Plus reading quota while the app is free.
export async function importUploadedDocuments(documentIds: string[]): Promise<ImportActionResult> {
  const { uid } = await verifySession();
  const result = await importDocuments(uid, documentIds, null, { plus: true });
  if (!result.ok) return { ok: false, error: result.error };
  return {
    ok: true,
    propertyId: result.property.id,
    name: result.property.name,
    created: result.created,
    found: result.applied.length,
  };
}
