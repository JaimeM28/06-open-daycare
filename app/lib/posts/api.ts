import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { readAccess, type AccessUser } from "@/app/lib/auth/access-context";
import { createPostClient } from "./client";
import type { PostCommandResult } from "./model";

export class PostApiError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export async function withPostApi(request: Request, handler: (client: SupabaseClient, user: AccessUser) => Promise<Response>, write = false) {
  let response: Response;
  try {
    if (write) {
      const expected = new URL(process.env.APP_URL || request.url).origin;
      if (request.headers.get("origin") !== expected) throw new PostApiError("Origen no permitido.", 403);
    }
    const client = await createPostClient();
    const access = await readAccess(client);
    if (access.status !== "allowed") {
      throw new PostApiError(access.status === "unavailable" ? "No pudimos verificar tu acceso. Reintentá." : "No tenés acceso a esta operación.",
        access.status === "unavailable" ? 503 : access.status === "anonymous" ? 401 : 403);
    }
    response = await handler(client, access.user);
  } catch (error) {
    response = Response.json({ error: error instanceof PostApiError ? error.message : "No pudimos confirmar la operación. Revisá el feed antes de repetirla.",
      uncertain: !(error instanceof PostApiError) }, { status: error instanceof PostApiError ? error.status : 503 });
  }
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Vary", "Cookie");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}

export function requirePostSuccess(result: PostCommandResult) {
  if (result.ok) return result;
  const messages: Record<string, string> = {
    consent: "Todos los destinatarios deben tener consentimiento para adjuntar imágenes.",
    recipients: "Los destinatarios cambiaron o la sala está vacía. Revisá la selección.",
    upload: "Falta confirmar alguna imagen. No se publicó la entrada.",
    configuration: "El almacenamiento de imágenes todavía no está configurado.",
    closed: "Este intento ya no está disponible. Revisá el feed antes de volver a publicar.",
    invalid: "Los datos de la publicación no son válidos.",
    forbidden: "No tenés permiso para completar esta operación.",
  };
  throw new PostApiError(messages[result.code ?? ""] ?? "No pudimos completar la operación.", result.code === "forbidden" ? 403 : 400);
}

export async function readLimitedBody(request: Request, limit: number): Promise<Uint8Array> {
  if (Number(request.headers.get("content-length")) > limit) throw new PostApiError("El archivo o la solicitud supera el tamaño permitido.", 413);
  if (!request.body) throw new PostApiError("La solicitud está vacía.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; void reader.cancel(); }, 15_000);
  try {
    while (true) {
      const part = await reader.read();
      if (timedOut) throw new PostApiError("Se agotó el tiempo de envío.", 408);
      if (part.done) break;
      size += part.value.length;
      if (size > limit) { await reader.cancel(); throw new PostApiError("El archivo o la solicitud supera el tamaño permitido.", 413); }
      chunks.push(part.value);
    }
  } finally { clearTimeout(timer); reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

export async function readPostJson(request: Request): Promise<unknown> {
  const bytes = await readLimitedBody(request, 50_000);
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new PostApiError("La solicitud no contiene datos válidos."); }
}
