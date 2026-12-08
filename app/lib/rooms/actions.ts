"use server";

import { revalidatePath } from "next/cache";
import { getAccess } from "@/app/lib/auth/access";
import { createClient } from "@/utils/supabase/server";
import { mutateRoom } from "./repository";
import type { RoomMutation, RoomMutationResult } from "./model";

export async function saveRoom(input: RoomMutation): Promise<RoomMutationResult> {
  const access = await getAccess();
  if (access.status === "unavailable") {
    return { success: false, error: "No pudimos verificar tu acceso. Reintentá en unos momentos." };
  }
  if (access.status !== "allowed" || access.user.role !== "admin") {
    return { success: false, error: "No tenés permiso para gestionar salas." };
  }

  let result: RoomMutationResult;
  try {
    result = await mutateRoom(await createClient(), access.user.daycareId, input);
  } catch {
    return { success: false, error: "No pudimos confirmar el cambio. Actualizá el listado antes de reintentar." };
  }
  if (result.success) revalidatePath("/salas");
  return result;
}
