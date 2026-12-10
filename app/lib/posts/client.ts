import "server-only";

import { createClient } from "@/utils/supabase/server";
import { getSupabaseConfig } from "@/utils/supabase/config";
import { supabaseFetch } from "@/utils/supabase/fetch";

export function getPostStorageKey() {
  const key = process.env.POST_STORAGE_KEY;
  if (!key || !/^[a-f0-9]{64}$/.test(key)) throw new Error("El almacenamiento de publicaciones no está configurado.");
  return key;
}

const postFetch: typeof fetch = (input, init) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  const expected = new URL(getSupabaseConfig().url);
  if (url.origin !== expected.origin) throw new Error("Destino de publicaciones no permitido.");
  const basePath = expected.pathname.replace(/\/$/, "");
  if (!url.pathname.startsWith(`${basePath}/`)) throw new Error("Ruta de publicaciones no permitida.");
  const servicePath = url.pathname.slice(basePath.length);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  if (servicePath.startsWith("/storage/v1/") || servicePath.endsWith("/rpc/post_command")) {
    const key = process.env.POST_STORAGE_KEY;
    if (key && /^[a-f0-9]{64}$/.test(key)) headers.set("x-post-storage-key", key);
  }
  if (!servicePath.startsWith("/storage/v1/")) return supabaseFetch(input, { ...init, headers });
  const timeout = AbortSignal.timeout(20_000);
  return fetch(input, { ...init, headers, cache: "no-store", redirect: "error",
    signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
};

export async function createPostClient() {
  return createClient(postFetch);
}
