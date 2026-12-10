import { isRoomId } from "@/app/lib/rooms/model";
import { PostApiError, withPostApi } from "@/app/lib/posts/api";
import { getPostStorageKey } from "@/app/lib/posts/client";

export async function GET(request: Request, context: RouteContext<"/api/posts/photos/[id]">) {
  return withPostApi(request, async (client) => {
    const { id } = await context.params;
    if (!isRoomId(id)) throw new PostApiError("Imagen no disponible.", 404);
    getPostStorageKey();
    const { data: photo, error } = await client.from("post_photos").select("storage_path,mime_type")
      .eq("id", id).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
    if (error) throw new Error("Photo lookup failed");
    if (!photo) throw new PostApiError("Imagen no disponible.", 404);
    const { data, error: downloadError } = await client.storage.from("post-photos").download(photo.storage_path);
    if (downloadError || !data) throw new PostApiError("Imagen no disponible.", 404);
    return new Response(await data.arrayBuffer(), { headers: { "Content-Type": photo.mime_type,
      "Content-Disposition": "inline", "Content-Security-Policy": "default-src 'none'" } });
  });
}
