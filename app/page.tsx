import { FeedContent } from "@/app/components/feed/feed-content";
import { Sidebar } from "@/app/components/feed/sidebar";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <Sidebar activeSection="feed" />
      <FeedContent />
    </div>
  );
}
