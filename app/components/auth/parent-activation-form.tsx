"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { acceptParentInvitation, inspectParentInvitation } from "@/app/lib/invitations/activation";

export function ParentActivationForm() {
  const credential = useRef("");
  const submitted = useRef(false);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const [preview, setPreview] = useState<{ success: boolean; message: string; name?: string; daycare?: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    function readLink() {
      if (window.location.hash) credential.current = window.location.hash.slice(1);
      window.history.replaceState(null, "", window.location.pathname);
      void inspectParentInvitation(credential.current).then((result) => {
        setPreview(result);
        setAccepted(false);
        setMessage("");
      });
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, []);

  useEffect(() => {
    if (message && !pending) alertRef.current?.focus();
  }, [message, pending]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitted.current) return;
    const data = new FormData(event.currentTarget);
    submitted.current = true;
    setPending(true);
    setMessage("");
    try {
      const result = await acceptParentInvitation(credential.current, String(data.get("password") ?? ""), String(data.get("confirmation") ?? ""));
      setAccepted(result.success);
      setMessage(result.message);
    } catch {
      setMessage("No pudimos confirmar la vinculación. Reintentá con la misma contraseña.");
    } finally {
      submitted.current = false;
      setPending(false);
    }
  }

  const field = "w-full rounded-xl border border-border bg-white p-3 focus-visible:outline-2 focus-visible:outline-accent";
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-[480px] rounded-3xl border border-border bg-surface p-6 shadow-sm">
        <p className="mb-2 text-sm font-extrabold text-accent">OpenDayCare</p>
        <h1 className="mb-4 font-heading text-[28px] font-semibold">{accepted ? "Vinculación confirmada" : "Aceptar invitación"}</h1>
        {!preview && <p role="status">Comprobando invitación…</p>}
        {preview && !preview.success && <>
          <p role="alert" className="mb-4 text-muted">{preview.message}</p>
          <button type="button" className="rounded-xl border border-border px-4 py-2 font-bold" onClick={() => { void inspectParentInvitation(credential.current).then(setPreview); }}>Reintentar</button>
        </>}
        {preview?.success && !accepted && <>
          <p className="mb-3 break-words text-muted">Hola {preview.name}. {preview.daycare} te invitó a vincular tu cuenta de familiar.</p>
          <p className="mb-5 text-sm text-muted">Si ya tenés cuenta, ingresá tu contraseña actual. Si no, elegí una de al menos 8 caracteres y repetila. Abrir este enlace no acepta la invitación.</p>
          <form onSubmit={submit} aria-busy={pending}>
            <fieldset disabled={pending} className="space-y-4">
              <div><label htmlFor="parent-password" className="mb-2 block text-xs font-extrabold">CONTRASEÑA</label><input id="parent-password" name="password" type="password" autoComplete="current-password" required maxLength={128} className={field} /></div>
              <div><label htmlFor="parent-confirmation" className="mb-2 block text-xs font-extrabold">REPETIR CONTRASEÑA (SOLO SI CREÁS CUENTA)</label><input id="parent-confirmation" name="confirmation" type="password" autoComplete="new-password" maxLength={128} className={field} /></div>
              <button type="submit" className="w-full cursor-pointer rounded-xl bg-accent p-3 font-extrabold text-white disabled:opacity-60">{pending ? "Confirmando…" : "Aceptar y vincular"}</button>
            </fieldset>
          </form>
        </>}
        {message && <p ref={alertRef} tabIndex={-1} role={accepted ? "status" : "alert"} className={`mt-4 text-sm font-bold ${accepted ? "text-foreground" : "text-[#C5413A]"}`}>{message}</p>}
      </section>
    </main>
  );
}
