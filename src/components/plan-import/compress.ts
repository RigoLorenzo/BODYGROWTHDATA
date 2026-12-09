/**
 * Preparazione dei file nel browser, perché la richiesta stia nel limite del
 * server (4 MB): le foto del telefono (5-10 MB) si riducono (lato lungo
 * 2400 px, JPEG); i PDF con testo diventano testo, che pesa pochi KB anche
 * per decine di pagine.
 */
const MAX_SIDE = 2400;
const SMALL_ENOUGH = 1.2 * 1024 * 1024;
const QUALITY = 0.85;

const isRaster = (file: File) => /^image\/(jpeg|png|webp)$/.test(file.type);

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

/** PDF con testo → file di testo con lo stesso nome; scansioni e PDF illeggibili restano PDF */
async function pdfToTextFile(file: File): Promise<File> {
  try {
    const [{ pdfPlanText }, { inflateBrowser }] = await Promise.all([
      import("@/lib/plan-import/pdf"),
      import("@/lib/pdf-text/inflate-browser"),
    ]);
    const { text } = await pdfPlanText(new Uint8Array(await file.arrayBuffer()), inflateBrowser);
    return text ? new File([text], file.name, { type: "text/plain" }) : file;
  } catch {
    return file;
  }
}

export async function prepareFile(file: File): Promise<File> {
  if (isPdf(file)) return pdfToTextFile(file);
  if (!isRaster(file) || file.size <= SMALL_ENOUGH) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    // Formato che il browser non sa aprire: lo valuta il server
    return file;
  }
}
