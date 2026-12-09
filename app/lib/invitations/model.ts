export const relationshipLabels = { mother: "Mamá", father: "Papá", guardian: "Tutor/a" } as const;
export type Relationship = keyof typeof relationshipLabels;
export type InvitationInput = { childId: string; name: string; email: string; relationship: string; requestId: string };
export type InvitationResult = { success: boolean; message: string; saved?: boolean };
export type Family = {
  parents: { id: string; name: string; relationship: Relationship }[];
  invitations: { id: string; name: string; email: string; relationship: Relationship; status: "pending" | "expired" | "cancelled"; expiresAt: string; deliveryStatus: "pending" | "accepted" | "failed" | "unknown" }[];
};
export type CommandResult = {
  ok: boolean; code?: string; id?: string; sent?: boolean; deliveryId?: string; leaseId?: string; ciphertext?: string;
  name?: string; daycare?: string; email?: string; daycareId?: string; existing?: boolean;
};

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function validateInvitation(input: InvitationInput): string | null {
  if (!input || !isUuid(input.childId) || !isUuid(input.requestId)) return "Los datos de la invitación no son válidos.";
  if (typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 160) return "Ingresá un nombre de hasta 160 caracteres.";
  if (typeof input.email !== "string" || input.email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) return "Ingresá un email válido.";
  if (typeof input.relationship !== "string" || !Object.hasOwn(relationshipLabels, input.relationship)) return "Seleccioná un parentesco válido.";
  return null;
}

export function commandMessage(code?: string): string {
  const messages: Record<string, string> = {
    forbidden: "No tenés permiso para realizar esta operación.", account: "No se puede vincular esta cuenta. Consultá con la administración.",
    duplicate: "Ya hay una invitación pendiente para este email y niño.", linked: "El familiar ya está vinculado a este niño.",
    expired: "La invitación venció. Pedí al personal que la renueve.", cancelled: "La invitación fue cancelada.",
    accepted: "La invitación ya fue aceptada.", cooldown: "Esperá un minuto antes de renovar el enlace.",
    rate: "Se alcanzó el límite de intentos. Reintentá más tarde.", busy: "Hay un envío en curso. Esperá antes de reintentar.",
    renew_required: "El intento anterior es demasiado antiguo. Usá Reenviar para renovar el enlace.",
  };
  return messages[code ?? ""] ?? "La invitación no está disponible. Actualizá la página y revisá su estado.";
}
