import type { Inflate } from "./document";

/**
 * DecompressionStream del browser (iOS 16.4+, Chrome 80+). Se lo stream ha
 * byte in coda o è troncato, tiene quanto decompresso fino all'errore.
 */
export const inflateBrowser: Inflate = async (data) => {
  if (typeof DecompressionStream === "undefined") return null;
  const chunks: Uint8Array[] = [];
  try {
    const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
    const reader = stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
  } catch {
    if (chunks.length === 0) return null;
  }
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
};
