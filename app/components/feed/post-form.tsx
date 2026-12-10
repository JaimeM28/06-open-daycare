"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { postCategories, type PostType } from "@/app/data/posts";
import { describePhoto, PostRequestError, sendPostRequest } from "@/app/lib/posts/browser";
import { MAX_POST_TEXT, type PostDraft, type RecipientOptions, type UploadSlot } from "@/app/lib/posts/model";
import { getRecipientSuffix, validatePhotoFiles } from "@/app/lib/posts/validation";
import { FeedIcon } from "./feed-icons";

const legendClassName = "mb-2.5 block text-[12px] font-extrabold tracking-[0.7px] text-muted";
const controlClassName = "w-full rounded-xl border border-border bg-white px-3 py-2 text-[14px] focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60";
type SelectedPhoto = { id: string; file: File };

function PhotoPreview({ photo, disabled, onRemove }: { photo: SelectedPhoto; disabled: boolean; onRemove: () => void }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(photo.file);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo.file]);
  return <div className="relative size-24">
    {/* La previsualización local no pasa por el optimizador ni sale del navegador. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img ref={image} alt={`Previsualización de ${photo.file.name}`} className="size-24 rounded-xl object-cover" />
    <button type="button" disabled={disabled} onClick={onRemove} aria-label={`Quitar ${photo.file.name}`}
      className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full border border-border bg-white text-foreground disabled:opacity-50">×</button>
  </div>;
}

export function PostForm({ onClose, onPublish, onBusyChange }: { onClose: () => void; onPublish: () => void; onBusyChange: (value: boolean) => void }) {
  const [draft, setDraft] = useState<PostDraft>({ childIds: [], mode: "children", roomId: null, type: "activity", text: "" });
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [options, setOptions] = useState<RecipientOptions | null>(null);
  const [optionsError, setOptionsError] = useState("");
  const [optionsVersion, setOptionsVersion] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [needsReview, setNeedsReview] = useState(false);
  const busyRef = useRef(false);
  const operationId = useRef<string | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/posts/recipients", { cache: "no-store", redirect: "error", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]) })
      .then(async (response) => { if (!response.ok) throw new Error(); return response.json() as Promise<RecipientOptions>; })
      .then((result) => { if (!controller.signal.aborted) setOptions(result); })
      .catch(() => { if (!controller.signal.aborted) setOptionsError("No pudimos cargar los destinatarios."); });
    return () => controller.abort();
  }, [optionsVersion]);

  const recipients = options?.children.filter((child) => draft.mode === "room" ? child.roomId === draft.roomId : draft.childIds.includes(child.id)) ?? [];
  const consentBlocked = recipients.some((child) => !child.photoConsent);
  const roomNames = new Map(options?.rooms.map((room) => [room.id, room.name]) ?? []);

  function setPending(value: boolean) {
    busyRef.current = value;
    setBusy(value);
    onBusyChange(value);
  }

  function showError(message: string) {
    setError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  async function recoverOperation() {
    if (busyRef.current || !operationId.current) return;
    setPending(true);
    try {
      const result = await sendPostRequest(`/api/posts/operations/${operationId.current}`, { command: "abort" });
      if (result.published) { onPublish(); return; }
      operationId.current = null;
      setNeedsReview(false);
      setError("");
    } catch { showError("Todavía no pudimos comprobar el intento. Revisá el feed y reintentá esta comprobación más tarde."); }
    finally { setPending(false); }
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current || needsReview) return;
    if (!recipients.length) { showError("Seleccioná al menos un niño activo o una sala con niños."); return; }
    if (!draft.text.trim() || Array.from(draft.text.trim()).length > MAX_POST_TEXT) { showError("Ingresá una descripción de hasta 3.000 caracteres."); return; }
    const photoError = validatePhotoFiles(photos.map((photo) => photo.file));
    if (photoError || (photos.length > 0 && consentBlocked)) { showError(photoError || "Todos los destinatarios deben tener consentimiento de fotos."); return; }
    setPending(true);
    setError("");
    let prepared = false;
    try {
      setProgress("Preparando la publicación…");
      const descriptors = [];
      for (const photo of photos) descriptors.push(await describePhoto(photo.file));
      const id = operationId.current ?? crypto.randomUUID();
      operationId.current = id;
      const result = await sendPostRequest("/api/posts", { id, payload: { ...draft, text: draft.text.trim(), photos: descriptors } });
      prepared = true;
      if (result.published) { onPublish(); return; }
      for (const upload of result.uploads as UploadSlot[]) {
        setProgress(`Enviando imagen ${upload.position + 1} de ${photos.length}…`);
        await sendPostRequest(`/api/posts/operations/${id}/uploads/${upload.id}`, photos[upload.position].file);
      }
      setProgress("Guardando la publicación…");
      await sendPostRequest(`/api/posts/operations/${id}`, { command: "publish" });
      onPublish();
    } catch (failure) {
      const uncertain = operationId.current !== null && (!(failure instanceof PostRequestError) || failure.uncertain);
      if (uncertain) {
        setNeedsReview(true);
      } else if (prepared && operationId.current) {
        try {
          const result = await sendPostRequest(`/api/posts/operations/${operationId.current}`, { command: "abort" });
          if (result.published) { onPublish(); return; }
          operationId.current = null;
        } catch { setNeedsReview(true); }
      } else { operationId.current = null; }
      showError(failure instanceof Error ? failure.message : "No pudimos completar la publicación.");
    } finally { setProgress(""); setPending(false); }
  }

  return <form noValidate autoComplete="off" onSubmit={handleSubmit} aria-busy={busy}>
    <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-5 sm:px-[26px]">
      <button type="button" disabled={busy} onClick={onClose} className="text-[14px] font-bold text-muted disabled:opacity-50">Cancelar</button>
      <h2 id="create-post-heading" className="text-center font-heading text-[17px] font-semibold">Nueva publicación</h2>
      <button type="submit" disabled={busy || needsReview || !options?.children.length} className="text-[14px] font-extrabold text-[#D9583C] disabled:opacity-50">Publicar</button>
    </header>
    <div className="space-y-5 px-5 py-6 sm:px-[26px]">
      <p ref={errorRef} role={error ? "alert" : undefined} tabIndex={-1} className={error ? "rounded-xl bg-red-50 p-3 text-sm text-red-800" : "sr-only"}>{error}</p>
      {progress && <p role="status" className="text-sm font-bold text-muted">{progress}</p>}
      {needsReview && <div className="space-y-2 rounded-xl border border-border p-3 text-sm">
        <p>El resultado no está confirmado. Revisá el feed antes de iniciar otro intento.</p>
        <a href="/" target="_blank" rel="noopener noreferrer" className="font-bold underline">Abrir el feed en otra pestaña</a>
        <button type="button" disabled={busy} onClick={recoverOperation} className="block font-bold text-accent underline">Revisé el feed: comprobar el intento</button>
      </div>}
      {!options && !optionsError && <p role="status">Cargando destinatarios…</p>}
      {optionsError && <div role="alert"><p>{optionsError}</p><button type="button" onClick={() => { setOptionsError(""); setOptionsVersion((value) => value + 1); }} className="font-bold text-accent">Reintentar</button></div>}
      {options && !options.children.length && <p role="status">No hay niños activos para publicar. Agregá un niño a una sala antes de continuar.</p>}
      <fieldset disabled={busy || needsReview} className="space-y-5 disabled:opacity-70">
        <div>
          <label htmlFor="post-recipient-mode" className={legendClassName}>PARA</label>
          <select id="post-recipient-mode" value={draft.mode} onChange={(event) => setDraft((current) => ({ ...current, mode: event.target.value as PostDraft["mode"], childIds: [], roomId: null }))} className={controlClassName}>
            <option value="children">Seleccionar niños</option><option value="room">Toda una sala</option>
          </select>
          {draft.mode === "room" ? <div className="mt-3">
            <label htmlFor="post-room" className="mb-1 block text-sm font-bold">Sala</label>
            <select id="post-room" value={draft.roomId ?? ""} onChange={(event) => setDraft((current) => ({ ...current, roomId: event.target.value || null }))} className={controlClassName}>
              <option value="">Elegí una sala</option>
              {options?.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
            </select>
            {draft.roomId && recipients.length === 0 && <p className="mt-2 text-sm text-red-800">Esta sala no tiene niños activos.</p>}
          </div> : <div className="mt-3 flex max-h-52 flex-col gap-2 overflow-y-auto">
            {options?.children.map((child) => <label key={child.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-white p-2.5 text-sm">
              <input type="checkbox" name="childIds" value={child.id} checked={draft.childIds.includes(child.id)} onChange={() => setDraft((current) => ({ ...current,
                childIds: current.childIds.includes(child.id) ? current.childIds.filter((id) => id !== child.id) : [...current.childIds, child.id] }))} />
              <span>{child.name}<span className="block text-xs text-muted">{roomNames.get(child.roomId)} · {getRecipientSuffix(child.id, options.children)}</span></span>
            </label>)}
          </div>}
        </div>
        <fieldset><legend className={legendClassName}>TIPO</legend><div className="flex flex-wrap gap-2">
          {(Object.keys(postCategories) as PostType[]).map((type) => <label key={type} className="cursor-pointer">
            <input type="radio" name="type" value={type} checked={draft.type === type} onChange={() => setDraft((current) => ({ ...current, type }))} className="peer sr-only" />
            <span className={`block rounded-full px-3 py-2 text-sm font-bold peer-focus-visible:outline-2 peer-focus-visible:outline-accent ${postCategories[type].className} ${postCategories[type].selectedClassName}`}>{postCategories[type].label}</span>
          </label>)}
        </div></fieldset>
        <div><label htmlFor="post-text" className={legendClassName}>DESCRIPCIÓN</label>
          <textarea id="post-text" required value={draft.text} onChange={(event) => setDraft((current) => ({ ...current, text: event.target.value }))}
            placeholder="Contá cómo le fue hoy…" aria-describedby="post-text-limit" className={`${controlClassName} min-h-[120px] resize-y leading-relaxed`} />
          <p id="post-text-limit" className="mt-1 text-xs text-muted">{Array.from(draft.text).length} / 3.000 caracteres</p>
        </div>
        <section aria-labelledby="post-photos-heading"><h3 id="post-photos-heading" className={legendClassName}>FOTOS OPCIONALES</h3>
          <p className="mb-3 text-xs text-muted">Hasta 5 imágenes JPG, PNG o WebP de 5 MB cada una. Se comprueba el consentimiento de los destinatarios, no quién aparece en las fotos.</p>
          {consentBlocked && <p className="mb-3 text-sm text-red-800">Algún destinatario no tiene consentimiento. Podés publicar solo texto; quitá las imágenes para continuar.</p>}
          <div className="flex flex-wrap gap-3">
            {photos.map((photo) => <PhotoPreview key={photo.id} photo={photo} disabled={busy || needsReview} onRemove={() => setPhotos((current) => current.filter((item) => item.id !== photo.id))} />)}
            <label className="relative flex size-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border bg-white text-muted">
              <FeedIcon name="plus" size={22} /><span className="text-xs">Agregar</span>
              <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={photos.length >= 5 || consentBlocked || busy || needsReview} aria-label="Agregar imágenes"
                className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed" onChange={(event) => {
                  const added = Array.from(event.target.files ?? []);
                  const next = [...photos, ...added.map((file) => ({ id: crypto.randomUUID(), file }))];
                  const nextError = validatePhotoFiles(next.map((photo) => photo.file));
                  if (nextError) showError(nextError); else setPhotos(next);
                  event.target.value = "";
                }} />
            </label>
          </div>
        </section>
      </fieldset>
    </div>
  </form>;
}
