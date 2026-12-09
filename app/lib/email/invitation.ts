import "server-only";

export type InvitationEmail = { from: string; to: string[]; subject: string; html: string; text: string };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export function buildInvitationEmail(email: string, name: string, daycare: string, id: string, token: string): InvitationEmail {
  if (!process.env.APP_URL || !process.env.RESEND_API_KEY) throw new Error("Email is not configured");
  const origin = new URL(process.env.APP_URL);
  if (origin.origin !== process.env.APP_URL || (origin.protocol !== "https:" && !(origin.hostname === "localhost" && origin.protocol === "http:"))) {
    throw new Error("Invalid application origin");
  }
  const link = `${origin.origin}/activar-cuenta#${id}.${token}`;
  const from = process.env.RESEND_FROM_EMAIL ?? "OpenDayCare <invitaciones@mail.tu-oficio.jaime-miranda.com>";
  return {
    from, to: [email], subject: `Invitación de ${daycare}`,
    text: `Hola ${name}. ${daycare} te invita a vincular tu cuenta de familiar. El enlace vence en 7 días. Abrilo y confirmá la vinculación: ${link}\nSi no esperabas esta invitación, ignorá este correo.`,
    html: `<div lang="es"><h1>Invitación a OpenDayCare</h1><p>Hola ${escapeHtml(name)}.</p><p>${escapeHtml(daycare)} te invita a vincular tu cuenta de familiar.</p><p>El enlace vence en 7 días.</p><p><a href="${escapeHtml(link)}">Aceptar invitación</a></p><p>Si no esperabas esta invitación, ignorá este correo.</p></div>`,
  };
}

export async function sendInvitationEmail(message: InvitationEmail, deliveryId: string): Promise<{ status: "accepted" | "failed" | "unknown"; providerId?: string }> {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `parent-invitation/${deliveryId}` },
      body: JSON.stringify(message), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return { status: response.status >= 500 || response.status === 409 ? "unknown" : "failed" };
    const body = await response.json();
    return typeof body.id === "string" ? { status: "accepted", providerId: body.id } : { status: "unknown" };
  } catch {
    return { status: "unknown" };
  }
}
