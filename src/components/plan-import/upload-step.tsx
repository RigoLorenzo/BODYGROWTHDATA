"use client";

import { useRef, useState } from "react";
import { FileImage, FileSpreadsheet, FileText, Upload, X } from "lucide-react";
import { PrimaryAction } from "@/components/ui/primary-action";
import { prepareFile } from "./compress";

const ACCEPT = ".pdf,.xlsx,.docx,.csv,.txt,image/jpeg,image/png,image/webp,image/gif";
const MAX_FILES = 6;
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

const sizeLabel = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`);

function FileIcon({ file }: { file: File }) {
  const className = "h-5 w-5 shrink-0 text-muted-foreground";
  if (file.type.startsWith("image/")) return <FileImage className={className} aria-hidden />;
  if (/\.(xlsx|csv)$/i.test(file.name)) return <FileSpreadsheet className={className} aria-hidden />;
  return <FileText className={className} aria-hidden />;
}

/** Scelta dei file: un PDF, un Excel, un Word o fino a 6 foto/screenshot dello stesso piano */
export function UploadStep({ onSubmit, error }: { onSubmit: (files: File[]) => void; error: string | null }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setPreparing(true);
    setLocalError(null);
    const prepared = await Promise.all(Array.from(list).map(prepareFile));
    const next = [...files, ...prepared].slice(0, MAX_FILES);
    if (files.length + prepared.length > MAX_FILES) setLocalError(`Al massimo ${MAX_FILES} file per volta.`);
    setFiles(next);
    setPreparing(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const total = files.reduce((sum, f) => sum + f.size, 0);
  const tooBig = total > MAX_TOTAL_BYTES;
  const message = tooBig
    ? "File troppo grandi da inviare (al massimo 4 MB in tutto). Se è un PDF scansionato, carica solo alcune pagine o le foto."
    : (localError ?? error);

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="flex w-full flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-border bg-muted/40 px-6 py-8 text-center active:bg-muted"
      >
        <Upload className="h-7 w-7 text-muted-foreground" aria-hidden />
        <span className="font-semibold">{files.length ? "Aggiungi altri file" : "Scegli il file del piano"}</span>
        <span className="text-xs text-muted-foreground">PDF, Excel, Word, CSV oppure foto e screenshot (anche più di uno)</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        aria-label="File del piano"
        onChange={(e) => addFiles(e.target.files)}
      />

      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file, i) => (
            <li key={`${file.name}-${i}`} className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3 ring-1 ring-border/60">
              <FileIcon file={file} />
              <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{sizeLabel(file.size)}</span>
              <button
                type="button"
                aria-label={`Togli ${file.name}`}
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
                className="-mr-2 flex h-9 w-9 items-center justify-center rounded-full active:bg-muted"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {message && (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive-strong">
          {message}
        </p>
      )}

      <PrimaryAction onClick={() => onSubmit(files)} disabled={!files.length || tooBig || preparing} loading={preparing}>
        Leggi il piano
      </PrimaryAction>
      <p className="text-center text-xs text-muted-foreground">
        Il file viene letto dall&apos;intelligenza artificiale (Anthropic) e non viene conservato: l&apos;app tiene solo il testo del piano. Non caricare referti o documenti con dati che non servono.
      </p>
    </div>
  );
}
