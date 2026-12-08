"use server";

import { revalidatePath } from "next/cache";
import { getAccess } from "@/app/lib/auth/access";
import { createClient } from "@/utils/supabase/server";
import { insertChild } from "./repository";
import type { ChildCreationResult, ChildFormValues } from "./model";

export async function saveChild(values: ChildFormValues): Promise<ChildCreationResult> {
  const access = await getAccess();
  if (access.status === "unavailable") return { success: false, error: "No pudimos verificar tu acceso. Reintentá en unos momentos." };
  if (access.status !== "allowed") return { success: false, error: "No tenés permiso para agregar niños." };

  let result: ChildCreationResult;
  try {
    result = await insertChild(await createClient(), access.user.daycareId, values);
  } catch {
    return { success: false, error: "No pudimos confirmar el alta. Revisá el listado antes de reintentar." };
  }
  if (result.success) revalidatePath("/ninos");
  return result;
}
