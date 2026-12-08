import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { readAccess, type AccessResult } from "./access-context";
import { getLoginDestination } from "./redirects";

export const getAccess = cache(async (): Promise<AccessResult> => {
  await connection();
  try {
    return await readAccess(await createClient());
  } catch {
    return { status: "unavailable" };
  }
});

export async function requireAccess(destination: string = "/") {
  const access = await getAccess();
  if (access.status === "allowed") return access.user;
  if (access.status === "anonymous") redirect(getLoginDestination(destination));
  if (access.status === "denied") redirect("/login?error=access-denied");
  throw new Error("No pudimos verificar tu acceso. Reintentá en unos momentos.");
}
