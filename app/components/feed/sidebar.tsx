import { Suspense } from "react";
import { connection } from "next/server";
import { getDaycareName } from "@/app/lib/supabase/daycare";
import { SidebarClient, type SidebarSection } from "./sidebar-client";

async function DaycareName() {
  await connection();
  return (await getDaycareName()) ?? "Sala Soles";
}

export function Sidebar({ activeSection }: { activeSection: SidebarSection }) {
  return (
    <SidebarClient
      activeSection={activeSection}
      daycareName={
        <Suspense fallback="Sala Soles">
          <DaycareName />
        </Suspense>
      }
    />
  );
}
