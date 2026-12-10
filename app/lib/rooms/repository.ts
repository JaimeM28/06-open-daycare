import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isRoomId, validateRoomName, type Room, type RoomMutation, type RoomMutationResult } from "./model";

export async function readRooms(client: SupabaseClient, daycareId: string): Promise<Room[]> {
  const { data, error } = await client.from("rooms").select("id,daycare_id,name,created_at")
    .eq("daycare_id", daycareId).order("name").order("created_at").order("id")
    .abortSignal(AbortSignal.timeout(5000));
  if (error) throw new Error("No pudimos cargar las salas. Reintentá en unos momentos.");
  return data;
}

export async function mutateRoom(client: SupabaseClient, daycareId: string, input: RoomMutation): Promise<RoomMutationResult> {
  if (!input || !["create", "rename", "delete"].includes(input.operation)) {
    return { success: false, error: "La operación no es válida." };
  }
  if (input.operation !== "create" && !isRoomId(input.id)) {
    return { success: false, error: "La sala no es válida." };
  }
  if (input.operation !== "delete") {
    const error = validateRoomName(input.name);
    if (error) return { success: false, error };
  }

  try {
    const table = client.from("rooms");
    const query = input.operation === "create"
      ? table.insert({ daycare_id: daycareId, name: input.name.trim() })
      : input.operation === "rename"
        ? table.update({ name: input.name.trim() }).eq("id", input.id).eq("daycare_id", daycareId)
        : table.delete().eq("id", input.id).eq("daycare_id", daycareId);
    const { data, error } = await query.select("id").abortSignal(AbortSignal.timeout(5000)).maybeSingle();
    if (error?.code === "23503") {
      return { success: false, error: "No se puede eliminar una sala con niños o publicaciones asociadas." };
    }
    if (error) return { success: false, error: "No pudimos confirmar el cambio. Actualizá el listado antes de reintentar." };
    if (!data) return { success: false, error: "La sala ya no está disponible o no tenés permiso para modificarla." };
    return { success: true };
  } catch {
    return { success: false, error: "No pudimos confirmar el cambio. Actualizá el listado antes de reintentar." };
  }
}
