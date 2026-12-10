import { postCategories } from "@/app/data/posts";
import type { PersistentPost } from "@/app/lib/posts/model";
import { PostImages } from "./post-images";

export function PostCard({ post }: { post: PersistentPost }) {
  const category = postCategories[post.type];
  const date = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(post.createdAt));
  return <article aria-label={`${category.label}: ${post.authorName}`} className="rounded-[20px] border border-border bg-surface px-4 py-5 shadow-[0_4px_16px_-12px_rgba(120,90,60,0.5)] md:px-[22px]">
    <header className="mb-3.5 flex flex-wrap items-center gap-3">
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#A9D9E8] font-heading text-lg text-[#1F7A93]">{Array.from(post.authorName)[0]}</span>
      <div className="min-w-0 flex-1 basis-[150px]">
        <h3 className="wrap-anywhere font-heading text-[16.5px] font-semibold">{post.authorName}</h3>
        <time dateTime={post.createdAt} className="text-[12.5px] text-subtle">{date}</time>
      </div>
      <span className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${category.className}`}>{category.label.toLocaleUpperCase("es")}</span>
    </header>
    <p className="mb-2.5 wrap-anywhere text-[12.5px] text-subtle">Para: {post.mode === "room" ? "Toda la sala · " : ""}{post.recipients.join(", ")}</p>
    <p className="wrap-anywhere text-[15.5px] leading-[1.55] whitespace-pre-wrap text-[#4A4038]">{post.text}</p>
    <PostImages photos={post.photos} hidden={post.photosHidden} />
  </article>;
}
