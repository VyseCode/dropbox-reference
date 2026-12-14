import { randomBytes } from "node:crypto";
import { Types } from "mongoose";
import { FileItem } from "@/models/FileItem";
import { Share } from "@/models/Share";
import { User } from "@/models/User";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { badRequest, forbidden, gone, notFound, unauthorized } from "@/lib/errors";
import { fileDTO, idStr, myRoleFor, shareDTO, type MyRole } from "./serialize";
import { logActivity } from "./activity";
import type { FileDTO, ShareDTO } from "@/lib/domain/types";

function newToken(): string {
  return randomBytes(18).toString("base64url");
}

export interface CreateShareInput {
  fileId: string;
  expiresInDays?: number;
  password?: string;
  title?: string;
  message?: string;
  accentColor?: string;
  logoInitial?: string;
  maxDownloads?: number | null;
  requireEmail?: boolean;
}

export async function createShare(userId: string, input: CreateShareInput): Promise<ShareDTO> {
  const file = await FileItem.findById(input.fileId).select("ownerId parentId name members trashedAt").lean().exec();
  if (!file) throw notFound("File not found");
  let role: MyRole | null = myRoleFor(file as never, userId);
  if (role !== "owner" && file.parentId) {
    // Inherited editor access via an ancestor folder also grants link creation.
    let cur: string | null = idStr(file.parentId);
    const seen = new Set<string>();
    while (cur && role !== "owner") {
      if (seen.has(cur)) break;
      seen.add(cur);
      const anc = await FileItem.findById(cur).select("ownerId parentId members").lean().exec();
      if (!anc) break;
      const ar = myRoleFor(anc as never, userId);
      if (ar === "owner") role = "owner";
      else if (ar === "editor" && role !== "editor") role = "editor";
      cur = anc.parentId ? idStr(anc.parentId) : null;
    }
  }
  if (!role) throw notFound("File not found");
  if (role === "viewer") throw forbidden("Viewers cannot create share links");
  if (file.trashedAt) throw badRequest("Cannot share a trashed item");
  const token = newToken();
  const expiresAt = input.expiresInDays ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000) : null;
  const share = await Share.create({
    fileId: new Types.ObjectId(input.fileId),
    ownerId: new Types.ObjectId(userId),
    token,
    passwordHash: input.password ? await hashPassword(input.password) : null,
    expiresAt,
    title: input.title?.trim() ?? "",
    message: input.message?.trim() ?? "",
    accentColor: input.accentColor ?? "#0061ff",
    logoInitial: input.logoInitial ?? "",
    maxDownloads: input.maxDownloads ?? null,
    requireEmail: input.requireEmail ?? false,
    lastRecipientEmail: "",
  });
  const actor = await User.findById(userId).select("name").lean().exec();
  await logActivity({ userId, actorName: actor?.name ?? "", type: "share.created", fileId: input.fileId, fileName: file.name, detail: "Created share link" });
  return shareDTO(share.toObject() as never, file.name);
}

export async function listMyShares(userId: string): Promise<ShareDTO[]> {
  const shares = await Share.find({ ownerId: new Types.ObjectId(userId) }).sort({ createdAt: -1 }).limit(100).lean().exec();
  if (shares.length === 0) return [];
  const fileIds = [...new Set(shares.map((s) => idStr(s.fileId)))];
  const files = await FileItem.find({ _id: { $in: fileIds.map((x) => new Types.ObjectId(x)) } }).select("name").lean().exec();
  const byId = new Map(files.map((f) => [idStr(f._id), f.name]));
  return shares.map((s) => shareDTO(s as never, byId.get(idStr(s.fileId)) ?? "(deleted)"));
}

export async function revokeShare(userId: string, shareId: string): Promise<void> {
  const share = await Share.findOne({ _id: shareId, ownerId: new Types.ObjectId(userId) }).lean().exec();
  if (!share) throw notFound("Share not found");
  await Share.deleteOne({ _id: share._id });
  const actor = await User.findById(userId).select("name").lean().exec();
  await logActivity({ userId, actorName: actor?.name ?? "", type: "share.revoked", fileId: idStr(share.fileId), detail: "Revoked share link" });
}

export interface PublicShareResult {
  file: FileDTO;
  requiresPassword: boolean;
  requiresEmail: boolean;
  downloadCount: number;
  viewCount: number;
  maxDownloads: number | null;
  downloadsRemaining: number | null;
  title: string;
  message: string;
  accentColor: string;
  logoInitial: string;
}

type ShareLean = {
  _id: Types.ObjectId;
  fileId: Types.ObjectId;
  ownerId: Types.ObjectId;
  passwordHash?: string | null;
  expiresAt?: Date | null;
  title?: string;
  message?: string;
  accentColor?: string;
  logoInitial?: string;
  maxDownloads?: number | null;
  requireEmail?: boolean;
  lastRecipientEmail?: string;
  viewCount: number;
  downloadCount: number;
};

function brandingOf(share: ShareLean) {
  return {
    title: share.title ?? "",
    message: share.message ?? "",
    accentColor: share.accentColor || "#0061ff",
    logoInitial: share.logoInitial ?? "",
  };
}

function remainingOf(share: ShareLean): number | null {
  if (share.maxDownloads === null || share.maxDownloads === undefined) return null;
  return Math.max(0, share.maxDownloads - (share.downloadCount ?? 0));
}

function assertNotCapped(share: ShareLean): void {
  if (share.maxDownloads !== null && share.maxDownloads !== undefined && (share.downloadCount ?? 0) >= share.maxDownloads) {
    throw gone("This transfer link has reached its download limit");
  }
}

async function loadPublicShare(token: string): Promise<{ share: ShareLean; file: never }> {
  const share = (await Share.findOne({ token }).select("+passwordHash").lean().exec()) as ShareLean | null;
  if (!share) throw notFound("Share link not found");
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) throw gone("This share link has expired");
  const file = (await FileItem.findById(share.fileId).lean().exec()) as never;
  if (!file || (file as { trashedAt?: unknown }).trashedAt) throw gone("This shared item is no longer available");
  return { share, file };
}

export async function accessPublicShare(token: string, password?: string, email?: string): Promise<PublicShareResult> {
  const { share, file } = await loadPublicShare(token);
  const fileDoc = file as never;
  if (share.passwordHash) {
    if (!password) {
      return {
        file: fileDTO(fileDoc, idStr((file as { ownerId: unknown }).ownerId)),
        requiresPassword: true,
        requiresEmail: Boolean(share.requireEmail),
        downloadCount: share.downloadCount,
        viewCount: share.viewCount,
        maxDownloads: share.maxDownloads ?? null,
        downloadsRemaining: remainingOf(share),
        ...brandingOf(share),
      };
    }
    const okPw = await verifyPassword(password, share.passwordHash);
    if (!okPw) throw unauthorized("Incorrect password for this share link");
  }
  if (share.requireEmail && !email) {
    return {
      file: fileDTO(fileDoc, idStr((file as { ownerId: unknown }).ownerId)),
      requiresPassword: false,
      requiresEmail: true,
      downloadCount: share.downloadCount,
      viewCount: share.viewCount,
      maxDownloads: share.maxDownloads ?? null,
      downloadsRemaining: remainingOf(share),
      ...brandingOf(share),
    };
  }
  assertNotCapped(share);
  const set: Record<string, unknown> = {};
  if (share.requireEmail && email) set.lastRecipientEmail = email;
  const updated = (await Share.findByIdAndUpdate(
    share._id,
    { $inc: { viewCount: 1 }, ...(Object.keys(set).length ? { $set: set } : {}) },
    { new: true },
  ).lean().exec()) as ShareLean | null;
  return {
    file: fileDTO(fileDoc, idStr((file as { ownerId: unknown }).ownerId)),
    requiresPassword: false,
    requiresEmail: false,
    downloadCount: updated?.downloadCount ?? share.downloadCount,
    viewCount: updated?.viewCount ?? share.viewCount + 1,
    maxDownloads: updated?.maxDownloads ?? share.maxDownloads ?? null,
    downloadsRemaining: remainingOf(updated ?? share),
    ...brandingOf(updated ?? share),
  };
}

export async function downloadPublicShare(
  token: string,
  password?: string,
  email?: string,
): Promise<{ file: FileDTO; downloadCount: number; downloadsRemaining: number | null; maxDownloads: number | null }> {
  const { share, file } = await loadPublicShare(token);
  const fileDoc = file as never;
  if (share.passwordHash) {
    if (!password) throw unauthorized("Password required");
    const okPw = await verifyPassword(password, share.passwordHash);
    if (!okPw) throw unauthorized("Incorrect password for this share link");
  }
  if (share.requireEmail && !email) throw badRequest("Enter your email to download this transfer");
  assertNotCapped(share);
  // Atomic cap enforcement: only increment while still under the cap (or uncapped).
  const filter: Record<string, unknown> = { _id: share._id };
  if (share.maxDownloads !== null && share.maxDownloads !== undefined) {
    filter.downloadCount = { $lt: share.maxDownloads };
  }
  const set: Record<string, unknown> = {};
  if (share.requireEmail && email) set.lastRecipientEmail = email;
  const updated = (await Share.findOneAndUpdate(
    filter,
    { $inc: { downloadCount: 1 }, ...(Object.keys(set).length ? { $set: set } : {}) },
    { new: true },
  ).lean().exec()) as ShareLean | null;
  if (!updated) throw gone("This transfer link has reached its download limit");
  const actor = await User.findById(share.ownerId).select("name").lean().exec();
  await logActivity({
    userId: idStr(share.ownerId),
    actorName: actor?.name ?? "",
    type: "share.downloaded",
    fileId: idStr(share.fileId),
    fileName: (file as { name: string }).name,
    detail: "Downloaded via share link (simulated)",
  });
  return {
    file: fileDTO(fileDoc, idStr((file as { ownerId: unknown }).ownerId)),
    downloadCount: updated.downloadCount,
    downloadsRemaining: remainingOf(updated),
    maxDownloads: updated.maxDownloads ?? null,
  };
}
