"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CreatePostModal } from "./create-post-modal";

type PostsContextValue = {
  feedVersion: number;
  publicationMessage: string;
  openPostForm: () => void;
};

const PostsContext = createContext<PostsContextValue | null>(null);

export function PostsProvider({ children }: { children: ReactNode }) {
  const [feedVersion, setFeedVersion] = useState(0);
  const [publicationMessage, setPublicationMessage] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const router = useRouter();

  function publishPost() {
    setFeedVersion((current) => current + 1);
    setPublicationMessage("La publicación se guardó correctamente.");
    setIsFormOpen(false);
    if (window.location.pathname !== "/") router.push("/");
  }

  return (
    <PostsContext value={{ feedVersion, publicationMessage, openPostForm: () => setIsFormOpen(true) }}>
      {children}
      {isFormOpen && <CreatePostModal onClose={() => setIsFormOpen(false)} onPublish={publishPost} />}
    </PostsContext>
  );
}

export function usePosts() {
  const context = useContext(PostsContext);
  if (!context) throw new Error("usePosts must be used within PostsProvider");
  return context;
}
