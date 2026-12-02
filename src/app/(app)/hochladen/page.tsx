"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileText, Loader2, Sparkles, Upload, X } from "lucide-react";
import { TopBar } from "@/components/layout/TopBar";
import { uploadDocument } from "@/lib/document-service";
import { importUploadedDocuments, type ImportActionResult } from "@/lib/import-actions";
import type { PropertyDocument } from "@/lib/types";

const ACCEPTED = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 25 * 1024 * 1024; // matches firebase/storage.rules

const ERRORS: Record<string, string> = {
  limit: "Für diesen Monat sind alle Auswertungen aufgebraucht.",
  not_configured: "Das Auslesen ist gerade nicht eingerichtet.",
  busy: "Die KI ist gerade ausgelastet. Bitte versuche es gleich noch einmal.",
  too_large: "Eine Datei ist zu groß.",
};

// Upload from the computer: drop the documents of one property, Immotrim reads
// them and creates the property. The iPhone app links here.
export default function UploadPage() {
  const input = useRef<HTMLInputElement>(null);
  const [draftId] = useState(() => crypto.randomUUID());
  const [docs, setDocs] = useState<PropertyDocument[]>([]);
  const [uploading, setUploading] = useState(false);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Extract<ImportActionResult, { ok: true }> | null>(null);

  const addFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setResult(null);
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (!ACCEPTED.includes(file.type)) {
          setError(`${file.name}: nur PDF oder Bilder.`);
          continue;
        }
        if (file.size > MAX_BYTES) {
          setError(`${file.name} ist größer als 25 MB.`);
          continue;
        }
        const doc = await uploadDocument(file, { draftId });
        setDocs((prev) => [...prev, doc]);
      }
    } catch {
      setError("Das Hochladen hat nicht geklappt. Bitte versuche es noch einmal.");
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  const read = async () => {
    setError(null);
    setReading(true);
    try {
      const res = await importUploadedDocuments(docs.map((d) => d.id));
      if (res.ok) {
        setResult(res);
        setDocs([]);
      } else {
        setError(ERRORS[res.error] ?? "Das Auslesen hat nicht geklappt. Bitte versuche es noch einmal.");
      }
    } catch {
      setError("Das Auslesen hat nicht geklappt. Bitte versuche es noch einmal.");
    } finally {
      setReading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar title="Dokumente hochladen" />
      <div className="flex-1 p-4 sm:p-6">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
          <div>
            <h1 className="text-xl font-semibold text-[var(--ink)]">Unterlagen einer Immobilie hochladen</h1>
            <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
              Kaufvertrag, Darlehensvertrag, Mietvertrag oder Hausgeldabrechnung. Immotrim liest die Zahlen aus und
              legt die Immobilie an. Sie erscheint danach auch in der App.
            </p>
          </div>

          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
              dragging ? "border-[#6c5ce7] bg-[#6c5ce7]/5" : "border-border hover:border-[#6c5ce7]/50 bg-card"
            }`}
          >
            {uploading ? (
              <Loader2 className="h-7 w-7 animate-spin text-[var(--violet)]" />
            ) : (
              <Upload className="h-7 w-7 text-[var(--violet)]" />
            )}
            <span className="text-sm font-semibold text-foreground">
              {uploading ? "Wird hochgeladen" : "Dateien hierher ziehen oder klicken"}
            </span>
            <span className="text-xs text-muted-foreground">PDF, JPG oder PNG, bis 25 MB pro Datei</span>
          </button>
          <input
            ref={input}
            type="file"
            multiple
            accept={ACCEPTED.join(",")}
            className="hidden"
            onChange={(e) => addFiles(e.target.files)}
          />

          {docs.length > 0 && (
            <div className="flex flex-col gap-2">
              {docs.map((d) => (
                <div key={d.id} className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="flex-1 truncate text-sm text-foreground">{d.file_name}</span>
                  <button
                    type="button"
                    aria-label={`${d.file_name} entfernen`}
                    onClick={() => setDocs((prev) => prev.filter((x) => x.id !== d.id))}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={read}
                disabled={reading || uploading}
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#6c5ce7] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#7b6cf0] disabled:opacity-60"
              >
                {reading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {reading ? "Wird ausgelesen, das dauert bis zu einer Minute" : "Auslesen und Immobilie anlegen"}
              </button>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</p>
          )}

          {result && (
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">„{result.name}“ ist angelegt</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {result.found} Angaben ausgelesen. Prüfe sie kurz und ergänze, was fehlt.
                </p>
                <div className="mt-3 flex flex-wrap gap-4 text-sm font-medium">
                  <Link href={`/property/${result.propertyId}`} className="text-[var(--violet)] hover:underline">
                    Immobilie ansehen
                  </Link>
                  <button type="button" onClick={() => setResult(null)} className="text-muted-foreground hover:text-foreground">
                    Nächste Immobilie hochladen
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
