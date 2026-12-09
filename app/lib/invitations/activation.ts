"use server";

import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/utils/supabase/admin";
import { getSupabaseConfig } from "@/utils/supabase/config";
import { supabaseFetch } from "@/utils/supabase/fetch";
import { hashInvitationToken } from "./crypto";
import { invitationCommand } from "./repository";
import { commandMessage, type InvitationResult } from "./model";

function parseCredential(value: unknown) {
  if (typeof value !== "string") return null;
  const match = /^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.([A-Za-z0-9_-]{43})$/.exec(value);
  return match ? { id: match[1], hash: hashInvitationToken(match[2]) } : null;
}

export async function inspectParentInvitation(credential: string): Promise<{ success: boolean; message: string; name?: string; daycare?: string }> {
  const parsed = parseCredential(credential);
  if (!parsed) return { success: false, message: "El enlace no es válido. Abrí el enlace completo del correo." };
  try {
    const result = await invitationCommand("inspect", null, parsed.id, null, { hash: parsed.hash });
    return result.ok ? { success: true, message: "", name: result.name, daycare: result.daycare }
      : { success: false, message: commandMessage(result.code) };
  } catch {
    return { success: false, message: "No pudimos comprobar la invitación. Reintentá en unos momentos." };
  }
}

export async function acceptParentInvitation(credential: string, password: string, confirmation: string): Promise<InvitationResult> {
  const parsed = parseCredential(credential);
  if (!parsed || typeof password !== "string" || !password || password.length > 128) return { success: false, message: "Revisá el enlace y la contraseña." };
  const { url, publishableKey } = getSupabaseConfig();
  const client = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: supabaseFetch },
  });
  try {
    const prepared = await invitationCommand("prepare", null, parsed.id, null, { hash: parsed.hash });
    if (!prepared.ok) return { success: false, message: commandMessage(prepared.code) };
    if (!prepared.email || !prepared.daycareId || !prepared.name) throw new Error("Incomplete invitation");
    if (!prepared.existing) {
      if (password.length < 8 || password !== confirmation) return { success: false, message: "Para crear tu cuenta, elegí una contraseña de al menos 8 caracteres y repetila." };
      // Si Auth confirmó una creación cuya respuesta se perdió, el login recupera la misma cuenta sin cambiar su contraseña.
      await createAdminClient().auth.admin.createUser({
        email: prepared.email, password, email_confirm: true,
        app_metadata: { role: "parent", daycare_id: prepared.daycareId }, user_metadata: { full_name: prepared.name },
      });
    }
    const { data, error } = await client.auth.signInWithPassword({ email: prepared.email, password });
    if (error || !data.user) return { success: false, message: "No pudimos confirmar la cuenta. Revisá la contraseña o consultá con la administración." };
    const result = await invitationCommand("accept", data.user.id, parsed.id, null, { hash: parsed.hash });
    return result.ok ? { success: true, message: "Vinculación confirmada. Tu cuenta quedó asociada al niño. El portal de familias todavía no está disponible." }
      : { success: false, message: commandMessage(result.code) };
  } catch {
    return { success: false, message: "No pudimos confirmar la vinculación. Reintentá con la misma contraseña; no se reemplazará una cuenta existente." };
  } finally {
    await client.auth.signOut({ scope: "local" }).catch(() => {});
  }
}
