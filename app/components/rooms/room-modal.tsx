"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { ModalDialog } from "@/app/components/ui/modal-dialog";
import { saveRoom } from "@/app/lib/rooms/actions";
import { validateRoomName, type Room } from "@/app/lib/rooms/model";

export type RoomModalState = { operation: "create" } | { operation: "rename" | "delete"; room: Room; label: string };

export function RoomModal({ state, onClose, onSuccess }: {
  state: RoomModalState;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const [name, setName] = useState(state.operation === "create" ? "" : state.room.name);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const submitted = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const isDeleting = state.operation === "delete";
  const title = isDeleting ? "Eliminar sala" : state.operation === "create" ? "Crear sala" : "Renombrar sala";

  useEffect(() => {
    if (error && !pending) errorRef.current?.focus();
  }, [error, pending]);

  function close() {
    if (!submitted.current) onClose();
  }

  function showError(message: string) {
    setError(message);
    errorRef.current?.focus();
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitted.current) return;
    if (!isDeleting) {
      const validationError = validateRoomName(name);
      if (validationError) { showError(validationError); return; }
    }
    submitted.current = true;
    setPending(true);
    setError("");
    try {
      const input = state.operation === "create" ? { operation: "create" as const, name }
        : state.operation === "rename" ? { operation: "rename" as const, id: state.room.id, name }
          : { operation: "delete" as const, id: state.room.id };
      const result = await saveRoom(input);
      if (result.success) {
        onSuccess(isDeleting ? "Sala eliminada." : state.operation === "create" ? "Sala creada." : "Nombre actualizado.");
        return;
      }
      showError(result.error);
    } catch {
      showError("No pudimos confirmar el cambio. Actualizá el listado antes de reintentar.");
    } finally {
      submitted.current = false;
      setPending(false);
    }
  }

  return (
    <ModalDialog labelledBy="room-modal-heading" onClose={close} initialFocusId={isDeleting ? "room-cancel" : "room-name"}
      className="m-auto max-h-[90dvh] w-[calc(100%-32px)] max-w-[480px] overflow-y-auto rounded-[24px] border border-border bg-surface p-6 text-foreground shadow-xl backdrop:bg-foreground/30">
      <h2 id="room-modal-heading" className="mb-5 font-heading text-[24px] font-semibold">{title}</h2>
      <form onSubmit={handleSubmit} aria-busy={pending} noValidate>
        {isDeleting ? (
          <p className="mb-5 break-words text-muted">¿Querés eliminar la sala <strong className="text-foreground">{state.label}</strong>? Esta acción no se puede deshacer.</p>
        ) : (
          <div className="mb-5">
            <label htmlFor="room-name" className="mb-2 block text-xs font-extrabold tracking-wide text-muted">NOMBRE DE LA SALA</label>
            <input id="room-name" name="name" value={name} onChange={(event) => setName(event.target.value)} readOnly={pending}
              required aria-invalid={Boolean(error)} aria-describedby={error ? "room-error" : "room-name-hint"}
              className="w-full min-w-0 rounded-[14px] border border-border bg-white px-4 py-3 text-[15px] focus-visible:outline-2 focus-visible:outline-accent aria-invalid:border-[#C5413A]" />
            <p id="room-name-hint" className="mt-2 text-xs text-muted">Hasta 80 caracteres. Los nombres pueden repetirse.</p>
          </div>
        )}
        {error && <p ref={errorRef} id="room-error" role="alert" tabIndex={-1} className="mb-4 text-sm font-bold text-[#C5413A]">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <button id="room-cancel" type="button" onClick={close} disabled={pending}
            className="cursor-pointer rounded-xl border border-border px-4 py-3 font-bold focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60">Cancelar</button>
          <button type="submit" disabled={pending}
            className={`cursor-pointer rounded-xl px-4 py-3 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60 ${isDeleting ? "bg-[#C5413A]" : "bg-foreground"}`}>
            {pending ? "Guardando…" : isDeleting ? "Eliminar sala" : "Guardar"}
          </button>
        </div>
        {pending && <p role="status" className="mt-3 text-sm text-muted">Guardando cambios…</p>}
      </form>
    </ModalDialog>
  );
}
