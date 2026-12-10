import { Suspense } from "react";
import { requireAccess } from "@/app/lib/auth/access";
import { AccessLoading } from "@/app/components/auth/access-loading";
import { FeedContent } from "@/app/components/feed/feed-content";
import { Sidebar } from "@/app/components/feed/sidebar";

async function AuthenticatedHome() {
  const user = await requireAccess("/");
  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <Sidebar activeSection="feed" />
      <FeedContent fullName={user.fullName} daycareName={user.daycareName} />
    </div>
  );
}

export default function Home() {
  return <Suspense fallback={<AccessLoading />}><AuthenticatedHome /></Suspense>;
}
