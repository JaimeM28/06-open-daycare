"use client";

import { useEffect, useRef, useState } from "react";
import { FeedIcon } from "@/app/components/feed/feed-icons";
import { relationshipLabels, type Family } from "@/app/lib/invitations/model";
import { manageParentInvitation } from "@/app/lib/invitations/actions";
import { LinkParentModal } from "./link-parent-modal";

export function LinkedParents({ childId, childName, family }: { childId: string; childName: string; family: Family }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const busy = useRef(false);
  const messageRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => { if (message && !pending) messageRef.current?.focus(); }, [message, pending]);

  async function manage(id: string, operation: "renew" | "retry" | "cancel") {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage("");
    try {
      const result = await manageParentInvitation(id, operation, crypto.randomUUID());
      setMessage(result.message);
    } catch {
      setMessage("No pudimos confirmar el cambio. Actualizá el perfil antes de repetir.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-surface px-[18px] py-4" aria-label="Padres vinculados">
      <h2 className="mb-[14px] text-[12.5px] font-extrabold tracking-[0.8px] text-[#8A7C6D]">
        PADRES VINCULADOS
      </h2>
      <div className="flex flex-col gap-[14px]">
        {family.parents.length === 0 && <p className="text-[14.5px] text-muted">Sin padres vinculados.</p>}
        {family.parents.map((parent) => <div key={parent.id} className="min-w-0 rounded-xl border border-border p-3">
          <p className="break-words text-sm font-extrabold">{parent.name}</p>
          <p className="text-xs text-muted">{relationshipLabels[parent.relationship]} · Vinculado</p>
        </div>)}
        {family.invitations.length > 0 && <h3 className="text-xs font-extrabold text-muted">INVITACIONES</h3>}
        {family.invitations.map((invitation) => <div key={invitation.id} className="min-w-0 space-y-2 rounded-xl border border-border p-3">
          <p className="break-words text-sm font-extrabold">{invitation.name}</p>
          <p className="break-all text-xs text-muted">{invitation.email}</p>
          <p className="text-xs text-muted">{relationshipLabels[invitation.relationship]} · {invitation.status === "cancelled" ? "Cancelada" : invitation.status === "expired" ? "Vencida" : "Pendiente"}</p>
          <p className="text-xs text-muted">Vence: {new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(invitation.expiresAt))}</p>
          {invitation.status === "pending" && <p className="text-xs text-muted">{invitation.deliveryStatus === "accepted" ? "Resend aceptó el envío; entrega no confirmada." : "Envío sin confirmar."}</p>}
          {invitation.status !== "cancelled" && <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => { void manage(invitation.id, "renew"); }} className="cursor-pointer rounded-lg border border-border px-2 py-2 text-xs font-bold disabled:opacity-50">Reenviar</button>
            {invitation.status === "pending" && invitation.deliveryStatus !== "accepted" && <button type="button" disabled={pending} onClick={() => { void manage(invitation.id, "retry"); }} className="cursor-pointer rounded-lg border border-border px-2 py-2 text-xs font-bold disabled:opacity-50">Reintentar envío</button>}
            <button type="button" disabled={pending} onClick={() => { void manage(invitation.id, "cancel"); }} className="cursor-pointer rounded-lg px-2 py-2 text-xs font-bold text-[#C5413A] disabled:opacity-50">Cancelar invitación</button>
          </div>}
        </div>)}
        <p ref={messageRef} tabIndex={-1} role="status" className={message ? "text-sm font-bold" : "sr-only"}>{message}</p>
        <button type="button" disabled={pending} onClick={() => { setMessage(""); setOpen(true); }} className="flex cursor-pointer items-center gap-3 rounded-sm pt-2 text-left focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed border-[#D8CBBA] text-[#B0A290]">
            <FeedIcon name="plus" size={18} strokeWidth={2.2} />
          </span>
          <span className="text-[14.5px] font-extrabold text-[#C5503A]">
            {family.parents.length ? "Vincular otro padre" : "Vincular padre"}
          </span>
        </button>
      </div>
      {open && <LinkParentModal childId={childId} childName={childName} onClose={() => setOpen(false)} onSuccess={(text) => { setOpen(false); setMessage(text); }} />}
    </section>
  );
}
