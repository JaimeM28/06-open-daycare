import "server-only";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getDaycareName(): Promise<string | null> {
  const baseUrl = process.env.SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  const daycareId = process.env.DAYCARE_ID?.trim();

  if (!baseUrl || !secretKey || !daycareId || !uuidPattern.test(daycareId)) {
    return null;
  }

  try {
    const url = new URL(baseUrl);

    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
      return null;
    }

    url.pathname = `${url.pathname.replace(/\/$/, "")}/rest/v1/daycares`;
    url.search = new URLSearchParams({
      select: "name",
      id: `eq.${daycareId}`,
      limit: "1",
    }).toString();
    url.hash = "";

    const response = await fetch(url, {
      headers: { apikey: secretKey },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) return null;

    const data: unknown = await response.json();

    if (!Array.isArray(data) || data.length !== 1) return null;

    const daycare: unknown = data[0];

    if (!daycare || typeof daycare !== "object" || !("name" in daycare)) return null;

    return typeof daycare.name === "string" ? daycare.name.trim() || null : null;
  } catch {
    return null;
  }
}
