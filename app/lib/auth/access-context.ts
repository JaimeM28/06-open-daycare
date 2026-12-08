import "server-only";

import { isAuthError, type SupabaseClient } from "@supabase/supabase-js";

export type AccessUser = {
  id: string;
  fullName: string;
  role: "staff" | "admin";
  daycareId: string;
  daycareName: string;
};

export type AccessResult =
  | { status: "allowed"; user: AccessUser }
  | { status: "anonymous" | "denied" | "unavailable" };

export function isAuthUnavailable(error: unknown) {
  return !isAuthError(error) || error.name === "AuthRetryableFetchError" ||
    error.status === 0 || error.status === 429 || (error.status ?? 0) >= 500;
}

export async function readIdentity(client: SupabaseClient): Promise<
  { status: "verified"; userId: string } | { status: "anonymous" | "unavailable" }
> {
  try {
    const { data, error } = await client.auth.getClaims();
    if (error) return { status: isAuthUnavailable(error) ? "unavailable" : "anonymous" };
    const userId = data?.claims.sub;
    return typeof userId === "string" ? { status: "verified", userId } : { status: "anonymous" };
  } catch (error) {
    return { status: isAuthUnavailable(error) ? "unavailable" : "anonymous" };
  }
}

export async function readProfileAccess(client: SupabaseClient, userId: string): Promise<AccessResult> {
  try {
    const { data: profile, error } = await client.from("users")
      .select("id,daycare_id,role,status,full_name").eq("id", userId)
      .abortSignal(AbortSignal.timeout(5000)).maybeSingle();

    if (error) return { status: "unavailable" };
    if (!profile || profile.status !== "active" || !["staff", "admin"].includes(profile.role)) {
      return { status: "denied" };
    }

    const { data: daycare, error: daycareError } = await client.from("daycares")
      .select("id,name").eq("id", profile.daycare_id)
      .abortSignal(AbortSignal.timeout(5000)).maybeSingle();

    if (daycareError || !daycare || typeof daycare.name !== "string" ||
      !daycare.name.trim() || typeof profile.full_name !== "string" || !profile.full_name.trim()) {
      return { status: "unavailable" };
    }

    return {
      status: "allowed",
      user: { id: userId, fullName: profile.full_name, role: profile.role, daycareId: daycare.id, daycareName: daycare.name },
    };
  } catch {
    return { status: "unavailable" };
  }
}

export async function readAccess(client: SupabaseClient): Promise<AccessResult> {
  const identity = await readIdentity(client);
  return identity.status === "verified" ? readProfileAccess(client, identity.userId) : identity;
}
