/**
 * Le foto del telefono pesano anche 5-10 MB: prima di caricarle si
 * riducono (lato lungo 2400 px, JPEG). Il testo di una scheda resta leggibile
 * e la richiesta sta nel limite del server.
 */
const MAX_SIDE = 2400;
const SMALL_ENOUGH = 1.2 * 1024 * 1024;
const QUALITY = 0.85;

const isRaster = (file: File) => /^image\/(jpeg|png|webp)$/.test(file.type);

export async function prepareFile(file: File): Promise<File> {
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
