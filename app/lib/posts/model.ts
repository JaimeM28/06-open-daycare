import type { PostType } from "@/app/data/posts";

export const MAX_POST_TEXT = 3000;
export const MAX_POST_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 5_000_000;
export const photoMimeTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export type PhotoMimeType = typeof photoMimeTypes[number];

export type PostDraft = {
  type: PostType;
  text: string;
  mode: "children" | "room";
  roomId: string | null;
  childIds: string[];
};
export type PhotoDescriptor = { mimeType: PhotoMimeType; sourceHash: string };
export type PostPayload = PostDraft & { photos: PhotoDescriptor[] };
export type PostRecipient = { id: string; name: string; roomId: string; photoConsent: boolean };
export type PostRoom = { id: string; name: string };
export type RecipientOptions = { children: PostRecipient[]; rooms: PostRoom[] };
export type FeedCursor = { createdAt: string; id: string };
export type PersistentPost = {
  id: string;
  type: PostType;
  text: string;
  createdAt: string;
  authorName: string;
  mode: "children" | "room";
  recipients: string[];
  photos: { id: string; position: number }[];
  photosHidden: boolean;
};
export type FeedPage = { items: PersistentPost[]; nextCursor: FeedCursor | null };
export type UploadSlot = { id: string; position: number };
export type PostCommandResult = {
  ok: boolean;
  code?: string;
  id?: string;
  published?: boolean;
  abandoned?: boolean;
  uploads?: UploadSlot[];
  paths?: string[];
  path?: string;
  mimeType?: PhotoMimeType;
  sourceHash?: string;
  verified?: boolean;
};
