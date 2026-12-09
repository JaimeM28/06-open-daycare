import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { validateChildForm } from "@/app/lib/child-form";
import { isRoomId } from "@/app/lib/rooms/model";
import { getBusinessToday, parseFormDate } from "./dates";
import type { ChildCreationResult, ChildFormValues, ChildRecord, ChildSummary } from "./model";

const summaryColumns = "id,room_id,full_name,birth_date,allergy_tags,parent_children(count),rooms!inner(daycare_id)";
const profileColumns = "id,room_id,full_name,birth_date,enrolled_at,medical_notes,allergy_tags,photo_consent,status,created_at,updated_at,rooms!inner(daycare_id)";

export async function readChildren(client: SupabaseClient, daycareId: string): Promise<ChildSummary[]> {
  const { data, error } = await client.from("children").select(summaryColumns)
    .eq("rooms.daycare_id", daycareId).order("full_name").order("id")
    .abortSignal(AbortSignal.timeout(5000));
  if (error) throw new Error("No pudimos cargar los niños. Reintentá en unos momentos.");
  return data;
}

export async function readChild(client: SupabaseClient, daycareId: string, id: string): Promise<ChildRecord | null> {
  if (!isRoomId(id)) return null;
  const { data, error } = await client.from("children").select(profileColumns)
    .eq("id", id).eq("rooms.daycare_id", daycareId)
    .abortSignal(AbortSignal.timeout(5000)).maybeSingle();
  if (error) throw new Error("No pudimos cargar el perfil. Reintentá en unos momentos.");
  return data;
}

export async function insertChild(client: SupabaseClient, daycareId: string, values: ChildFormValues): Promise<ChildCreationResult> {
  if (!values || typeof values !== "object") return { success: false, error: "Los datos no son válidos." };
  const fields = validateChildForm(values, getBusinessToday());
  if (Object.keys(fields).length) return { success: false, error: "Revisá los campos indicados.", fields };

  try {
    const { data: room, error: roomError } = await client.from("rooms").select("id")
      .eq("id", values.roomId).eq("daycare_id", daycareId).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
    if (roomError) return { success: false, error: "No pudimos verificar la sala. Reintentá en unos momentos." };
    if (!room) return { success: false, error: "La sala ya no está disponible. Actualizá el listado y seleccioná una sala de tu guardería." };

    const { data, error } = await client.from("children").insert({
      room_id: values.roomId, full_name: values.name.trim(),
      birth_date: parseFormDate(values.birthDate), enrolled_at: parseFormDate(values.enrollmentDate),
      medical_notes: values.notes.trim() || null, allergy_tags: [...new Set(values.allergies)], photo_consent: values.photoConsent,
    }).select("id").abortSignal(AbortSignal.timeout(5000)).maybeSingle();
    if (error?.code === "23503") return { success: false, error: "La sala ya no está disponible. Actualizá el listado antes de reintentar." };
    if (error?.code === "23514") return { success: false, error: "Revisá las fechas y las alergias. Los datos no cumplen las condiciones de alta." };
    if (error?.code === "42501") return { success: false, error: "No tenés permiso para agregar niños en esa sala." };
    if (error || !data) return { success: false, error: "No pudimos confirmar el alta. Revisá el listado antes de reintentar." };
    return { success: true };
  } catch {
    return { success: false, error: "No pudimos confirmar el alta. Revisá el listado antes de reintentar." };
  }
}
