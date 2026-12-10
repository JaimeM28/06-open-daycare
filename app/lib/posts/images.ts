import "server-only";

import sharp from "sharp";
import { createHash } from "node:crypto";
import { MAX_PHOTO_BYTES, type PhotoMimeType } from "./model";

const formats = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" } as const;

export async function validateAndSanitizeImage(input: Uint8Array, mimeType: PhotoMimeType, sourceHash: string) {
  if (!input.length || input.length > MAX_PHOTO_BYTES || createHash("sha256").update(input).digest("hex") !== sourceHash) {
    throw new Error("La imagen no coincide con la seleccionada o supera los 5 MB.");
  }
  const image = sharp(input, { failOn: "warning", limitInputPixels: 40_000_000, animated: true }).timeout({ seconds: 10 });
  const metadata = await image.metadata();
  if (metadata.format !== formats[mimeType]) throw new Error("El contenido de la imagen no corresponde al formato declarado.");
  // La recodificación completa valida los píxeles y elimina metadatos privados, no solo la cabecera.
  const output = await (metadata.pages && metadata.pages > 1 ? image : image.rotate()).toFormat(formats[mimeType]).toBuffer();
  if (output.length > MAX_PHOTO_BYTES) throw new Error("La imagen procesada supera los 5 MB. Elegí una más pequeña.");
  return output;
}
