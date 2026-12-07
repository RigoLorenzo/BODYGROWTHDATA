/** Ricostruisce la query di una pagina (searchParams di Next) per un reindirizzamento */
export function toQuery(params: Record<string, string | string[] | undefined>, overrides: Record<string, string> = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value == null) continue;
    for (const v of Array.isArray(value) ? value : [value]) query.append(key, v);
  }
  for (const [key, value] of Object.entries(overrides)) query.set(key, value);
  const text = query.toString();
  return text ? `?${text}` : "";
}

/**
 * Destinazione dopo un passaggio intermedio (consenso, login): solo percorsi
 * interni. Rifiuta "//host", "/\host" e schemi, che porterebbero fuori dall'app.
 */
export function safeNext(next: unknown, fallback = "/dashboard"): string {
  if (typeof next !== "string" || !next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\") || /[\u0000-\u001f]/.test(next)) return fallback;
  return next;
}
