import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getRoomLabels } from "@/app/lib/rooms/model";
import type { FeedCursor, FeedPage, PostCommandResult, RecipientOptions } from "./model";

export async function postCommand(client: SupabaseClient, command: string, id: string | null, payload: object = {}): Promise<PostCommandResult> {
  const { data, error } = await client.rpc("post_command", { p_command: command, p_id: id, p_payload: payload })
    .abortSignal(AbortSignal.timeout(10_000));
  if (error || !data || typeof data.ok !== "boolean") throw new Error("No pudimos confirmar la operación.");
  return data;
}

export async function readFeed(client: SupabaseClient, cursor: FeedCursor | null = null): Promise<FeedPage> {
  const { data, error } = await client.rpc("post_feed", { p_before: cursor?.createdAt ?? null, p_before_id: cursor?.id ?? null })
    .abortSignal(AbortSignal.timeout(5000));
  if (error || !data || !Array.isArray(data.items)) throw new Error("No pudimos cargar las publicaciones. Reintentá en unos momentos.");
  return data;
}

export async function readPostRecipients(client: SupabaseClient, daycareId: string): Promise<RecipientOptions> {
  const [roomsResult, childrenResult] = await Promise.all([
    client.from("rooms").select("id,daycare_id,name,created_at").eq("daycare_id", daycareId).order("name").order("id").abortSignal(AbortSignal.timeout(5000)),
    client.from("children").select("id,full_name,room_id,photo_consent,rooms!inner(daycare_id)")
      .eq("status", "active").eq("rooms.daycare_id", daycareId).order("full_name").order("id").abortSignal(AbortSignal.timeout(5000)),
  ]);
  if (roomsResult.error || childrenResult.error) throw new Error("No pudimos cargar los destinatarios.");
  const labels = getRoomLabels(roomsResult.data ?? []);
  return {
    rooms: (roomsResult.data ?? []).map((room) => ({ id: room.id, name: labels.get(room.id) ?? room.name })),
    children: (childrenResult.data ?? []).map((child) => ({ id: child.id, name: child.full_name, roomId: child.room_id, photoConsent: child.photo_consent })),
  };
}

export async function cleanupOwnPostUploads(client: SupabaseClient) {
  const result = await postCommand(client, "cleanup", null);
  if (!result.ok) return;
  const paths = result.paths ?? [];
  for (let index = 0; index < paths.length; index += 50) {
    const { error } = await client.storage.from("post-photos").remove(paths.slice(index, index + 50));
    if (error) throw new Error("La limpieza de archivos se completará en un próximo intento.");
  }
}
