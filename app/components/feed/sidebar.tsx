import { requireAccess } from "@/app/lib/auth/access";
import { SidebarClient, type SidebarSection } from "./sidebar-client";

export async function Sidebar({ activeSection }: { activeSection: SidebarSection }) {
  const user = await requireAccess();
  return <SidebarClient activeSection={activeSection} daycareName={user.daycareName} user={user} />;
}
