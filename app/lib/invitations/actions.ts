"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getAccess } from "@/app/lib/auth/access";
import { createClient } from "@/utils/supabase/server";
import { buildInvitationEmail, sendInvitationEmail, type InvitationEmail } from "@/app/lib/email/invitation";
import { encryptInvitation, decryptInvitation, createInvitationToken, hashInvitationToken } from "./crypto";
import { invitationCommand } from "./repository";
import { commandMessage, isUuid, validateInvitation, type InvitationInput, type InvitationResult } from "./model";

async function send(id: string, actorId: string): Promise<InvitationResult> {
  const claim = await invitationCommand("claim", actorId, id);
  if (!claim.ok) return { success: false, saved: true, message: commandMessage(claim.code) };
  if (claim.sent) return { success: true, message: "Resend ya aceptó el envío. La entrega no está confirmada." };
  if (!claim.ciphertext || !claim.deliveryId || !claim.leaseId) throw new Error("Incomplete delivery claim");
  const message: InvitationEmail = JSON.parse(decryptInvitation(claim.ciphertext, id));
  const result = await sendInvitationEmail(message, claim.deliveryId);
  const finished = await invitationCommand("finish", actorId, id, null, { ...result, deliveryId: claim.deliveryId, leaseId: claim.leaseId });
  if (!finished.ok) return { success: false, saved: true, message: "El estado cambió durante el envío. Revisá el perfil antes de reintentar." };
  return result.status === "accepted"
    ? { success: true, message: "Invitación guardada. Resend aceptó el envío; la entrega no está confirmada." }
    : { success: false, saved: true, message: "Invitación guardada, pero no pudimos confirmar el envío. Usá Reintentar envío desde el perfil." };
}

export async function createParentInvitation(input: InvitationInput): Promise<InvitationResult> {
  const error = validateInvitation(input);
  if (error) return { success: false, message: error };
  const access = await getAccess();
  if (access.status !== "allowed") return { success: false, message: "No pudimos autorizar esta operación. Reintentá más tarde." };
  try {
    const id = randomUUID();
    const token = createInvitationToken();
    const email = buildInvitationEmail(input.email.trim().toLowerCase(), input.name.trim(), access.user.daycareName, id, token);
    const result = await invitationCommand("create", access.user.id, id, input.childId, {
      name: input.name.trim(), email: input.email.trim().toLowerCase(), relationship: input.relationship,
      requestId: input.requestId, hash: hashInvitationToken(token), ciphertext: encryptInvitation(JSON.stringify(email), id),
    });
    if (!result.ok || !result.id) return { success: false, message: commandMessage(result.code) };
    const sent = await send(result.id, access.user.id);
    revalidatePath(`/nino/${input.childId}`);
    return sent;
  } catch {
    revalidatePath(`/nino/${input.childId}`);
    return { success: false, message: "No pudimos confirmar la operación. Revisá el perfil antes de repetir; se conservaron tus valores." };
  }
}

export async function manageParentInvitation(id: string, operation: "renew" | "retry" | "cancel", requestId: string): Promise<InvitationResult> {
  if (!isUuid(id) || !isUuid(requestId) || !["renew", "retry", "cancel"].includes(operation)) return { success: false, message: "Los datos no son válidos." };
  const access = await getAccess();
  if (access.status !== "allowed") return { success: false, message: "No pudimos autorizar esta operación." };
  const client = await createClient();
  const { data: invitation, error } = await client.from("invitations").select("child_id,full_name,email").eq("id", id).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
  if (error || !invitation) return { success: false, message: "La invitación no está disponible." };
  try {
    let result: InvitationResult;
    if (operation === "retry") result = await send(id, access.user.id);
    else {
      const token = createInvitationToken();
      const payload = operation === "renew" ? {
        requestId, hash: hashInvitationToken(token), ciphertext: encryptInvitation(JSON.stringify(buildInvitationEmail(invitation.email, invitation.full_name, access.user.daycareName, id, token)), id),
      } : {};
      const changed = await invitationCommand(operation, access.user.id, id, null, payload);
      result = !changed.ok ? { success: false, message: commandMessage(changed.code) }
        : operation === "cancel" ? { success: true, message: "Invitación cancelada. El enlace ya no es válido." }
          : await send(id, access.user.id);
    }
    revalidatePath(`/nino/${invitation.child_id}`);
    return result;
  } catch {
    revalidatePath(`/nino/${invitation.child_id}`);
    return { success: false, message: "No pudimos confirmar el cambio. Revisá el perfil antes de repetir." };
  }
}
