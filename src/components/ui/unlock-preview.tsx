import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";

export interface UnlockItem {
  icon: LucideIcon;
  title: string;
  text: string;
}

interface Props {
  title: string;
  intro: string;
  items: UnlockItem[];
  /** Anteprima d'esempio, mostrata sfumata con l'etichetta "Esempio" */
  preview?: React.ReactNode;
  action: { href: string; label: string };
  secondary?: React.ReactNode;
}

/**
 * Pagina ancora vuota: invece di "nessun dato" mostra cosa si sblocca, con
 * un'anteprima d'esempio e un'azione sola per riempirla.
 */
export function UnlockPreview({ title, intro, items, preview, action, secondary }: Props) {
  return (
    <section className="space-y-5 rounded-3xl bg-card p-5 ring-1 ring-border/60" aria-label={title}>
      {preview && (
        <div className="relative overflow-hidden rounded-2xl bg-muted/50 p-4" aria-hidden>
          <span className="absolute right-3 top-3 rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Esempio
          </span>
          <div className="pointer-events-none select-none opacity-60 [filter:blur(0.4px)]">{preview}</div>
        </div>
      )}
      <div>
        <h2 className="font-display text-2xl font-bold uppercase leading-none">{title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{intro}</p>
      </div>
      <ul className="space-y-3">
        {items.map(({ icon: Icon, title: itemTitle, text }) => (
          <li key={itemTitle} className="flex gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted">
              <Icon className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">{itemTitle}</span>
              <span className="block text-sm text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <Link
        href={action.href}
        className="flex min-h-12 w-full items-center justify-center gap-1 rounded-2xl bg-foreground text-sm font-semibold text-background active:opacity-80"
      >
        {action.label} <ChevronRight className="h-4 w-4" aria-hidden />
      </Link>
      {secondary && <div className="text-center text-sm text-muted-foreground">{secondary}</div>}
    </section>
  );
}

/** Numero grande con etichetta, per le anteprime d'esempio */
export function PreviewStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="font-display text-3xl font-bold tabular-nums leading-none">
        {value}
        {unit && <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span>}
      </p>
    </div>
  );
}
