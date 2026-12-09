import "server-only";

import { createAdminClient } from "@/utils/supabase/admin";
import type { CommandResult } from "./model";

export async function invitationCommand(operation: string, actor: string | null, id: string, child: string | null = null, payload: Record<string, unknown> = {}): Promise<CommandResult> {
  const { data, error } = await createAdminClient().rpc("invitation_command", {
    p_operation: operation, p_actor: actor, p_id: id, p_child: child, p_payload: payload,
  }).abortSignal(AbortSignal.timeout(10000));
  if (error || !data || typeof data.ok !== "boolean") throw new Error("Invitation operation could not be confirmed");
  return data;
}
