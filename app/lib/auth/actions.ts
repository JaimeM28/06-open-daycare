"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { isAuthUnavailable, readAccess, readIdentity } from "./access-context";
import { getSafeDestination } from "./redirects";

type LoginState = { email: string; error: string; attempt: number };

export async function login(previous: LoginState, formData: FormData): Promise<LoginState> {
  const emailValue = formData.get("email");
  const password = formData.get("password");
  const email = typeof emailValue === "string" ? emailValue.trim() : "";
  const failed = (error: string) => ({ email, error, attempt: previous.attempt + 1 });

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== "string" || !password) {
    return failed("Ingresá un email válido y tu contraseña.");
  }

  try {
    const client = await createClient();
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) return failed(isAuthUnavailable(error)
      ? "No pudimos verificar tu acceso. Reintentá en unos momentos."
      : "Email o contraseña incorrectos.");

    const access = await readAccess(client);
    if (access.status === "unavailable") return failed("No pudimos verificar tu acceso. Reintentá en unos momentos.");
    if (access.status !== "allowed") {
      const { error: signOutError } = await client.auth.signOut({ scope: "local" });
      return failed(signOutError ? "No pudimos cerrar la sesión. Reintentá."
        : "Tu cuenta no tiene acceso a esta aplicación");
    }
  } catch {
    return failed("No pudimos verificar tu acceso. Reintentá en unos momentos.");
  }

  revalidatePath("/", "layout");
  redirect(getSafeDestination(formData.get("next")));
}

export async function logout(): Promise<{ error: string; localCleared: boolean }> {
  try {
    const client = await createClient();
    const identity = await readIdentity(client);
    if (identity.status === "unavailable") return { error: "No pudimos cerrar la sesión. Reintentá.", localCleared: false };
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) {
      revalidatePath("/", "layout");
      return { error: "No pudimos confirmar el cierre en el servidor.", localCleared: true };
    }
  } catch {
    return { error: "No pudimos cerrar la sesión. Reintentá.", localCleared: false };
  }

  revalidatePath("/", "layout");
  return { error: "", localCleared: true };
}
