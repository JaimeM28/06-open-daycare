import "server-only";

import { requireAccess } from "@/app/lib/auth/access";
import { createClient } from "@/utils/supabase/server";
import { readRooms } from "@/app/lib/rooms/repository";
import { readChild, readChildren } from "./repository";
import type { Family } from "@/app/lib/invitations/model";

export async function getChildrenDirectory() {
  const user = await requireAccess("/ninos");
  const client = await createClient();
  const [children, rooms] = await Promise.all([readChildren(client, user.daycareId), readRooms(client, user.daycareId)]);
  return { children, rooms };
}

export async function getChildProfile(id: string) {
  const user = await requireAccess(`/nino/${id}`);
  const client = await createClient();
  const child = await readChild(client, user.daycareId, id);
  if (!child) return null;
  const rooms = await readRooms(client, user.daycareId);
  const { data: family, error } = await client.rpc("child_family", { p_child: id }).abortSignal(AbortSignal.timeout(5000));
  if (error || !family) throw new Error("No pudimos cargar los familiares. Reintentá en unos momentos.");
  return { child, rooms, family: family as Family };
}
