import { Suspense } from "react";
import { getChildProfile } from "@/app/lib/children/data";
import { getBusinessToday } from "@/app/lib/children/dates";
import { getRoomLabels } from "@/app/lib/rooms/model";
import { AccessLoading } from "@/app/components/auth/access-loading";
import { notFound } from "next/navigation";
import { ChildProfile } from "@/app/components/children/child-profile";
import { Sidebar } from "@/app/components/feed/sidebar";

async function AuthenticatedChildPage({ params }: PageProps<"/nino/[id]">) {
  const { id } = await params;
  const profile = await getChildProfile(id);
  if (!profile) notFound();
  const roomLabel = getRoomLabels(profile.rooms).get(profile.child.room_id);
  if (!roomLabel) notFound();

  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <Sidebar activeSection="children" />
      <main className="min-w-0 flex-1 md:h-screen md:overflow-y-auto">
        <div className="mx-auto w-full max-w-[820px] px-4 pt-6 pb-20 md:px-10 md:pt-[34px]">
          <ChildProfile child={profile.child} family={profile.family} roomLabel={roomLabel} today={getBusinessToday()} />
        </div>
      </main>
    </div>
  );
}

export default function ChildPage(props: PageProps<"/nino/[id]">) {
  return <Suspense fallback={<AccessLoading />}><AuthenticatedChildPage {...props} /></Suspense>;
}
