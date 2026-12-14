import type { FileKind } from "@/models/FileItem";
import type { Plan } from "@/models/User";

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  bio: string;
  avatarHue: number;
  plan: Plan;
  defaultView: "list" | "grid";
  createdAt: string;
}

export interface FileMemberDTO {
  userId: string;
  email: string;
  name: string;
  role: "viewer" | "editor";
}

export interface FileDTO {
  id: string;
  ownerId: string;
  parentId: string | null;
  kind: FileKind;
  name: string;
  sizeBytes: number;
  contentText: string;
  starred: boolean;
  trashedAt: string | null;
  myRole: "owner" | "editor" | "viewer";
  memberCount: number;
  versionCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FileVersionDTO {
  id: string;
  sizeBytes: number;
  contentText: string;
  note: string;
  createdByName: string;
  createdAt: string;
}

export interface CommentDTO {
  id: string;
  fileId: string;
  authorId: string;
  authorName: string;
  body: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  isMine: boolean;
  canResolve: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ShareDTO {
  id: string;
  fileId: string;
  fileName: string;
  token: string;
  url: string;
  hasPassword: boolean;
  expiresAt: string | null;
  viewCount: number;
  downloadCount: number;
  createdAt: string;
}

export interface ActivityDTO {
  id: string;
  type: string;
  actorName: string;
  fileId: string | null;
  fileName: string;
  detail: string;
  createdAt: string;
}

export interface CollectionDTO {
  id: string;
  name: string;
  ruleKinds: string[];
  maxAgeDays: number | null;
  minSizeBytes: number | null;
  itemCount: number;
  createdAt: string;
}

export interface StorageDTO {
  usedBytes: number;
  quotaBytes: number;
  plan: Plan;
  fileCount: number;
  folderCount: number;
  percentUsed: number;
}

export interface InsightsDTO {
  largest: FileDTO[];
  duplicates: { name: string; sizeBytes: number; count: number; totalBytes: number; fileIds: string[] }[];
  byKind: { kind: string; count: number; bytes: number }[];
  totalBytes: number;
  fileCount: number;
}
