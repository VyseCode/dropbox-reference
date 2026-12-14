import type { Types } from "mongoose";
import type { FileItemDoc } from "@/models/FileItem";
import type { CommentDoc } from "@/models/Comment";
import type { UserDoc } from "@/models/User";
import type { ShareDoc } from "@/models/Share";
import type { ActivityDoc } from "@/models/Activity";
import type { CollectionDoc } from "@/models/Collection";
import type { PublicUser, FileDTO, ShareDTO, ActivityDTO, CollectionDTO, CommentDTO } from "@/lib/domain/types";

/** Mongoose 9 InferSchemaType omits _id; lean docs always carry it. */
export type WithId<T> = T & { _id: Types.ObjectId };

export function idStr(v: unknown): string {
  if (v === null || v === undefined) return "";
  const t = v as Types.ObjectId;
  return typeof t.toString === "function" ? t.toString() : String(v);
}

export function iso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return new Date(v as string).toISOString();
}

export function publicUser(u: WithId<UserDoc>): PublicUser {
  return {
    id: idStr(u._id),
    email: u.email,
    name: u.name,
    bio: u.bio ?? "",
    avatarHue: u.avatarHue ?? 210,
    plan: u.plan,
    defaultView: u.defaultView ?? "list",
    createdAt: iso(u.createdAt),
  };
}

export type MyRole = "owner" | "editor" | "viewer";

export function myRoleFor(doc: { ownerId: unknown; members?: { userId: unknown; role: string }[] }, userId: string): MyRole | null {
  if (idStr(doc.ownerId) === userId) return "owner";
  const m = (doc.members ?? []).find((x) => idStr(x.userId) === userId);
  if (m) return m.role === "editor" ? "editor" : "viewer";
  return null;
}

export function fileDTO(doc: WithId<FileItemDoc>, userId: string, roleOverride?: MyRole, commentCount = 0): FileDTO {
  const role = roleOverride ?? myRoleFor(doc, userId) ?? "viewer";
  return {
    id: idStr(doc._id),
    ownerId: idStr(doc.ownerId),
    parentId: doc.parentId ? idStr(doc.parentId) : null,
    kind: doc.kind,
    name: doc.name,
    sizeBytes: doc.sizeBytes ?? 0,
    contentText: doc.contentText ?? "",
    starred: Boolean(doc.starred),
    trashedAt: doc.trashedAt ? iso(doc.trashedAt) : null,
    myRole: role,
    memberCount: (doc.members ?? []).length,
    versionCount: (doc.versions ?? []).length,
    commentCount,
    createdAt: iso(doc.createdAt),
    updatedAt: iso(doc.updatedAt),
  };
}

export function commentDTO(doc: WithId<CommentDoc>, userId: string, canResolve: boolean): CommentDTO {
  return {
    id: idStr(doc._id),
    fileId: idStr(doc.fileId),
    authorId: idStr(doc.authorId),
    authorName: doc.authorName ?? "",
    body: doc.body,
    resolvedAt: doc.resolvedAt ? iso(doc.resolvedAt) : null,
    resolvedBy: doc.resolvedBy ? idStr(doc.resolvedBy) : null,
    isMine: idStr(doc.authorId) === userId,
    canResolve,
    createdAt: iso(doc.createdAt),
    updatedAt: iso(doc.updatedAt),
  };
}

export function shareDTO(doc: WithId<ShareDoc>, fileName: string): ShareDTO {
  return {
    id: idStr(doc._id),
    fileId: idStr(doc.fileId),
    fileName,
    token: doc.token,
    url: `/s/${doc.token}`,
    hasPassword: Boolean(doc.passwordHash),
    expiresAt: doc.expiresAt ? iso(doc.expiresAt) : null,
    viewCount: doc.viewCount ?? 0,
    downloadCount: doc.downloadCount ?? 0,
    createdAt: iso(doc.createdAt),
  };
}

export function activityDTO(doc: WithId<ActivityDoc>): ActivityDTO {
  return {
    id: idStr(doc._id),
    type: doc.type,
    actorName: doc.actorName ?? "",
    fileId: doc.fileId ? idStr(doc.fileId) : null,
    fileName: doc.fileName ?? "",
    detail: doc.detail ?? "",
    createdAt: iso(doc.createdAt),
  };
}

export function collectionDTO(doc: WithId<CollectionDoc>, itemCount: number): CollectionDTO {
  return {
    id: idStr(doc._id),
    name: doc.name,
    ruleKinds: doc.ruleKinds ?? [],
    maxAgeDays: doc.maxAgeDays ?? null,
    minSizeBytes: doc.minSizeBytes ?? null,
    itemCount,
    createdAt: iso(doc.createdAt),
  };
}
