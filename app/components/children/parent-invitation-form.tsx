"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { createParentInvitation } from "@/app/lib/invitations/actions";
import { relationshipLabels, validateInvitation } from "@/app/lib/invitations/model";

const fieldClassName = "w-full rounded-[14px] border border-border bg-white px-4 py-3 text-[15px] focus-visible:outline-2 focus-visible:outline-accent";

export function ParentInvitationForm({ childId, onSuccess, onPendingChange }: { childId: string; onSuccess: (message: string) => void; onPendingChange: (pending: boolean) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const submitted = useRef(false);
  const requestId = useRef("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (error && !pending) errorRef.current?.focus(); }, [error, pending]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitted.current) return;
    const data = new FormData(event.currentTarget);
    if (!requestId.current) requestId.current = crypto.randomUUID();
    const input = { childId, requestId: requestId.current, name: String(data.get("name") ?? ""), email: String(data.get("email") ?? ""), relationship: String(data.get("relationship") ?? "") };
    const validationError = validateInvitation(input);
    if (validationError) { setError(validationError); return; }
    submitted.current = true;
    setPending(true);
    onPendingChange(true);
    setError("");
    try {
      const result = await createParentInvitation(input);
      if (result.success) onSuccess(result.message);
      else setError(result.message);
    } catch {
      setError("No pudimos confirmar la operación. Revisá el perfil antes de repetir.");
    } finally {
      submitted.current = false;
      setPending(false);
      onPendingChange(false);
    }
  }

  return <form onSubmit={submit} noValidate autoComplete="off" aria-busy={pending}>
    <fieldset disabled={pending} className="space-y-[18px]">
      <div><label htmlFor="parent-name" className="mb-2 block text-xs font-extrabold text-muted">NOMBRE DEL PADRE/MADRE</label><input id="parent-name" name="name" required maxLength={160} className={fieldClassName} placeholder="Nombre completo" /></div>
      <div><label htmlFor="parent-email" className="mb-2 block text-xs font-extrabold text-muted">EMAIL</label><input id="parent-email" name="email" type="email" required maxLength={254} className={fieldClassName} placeholder="correo@ejemplo.com" /></div>
      <fieldset><legend className="mb-2 text-xs font-extrabold text-muted">PARENTESCO</legend><div className="flex flex-wrap gap-2">
        {Object.entries(relationshipLabels).map(([value, label]) => <label key={value} className="flex items-center gap-2 rounded-full border border-border bg-white px-3 py-2 text-sm font-bold"><input type="radio" name="relationship" value={value} defaultChecked={value === "mother"} className="accent-[#D9583C]" />{label}</label>)}
      </div></fieldset>
      <p className="text-sm text-muted">El correo no incluye el nombre del niño ni datos médicos. El vínculo se confirma cuando el familiar acepta.</p>
      <button type="submit" className="w-full cursor-pointer rounded-[14px] bg-accent p-3 font-extrabold text-white disabled:opacity-60">{pending ? "Enviando…" : "Enviar invitación"}</button>
    </fieldset>
    {error && <p ref={errorRef} tabIndex={-1} role="alert" className="mt-4 text-sm font-bold text-[#C5413A]">{error}</p>}
  </form>;
}
