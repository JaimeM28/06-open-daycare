import { isRoomId } from "@/app/lib/rooms/model";
import { PostApiError, readPostJson, requirePostSuccess, withPostApi } from "@/app/lib/posts/api";
import { cleanupOwnPostUploads, postCommand } from "@/app/lib/posts/repository";

export async function POST(request: Request, context: RouteContext<"/api/posts/operations/[id]">) {
  return withPostApi(request, async (client) => {
    const { id } = await context.params;
    const input = await readPostJson(request) as { command?: unknown };
    if (!isRoomId(id) || !input || !["publish", "abort"].includes(String(input.command))) throw new PostApiError("Operación no válida.");
    const result = requirePostSuccess(await postCommand(client, String(input.command), id));
    if (result.abandoned) await cleanupOwnPostUploads(client).catch(() => undefined);
    return Response.json({ published: result.published ?? false, abandoned: result.abandoned ?? false, id: result.id });
  }, true);
}
