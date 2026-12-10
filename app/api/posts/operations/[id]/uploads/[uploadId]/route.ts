import { isRoomId } from "@/app/lib/rooms/model";
import { PostApiError, readLimitedBody, requirePostSuccess, withPostApi } from "@/app/lib/posts/api";
import { getPostStorageKey } from "@/app/lib/posts/client";
import { validateAndSanitizeImage } from "@/app/lib/posts/images";
import { MAX_PHOTO_BYTES } from "@/app/lib/posts/model";
import { postCommand } from "@/app/lib/posts/repository";

export async function POST(request: Request, context: RouteContext<"/api/posts/operations/[id]/uploads/[uploadId]">) {
  return withPostApi(request, async (client) => {
    const { id, uploadId } = await context.params;
    if (!isRoomId(id) || !isRoomId(uploadId)) throw new PostApiError("Imagen no válida.");
    getPostStorageKey();
    const slot = requirePostSuccess(await postCommand(client, "upload", id, { uploadId }));
    if (slot.published || slot.verified) return Response.json({ ok: true });
    if (!slot.path || !slot.mimeType || !slot.sourceHash) throw new PostApiError("No se pudo preparar la imagen.");
    const input = await readLimitedBody(request, MAX_PHOTO_BYTES);
    let image: Buffer;
    try { image = await validateAndSanitizeImage(input, slot.mimeType, slot.sourceHash); }
    catch { throw new PostApiError("La imagen no es válida, está dañada o supera los límites de procesamiento. Usá JPG, PNG o WebP de hasta 5 MB y 40 megapíxeles."); }
    const { error } = await client.storage.from("post-photos").upload(slot.path, image, { contentType: slot.mimeType, cacheControl: "0", upsert: false });
    if (error) throw new Error("Upload could not be confirmed");
    requirePostSuccess(await postCommand(client, "verify", id, { uploadId, size: image.length }));
    return Response.json({ ok: true });
  }, true);
}
