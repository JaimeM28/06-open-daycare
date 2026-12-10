import { withPostApi } from "@/app/lib/posts/api";
import { readPostRecipients } from "@/app/lib/posts/repository";

export async function GET(request: Request) {
  return withPostApi(request, async (client, user) => Response.json(await readPostRecipients(client, user.daycareId)));
}
