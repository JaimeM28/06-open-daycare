import "server-only";

import { requireAccess } from "@/app/lib/auth/access";
import { createClient } from "@/utils/supabase/server";
import { readRooms } from "./repository";

export async function getRooms() {
  const user = await requireAccess("/salas");
  return readRooms(await createClient(), user.daycareId);
}
