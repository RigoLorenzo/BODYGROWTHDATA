# Eventi di prodotto

Tabella `ProductEvent` (vedi `prisma/schema.prisma`). Elenco degli eventi in `src/lib/events/names.ts`.
Solo nomi e conteggi, mai dati sulla salute. Si cancellano con l'account e sono nell'export dei dati.

| Evento | Da dove | Proprietà |
|---|---|---|
| `app_opened` | client, una volta al giorno per dispositivo | `standalone` (PWA installata), `path` |
| `session_started` | `POST /api/sessions` | `fromPlan`, `workoutType` |
| `session_minimized` | client, freccia "Riduci" della seduta | `doneSets`, `sets` |
| `session_completed` | `POST /api/sessions/[id]/complete`, solo alla prima chiusura | `fromPlan`, `exercises`, `sets` |
| `session_abandoned` | `DELETE /api/sessions/[id]` su una seduta in corso | |

Per aggiungere un evento: nome in `names.ts`, poi `recordEvent()` sul server o `track()` sul client.

## Query utili (Neon → SQL Editor)

Utenti attivi e sedute per settimana:

```sql
SELECT date_trunc('week', "createdAt") AS settimana,
       count(DISTINCT "userId") FILTER (WHERE name = 'app_opened')        AS utenti_attivi,
       count(*) FILTER (WHERE name = 'session_started')                    AS avviate,
       count(*) FILTER (WHERE name = 'session_completed')                  AS concluse,
       count(*) FILTER (WHERE name = 'session_abandoned')                  AS abbandonate
FROM "ProductEvent"
GROUP BY 1 ORDER BY 1 DESC;
```

Quota di aperture dalla PWA installata:

```sql
SELECT round(100.0 * avg(((props->>'standalone')::boolean)::int), 1) AS pct_installata
FROM "ProductEvent"
WHERE name = 'app_opened' AND "createdAt" > now() - interval '30 days';
```

Retention: utenti attivi nella settimana N rispetto alla settimana della prima apertura:

```sql
WITH primo AS (
  SELECT "userId", date_trunc('week', min("createdAt")) AS coorte
  FROM "ProductEvent" WHERE name = 'app_opened' GROUP BY 1
)
SELECT p.coorte,
       (date_part('day', date_trunc('week', e."createdAt") - p.coorte) / 7)::int AS settimana,
       count(DISTINCT e."userId") AS utenti
FROM "ProductEvent" e JOIN primo p USING ("userId")
WHERE e.name = 'app_opened'
GROUP BY 1, 2 ORDER BY 1, 2;
```
