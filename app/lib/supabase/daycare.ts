import "server-only";

import { requireAccess } from "@/app/lib/auth/access";

export async function getDaycareName(): Promise<string> {
  return (await requireAccess()).daycareName;
}
