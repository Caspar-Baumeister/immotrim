import "server-only";
import { randomUUID } from "node:crypto";
import { userRef } from "@/lib/data/users";
import { adminBucket } from "@/lib/firebase/admin";
import { dropPropertyFromTickets } from "@/lib/data/tickets";
import type { Property, PropertyDocument, PropertyInputs } from "@/lib/types";

// A user's properties and documents by uid, for callers that authenticate
// themselves (the iPhone app's Bearer routes, the upload page). Same layout as
// the website's server actions: users/{uid}/properties/{id} and
// users/{uid}/documents/{id}, files under users/{uid}/documents/{id}/…

const properties = (uid: string) => userRef(uid).collection("properties");
const documents = (uid: string) => userRef(uid).collection("documents");

// JSON round trip drops undefined fields (Firestore rejects them nested).
const plain = (inputs: PropertyInputs) => JSON.parse(JSON.stringify(inputs)) as PropertyInputs;

export function toProperty(uid: string, id: string, d: FirebaseFirestore.DocumentData): Property {
  return {
    id,
    user_id: uid,
    name: d.name ?? "",
    address: d.address ?? null,
    inputs: d.inputs as PropertyInputs,
    created_at: d.created_at,
    updated_at: d.updated_at,
  };
}

export function toDocument(uid: string, id: string, d: FirebaseFirestore.DocumentData): PropertyDocument {
  return {
    id,
    user_id: uid,
    property_id: d.property_id ?? null,
    draft_id: d.draft_id ?? null,
    doc_type: d.doc_type ?? null,
    file_name: d.file_name,
    file_path: d.file_path,
    mime_type: d.mime_type ?? null,
    size_bytes: d.size_bytes ?? null,
    created_at: d.created_at,
  };
}

export async function listProperties(uid: string): Promise<Property[]> {
  const q = await properties(uid).orderBy("created_at", "asc").get();
  return q.docs.map((d) => toProperty(uid, d.id, d.data()));
}

export async function getPropertyFor(uid: string, id: string): Promise<Property | null> {
  const snap = await properties(uid).doc(id).get();
  return snap.exists ? toProperty(uid, snap.id, snap.data()!) : null;
}

export async function createPropertyFor(
  uid: string,
  input: { name: string; address: string | null; inputs: PropertyInputs },
): Promise<Property> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const data = {
    name: input.name.trim(),
    address: input.address?.trim() || null,
    inputs: plain(input.inputs),
    created_at: now,
    updated_at: now,
  };
  await properties(uid).doc(id).set(data);
  return toProperty(uid, id, data);
}

export async function updatePropertyFor(
  uid: string,
  id: string,
  input: { name: string; address: string | null; inputs: PropertyInputs },
): Promise<Property | null> {
  const ref = properties(uid).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const patch = {
    name: input.name.trim(),
    address: input.address?.trim() || null,
    inputs: plain(input.inputs),
    updated_at: new Date().toISOString(),
  };
  await ref.update(patch);
  return toProperty(uid, id, { ...snap.data(), ...patch });
}

// Deletes the property together with its documents and their files.
export async function deletePropertyFor(uid: string, id: string): Promise<void> {
  const docs = await documents(uid).where("property_id", "==", id).get();
  const bucket = adminBucket();
  await Promise.all(
    docs.docs.map(async (d) => {
      await bucket.file(d.get("file_path")).delete({ ignoreNotFound: true }).catch(() => {});
      await d.ref.delete();
    }),
  );
  await properties(uid).doc(id).delete();
  await dropPropertyFromTickets(uid, id);
}

export async function listDocumentsFor(uid: string, propertyId: string): Promise<PropertyDocument[]> {
  const q = await documents(uid).where("property_id", "==", propertyId).get();
  return q.docs
    .map((d) => toDocument(uid, d.id, d.data()))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getDocumentFor(uid: string, id: string): Promise<PropertyDocument | null> {
  const snap = await documents(uid).doc(id).get();
  return snap.exists ? toDocument(uid, snap.id, snap.data()!) : null;
}

export type RegisterInput = {
  id: string;
  fileName: string;
  filePath: string;
  mimeType: string | null;
  size: number;
  propertyId: string | null;
};

// Records a file the client just uploaded to users/{uid}/documents/{id}/…
export async function registerDocumentFor(uid: string, input: RegisterInput): Promise<PropertyDocument> {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(input.id)) throw new Error("bad_id");
  if (!input.filePath.startsWith(`users/${uid}/documents/${input.id}/`)) throw new Error("forbidden");
  const [exists] = await adminBucket().file(input.filePath).exists();
  if (!exists) throw new Error("missing_file");
  const data = {
    property_id: input.propertyId,
    draft_id: null,
    doc_type: null,
    file_name: input.fileName.slice(0, 200),
    file_path: input.filePath,
    mime_type: input.mimeType,
    size_bytes: input.size,
    created_at: new Date().toISOString(),
  };
  await documents(uid).doc(input.id).set(data);
  return toDocument(uid, input.id, data);
}

export async function attachDocumentsFor(uid: string, ids: string[], propertyId: string): Promise<void> {
  await Promise.all(
    ids.map(async (id) => {
      const ref = documents(uid).doc(id);
      if ((await ref.get()).exists) await ref.update({ property_id: propertyId, draft_id: null });
    }),
  );
}

export async function deleteDocumentFor(uid: string, id: string): Promise<void> {
  const ref = documents(uid).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return;
  await adminBucket().file(snap.get("file_path")).delete({ ignoreNotFound: true }).catch(() => {});
  await ref.delete();
}
