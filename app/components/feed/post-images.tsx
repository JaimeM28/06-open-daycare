"use client";

import { useState } from "react";
import type { PersistentPost } from "@/app/lib/posts/model";

function PostImage({ id, index }: { id: string; index: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <div className="grid min-h-40 place-items-center rounded-xl bg-background p-3 text-center text-sm text-muted">Imagen no disponible. El acceso o el consentimiento pueden haber cambiado.</div>;
  // La ruta comprueba autorización en cada solicitud; no se usa el optimizador con caché.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/posts/photos/${id}`} alt={`Imagen ${index + 1} de la publicación`} loading="lazy" onError={() => setFailed(true)} className="max-h-96 w-full rounded-xl object-contain" />;
}

export function PostImages({ photos, hidden }: { photos: PersistentPost["photos"]; hidden: boolean }) {
  if (hidden) return <p className="mt-3 rounded-xl bg-background p-3 text-sm text-muted">Las imágenes no están disponibles porque cambió el consentimiento de algún destinatario.</p>;
  if (!photos.length) return null;
  return <div className={`mt-3.5 grid gap-2 ${photos.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
    {photos.map((photo, index) => <PostImage key={photo.id} id={photo.id} index={index} />)}
  </div>;
}
