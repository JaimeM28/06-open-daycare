import { postCategories } from "@/app/data/posts";
import { isRoomId } from "@/app/lib/rooms/model";
import { MAX_PHOTO_BYTES, MAX_POST_PHOTOS, MAX_POST_TEXT, photoMimeTypes, type PostPayload } from "./model";

export function validatePostPayload(value: unknown): value is PostPayload {
  if (!value || typeof value !== "object") return false;
  const payload = value as PostPayload;
  return typeof payload.text === "string" && payload.text === payload.text.trim() && payload.text.length > 0 &&
    Array.from(payload.text).length <= MAX_POST_TEXT && typeof payload.type === "string" && Object.hasOwn(postCategories, payload.type) &&
    Array.isArray(payload.childIds) && (payload.mode === "room" ? isRoomId(payload.roomId ?? "") && payload.childIds.length === 0 :
      payload.mode === "children" && payload.roomId === null &&
      payload.childIds.length > 0 && payload.childIds.every(isRoomId)) &&
    Array.isArray(payload.photos) && payload.photos.length <= MAX_POST_PHOTOS && payload.photos.every((photo) =>
      photo && photoMimeTypes.includes(photo.mimeType) && typeof photo.sourceHash === "string" && /^[a-f0-9]{64}$/.test(photo.sourceHash));
}

export function getRecipientSuffix(id: string, recipients: { id: string }[]) {
  let length = 6;
  while (recipients.some((other) => other.id !== id && other.id.slice(-length) === id.slice(-length))) length += 1;
  return id.slice(-length);
}

export function validatePhotoFiles(files: File[]): string | null {
  if (files.length > MAX_POST_PHOTOS) return "Podés adjuntar hasta cinco imágenes.";
  if (files.some((file) => !photoMimeTypes.some((mime) => mime === file.type))) return "Usá imágenes JPG, PNG o WebP.";
  if (files.some((file) => file.size < 1 || file.size > MAX_PHOTO_BYTES)) return "Cada imagen debe ocupar entre 1 byte y 5 MB.";
  return null;
}
