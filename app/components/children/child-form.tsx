"use client";

import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { validateChildForm, type ChildFormErrors, type ChildFormValues } from "@/app/lib/child-form";
import { saveChild } from "@/app/lib/children/actions";
import { formatCalendarDate, getBusinessToday } from "@/app/lib/children/dates";
import { allergyLabels } from "@/app/lib/children/model";
import { getRoomLabels, type Room } from "@/app/lib/rooms/model";
import { FeedIcon } from "@/app/components/feed/feed-icons";

const fieldClassName = "w-full min-w-0 rounded-[14px] border-[1.5px] border-[#EADFD0] bg-white px-4 py-[13px] text-[15px] text-foreground placeholder:text-[#B6A99B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-invalid:border-[#C5413A]";

function FormField({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-2 block text-[12px] font-extrabold tracking-[0.7px] text-muted">{label}</label>
      {children}
      {error && <p id={`${id}-error`} className="mt-2 text-[13px] font-bold text-[#C5413A]">{error}</p>}
    </div>
  );
}

export function ChildForm({ onClose, onSuccess, rooms, today, onPendingChange }: {
  onClose: () => void;
  onSuccess: () => void;
  rooms: Room[];
  today: string;
  onPendingChange: (pending: boolean) => void;
}) {
  const [errors, setErrors] = useState<ChildFormErrors>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const submitted = useRef(false);
  const roomLabels = getRoomLabels(rooms);

  useEffect(() => {
    if (error && !pending) errorRef.current?.focus();
  }, [error, pending]);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitted.current || rooms.length === 0) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const values: ChildFormValues = {
      name: String(formData.get("name") ?? ""),
      birthDate: String(formData.get("birthDate") ?? ""),
      enrollmentDate: String(formData.get("enrollmentDate") ?? ""),
      roomId: String(formData.get("roomId") ?? ""),
      allergies: formData.getAll("allergies").map(String),
      notes: String(formData.get("notes") ?? ""),
      photoConsent: formData.get("photoConsent") === "on",
    };
    const nextErrors = validateChildForm(values, getBusinessToday());
    setErrors(nextErrors);
    setError("");

    const invalidField = Object.keys(nextErrors)[0];
    if (invalidField) {
      form.querySelector<HTMLElement>(`[name="${invalidField}"]`)?.focus();
      return;
    }

    submitted.current = true;
    setPending(true);
    onPendingChange(true);
    try {
      const result = await saveChild(values);
      if (result.success) {
        onSuccess();
        return;
      }
      setErrors(result.fields ?? {});
      setError(result.error);
    } catch {
      setError("No pudimos confirmar el alta. Revisá el listado antes de reintentar.");
    } finally {
      submitted.current = false;
      setPending(false);
      onPendingChange(false);
    }
  }

  return (
    <form noValidate autoComplete="off" onSubmit={handleSubmit} aria-busy={pending}>
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-5 sm:px-[26px]">
        <button type="button" onClick={onClose} disabled={pending} className="cursor-pointer rounded-sm text-[15px] font-bold text-muted focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60">Cancelar</button>
        <h2 id="add-child-heading" className="font-heading text-[18px] font-semibold">Agregar niño</h2>
        <button type="submit" disabled={pending || rooms.length === 0} className="cursor-pointer rounded-sm text-[15px] font-extrabold text-[#D9583C] focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60">{pending ? "Guardando…" : "Guardar"}</button>
      </header>
      <fieldset disabled={pending || rooms.length === 0} className="min-w-0 space-y-[18px] px-5 py-6 sm:px-[26px]">
        <FormField id="child-name" label="NOMBRE COMPLETO" error={errors.name}>
          <input id="child-name" name="name" required placeholder="Ej. Martina López" className={fieldClassName} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "child-name-error" : undefined} />
        </FormField>
        <div className="flex flex-col gap-[14px] sm:flex-row">
          <FormField id="child-birth-date" label="FECHA DE NACIMIENTO" error={errors.birthDate}>
            <input id="child-birth-date" name="birthDate" required placeholder="dd/mm/aaaa" className={fieldClassName} aria-invalid={Boolean(errors.birthDate)} aria-describedby={errors.birthDate ? "child-birth-date-error" : undefined} />
          </FormField>
          <FormField id="child-classroom" label="SALA" error={errors.roomId}>
            <div className="relative">
              <select id="child-classroom" name="roomId" required defaultValue={rooms[0]?.id ?? ""} className={`${fieldClassName} appearance-none pr-10 font-bold`} aria-invalid={Boolean(errors.roomId)} aria-describedby={errors.roomId ? "child-classroom-error" : undefined}>
                {rooms.map((room) => <option key={room.id} value={room.id}>{roomLabels.get(room.id)}</option>)}
              </select>
              <FeedIcon name="chevronDown" size={16} strokeWidth={2.2} className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[#B0A290]" />
            </div>
          </FormField>
        </div>
        <FormField id="child-enrollment-date" label="FECHA DE INGRESO" error={errors.enrollmentDate}>
          <input id="child-enrollment-date" name="enrollmentDate" required defaultValue={formatCalendarDate(today)} placeholder="dd/mm/aaaa" className={fieldClassName} aria-invalid={Boolean(errors.enrollmentDate)} aria-describedby={errors.enrollmentDate ? "child-enrollment-date-error" : undefined} />
        </FormField>
        <fieldset aria-describedby={errors.allergies ? "child-allergies-error" : "child-allergies-hint"} className="min-w-0">
          <legend className="mb-2 text-[12px] font-extrabold tracking-[0.7px] text-muted">ALERGIAS</legend>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(allergyLabels).map(([tag, label]) => <label key={tag} className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-white p-3 text-sm">
              <input type="checkbox" name="allergies" value={tag} className="size-4 shrink-0 accent-[#D9583C]" />{label}
            </label>)}
          </div>
          <p id="child-allergies-hint" className="mt-2 text-xs text-muted">Podés seleccionar varias o ninguna. Describí otras alergias en notas médicas.</p>
          {errors.allergies && <p id="child-allergies-error" className="mt-2 text-sm text-[#C5413A]">{errors.allergies}</p>}
        </fieldset>
        <FormField id="child-notes" label="NOTAS MÉDICAS" error={errors.notes}>
          <textarea id="child-notes" name="notes" placeholder="Indicaciones, medicación, contactos…" aria-invalid={Boolean(errors.notes)} aria-describedby={errors.notes ? "child-notes-error" : undefined} className={`${fieldClassName} min-h-[90px] resize-y leading-[1.5]`} />
        </FormField>
        <label className="flex items-start gap-3 text-sm font-bold">
          <input type="checkbox" name="photoConsent" className="mt-0.5 size-4 shrink-0 accent-[#D9583C]" />
          Hay consentimiento para tomar y compartir fotos.
        </label>
      </fieldset>
      <div className="px-5 pb-5 sm:px-[26px]">
        {rooms.length === 0 && <p className="mb-3 text-sm text-muted">Un administrador debe crear una sala antes de agregar niños.</p>}
        {error && <p ref={errorRef} tabIndex={-1} role="alert" className="mb-3 text-sm font-bold text-[#C5413A]">{error}</p>}
        {pending && <p role="status" className="text-sm text-muted">Guardando niño…</p>}
      </div>
    </form>
  );
}
