import type { PhotoDescriptor } from "./model";

export class PostRequestError extends Error {
  constructor(message: string, public uncertain = false) { super(message); }
}

export async function sendPostRequest(url: string, body: object | File) {
  try {
    const response = await fetch(url, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(45_000),
      headers: { "Content-Type": body instanceof File ? body.type : "application/json" },
      body: body instanceof File ? body : JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new PostRequestError(data.error || "No pudimos completar el envío.", Boolean(data.uncertain) || response.status >= 500);
    return data;
  } catch (error) {
    if (error instanceof PostRequestError) throw error;
    throw new PostRequestError("No pudimos confirmar el envío. Revisá el feed antes de repetirlo.", true);
  }
}

export async function describePhoto(file: File): Promise<PhotoDescriptor> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const sourceHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { mimeType: file.type as PhotoDescriptor["mimeType"], sourceHash };
}
