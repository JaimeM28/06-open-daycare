import { Suspense, type ReactNode } from "react";
import { ChildrenProvider } from "@/app/components/children/children-provider";
import { ParentInvitationsProvider } from "@/app/components/children/parent-invitations-provider";
import { PostsProvider } from "@/app/components/feed/posts-provider";
import { AccessLoading } from "@/app/components/auth/access-loading";
import { AccessUnavailable } from "@/app/components/auth/access-unavailable";
import { getAccess, requireAccess } from "@/app/lib/auth/access";

async function PrivateProviders({ children }: { children: ReactNode }) {
  const access = await getAccess();
  if (access.status === "unavailable") return <AccessUnavailable />;
  const user = await requireAccess();

  return (
    <ChildrenProvider key={user.id}>
      <ParentInvitationsProvider>
        <PostsProvider><div data-private-session className="contents">{children}</div></PostsProvider>
      </ParentInvitationsProvider>
    </ChildrenProvider>
  );
}

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<AccessLoading />}><PrivateProviders>{children}</PrivateProviders></Suspense>;
}
