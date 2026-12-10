import { isRoomId } from "@/app/lib/rooms/model";
import { PostApiError, readPostJson, requirePostSuccess, withPostApi } from "@/app/lib/posts/api";
import { postCommand, readFeed } from "@/app/lib/posts/repository";
import { validatePostPayload } from "@/app/lib/posts/validation";

export async function GET(request: Request) {
  return withPostApi(request, async (client) => {
    const params = new URL(request.url).searchParams;
    const id = params.get("id");
    const createdAt = params.get("before");
    if ((id || createdAt) && (!isRoomId(id) || !createdAt || createdAt.length > 40 || !Number.isFinite(Date.parse(createdAt)))) {
      throw new PostApiError("El cursor de publicaciones no es válido.");
    }
    return Response.json(await readFeed(client, id && createdAt ? { id, createdAt } : null));
  });
}

export async function POST(request: Request) {
  return withPostApi(request, async (client) => {
    const input = await readPostJson(request) as { id?: unknown; payload?: unknown };
    if (!input || !isRoomId(input.id) || !validatePostPayload(input.payload)) throw new PostApiError("Revisá los datos de la publicación.");
    const result = requirePostSuccess(await postCommand(client, "prepare", input.id, input.payload));
    return Response.json({ id: result.id, uploads: result.uploads ?? [], published: result.published ?? false });
  }, true);
}
