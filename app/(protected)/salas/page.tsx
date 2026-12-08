import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AccessLoading } from "@/app/components/auth/access-loading";
import { Sidebar } from "@/app/components/feed/sidebar";
import { RoomsManager } from "@/app/components/rooms/rooms-manager";
import { requireAccess } from "@/app/lib/auth/access";
import { getRooms } from "@/app/lib/rooms/data";

async function AuthenticatedRoomsPage() {
  const user = await requireAccess("/salas");
  if (user.role !== "admin") redirect("/ninos");
  const rooms = await getRooms();

  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <Sidebar activeSection="rooms" />
      <main className="min-w-0 flex-1 md:h-screen md:overflow-y-auto">
        <div className="mx-auto w-full max-w-[880px] px-4 pt-6 pb-20 md:px-10 md:pt-[34px]">
          <RoomsManager rooms={rooms} />
        </div>
      </main>
    </div>
  );
}

export default function RoomsPage() {
  return <Suspense fallback={<AccessLoading />}><AuthenticatedRoomsPage /></Suspense>;
}
