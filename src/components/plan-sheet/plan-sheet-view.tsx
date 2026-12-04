import type { PlanSheet } from "@/lib/plan-sheet";

/** Scheda del piano, leggibile a schermo e pulita in stampa (anche come PDF) */
export function PlanSheetView({ sheet }: { sheet: PlanSheet }) {
  return (
    <article className="space-y-5 print:space-y-4 print:text-black">
      <header>
        <h1 className="font-display text-4xl font-extrabold uppercase leading-[0.95]">{sheet.name}</h1>
        <p className="mt-2 text-sm text-muted-foreground print:text-neutral-600">
          {sheet.frequency}× a settimana · {sheet.durationWeeks} settimane · {sheet.days.length} giorni
        </p>
        {sheet.description && <p className="mt-2 text-sm">{sheet.description}</p>}
      </header>
      {sheet.days.map((day, i) => (
        <section key={i} className="break-inside-avoid rounded-3xl bg-card p-5 ring-1 ring-border/60 print:rounded-none print:p-0 print:ring-0">
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide print:border-b print:border-neutral-300 print:pb-1">{day.name}</h2>
          {day.run && (
            <div className="mt-2 text-sm">
              <p className="font-semibold">{day.run.summary}</p>
              {day.run.segments.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-muted-foreground print:text-neutral-700">
                  {day.run.segments.map((s, j) => (
                    <li key={j}>{s}</li>
                  ))}
                </ul>
              )}
              {day.run.notes && <p className="mt-1 text-muted-foreground print:text-neutral-700">{day.run.notes}</p>}
            </div>
          )}
          {day.exercises.length > 0 && (
            <table className="mt-2 w-full text-sm">
              <thead className="sr-only print:not-sr-only">
                <tr className="text-left text-xs text-neutral-500">
                  <th className="py-1 font-medium">Esercizio</th>
                  <th className="py-1 font-medium">Serie</th>
                  <th className="py-1 font-medium">Recupero</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 print:divide-neutral-200">
                {day.exercises.map((ex, j) => (
                  <tr key={j} className="align-top">
                    <td className="py-2 pr-3">
                      <span className="font-medium">{ex.name}</span>
                      {ex.notes && <span className="block text-xs text-muted-foreground print:text-neutral-600">{ex.notes}</span>}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 tabular-nums">
                      {ex.target}
                      {ex.rpe ? ` · RPE ${ex.rpe}` : ""}
                    </td>
                    <td className="whitespace-nowrap py-2 tabular-nums text-muted-foreground print:text-neutral-600">{ex.rest ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
      <p className="hidden text-xs text-neutral-500 print:block">Creato con BodyGrowth</p>
    </article>
  );
}
