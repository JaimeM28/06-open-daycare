"use client";

import { useEffect, useRef, useState } from "react";
import type { FeedCursor, FeedPage, PersistentPost } from "@/app/lib/posts/model";
import { FeedHeader } from "./feed-header";
import { PostComposer } from "./post-composer";
import { PostCard } from "./post-card";
import { usePosts } from "./posts-provider";

class FeedRequestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function fetchFeed(cursor: FeedCursor | null, signal: AbortSignal): Promise<FeedPage> {
  const query = cursor ? `?${new URLSearchParams({ before: cursor.createdAt, id: cursor.id })}` : "";
  const response = await fetch(`/api/posts${query}`, { cache: "no-store", redirect: "error", signal });
  if (!response.ok) throw new FeedRequestError(response.status === 401 || response.status === 403 ?
    "Tu sesión ya no permite consultar las publicaciones. Volvé a iniciar sesión." : "No pudimos cargar las publicaciones. Reintentá en unos momentos.", response.status);
  return response.json();
}

function FeedList() {
  const [posts, setPosts] = useState<PersistentPost[]>([]);
  const [cursor, setCursor] = useState<FeedCursor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestPending = useRef(false);
  const moreController = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchFeed(null, AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]))
      .then((page) => { if (!controller.signal.aborted) { setPosts(page.items); setCursor(page.nextCursor); setError(""); } })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure instanceof FeedRequestError ? failure.message : "No pudimos cargar las publicaciones. Reintentá en unos momentos."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); moreController.current?.abort(); };
  }, [loadVersion]);

  async function loadMore() {
    if (!cursor || requestPending.current) return;
    requestPending.current = true;
    setLoadingMore(true);
    const controller = new AbortController();
    moreController.current = controller;
    try {
      const page = await fetchFeed(cursor, AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]));
      if (controller.signal.aborted) return;
      setPosts((current) => [...current, ...page.items.filter((post) => !current.some((existing) => existing.id === post.id))]);
      setCursor(page.nextCursor);
      setError("");
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof FeedRequestError && [401, 403].includes(failure.status) ? failure.message : "No pudimos cargar más publicaciones. Las anteriores siguen disponibles.");
    }
    finally { requestPending.current = false; if (!controller.signal.aborted) setLoadingMore(false); }
  }

  return <section aria-labelledby="posts-heading">
    <h2 id="posts-heading" className="mb-4 text-[12.5px] font-extrabold tracking-[0.8px] text-muted">PUBLICACIONES</h2>
    {loading && <p role="status" className="rounded-2xl border border-border bg-surface p-5 text-muted">Cargando publicaciones…</p>}
    {!loading && !error && posts.length === 0 && <p className="rounded-2xl border border-border bg-surface p-5 text-muted">Todavía no hay publicaciones. Compartí el primer momento de tu guardería.</p>}
    <div className="flex flex-col gap-4">{posts.map((post) => <PostCard key={post.id} post={post} />)}</div>
    {error && <div role="alert" className="mt-4 rounded-xl border border-border bg-surface p-4 text-sm">
      <p>{error}</p>
      <button type="button" disabled={loadingMore} className="mt-2 font-bold text-accent" onClick={() => {
        if (posts.length) { void loadMore(); } else { setLoading(true); setLoadVersion((value) => value + 1); }
      }}>Reintentar</button>
    </div>}
    {cursor && <button type="button" disabled={loadingMore} onClick={loadMore} className="mx-auto mt-5 block rounded-full border border-border bg-surface px-6 py-3 text-sm font-bold disabled:opacity-50">
      {loadingMore ? "Cargando…" : "Cargar más"}
    </button>}
  </section>;
}

export function FeedContent({ fullName, daycareName }: { fullName: string; daycareName: string }) {
  const { feedVersion, publicationMessage } = usePosts();
  const main = useRef<HTMLElement>(null);
  useEffect(() => { if (feedVersion) { main.current?.scrollTo({ top: 0 }); window.scrollTo({ top: 0 }); } }, [feedVersion]);
  return <main ref={main} className="min-w-0 flex-1 md:h-screen md:overflow-y-auto">
    <div className="mx-auto w-full max-w-[760px] px-4 pt-6 pb-20 md:px-10 md:pt-[34px]">
      <FeedHeader fullName={fullName} daycareName={daycareName} />
      {publicationMessage && <p role="status" className="mb-4 rounded-xl bg-green-50 p-3 text-sm text-green-900">{publicationMessage}</p>}
      <PostComposer initial={Array.from(fullName)[0]} />
      <FeedList key={feedVersion} />
    </div>
  </main>;
}
