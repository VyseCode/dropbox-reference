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

export async function createShare(
  userId: string,
  input: { fileId: string; expiresInDays?: number; password?: string },
): Promise<ShareDTO> {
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
  downloadCount: number;
  viewCount: number;
}

export async function accessPublicShare(token: string, password?: string): Promise<PublicShareResult> {
  const share = await Share.findOne({ token }).select("+passwordHash").lean().exec();
  if (!share) throw notFound("Share link not found");
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) throw gone("This share link has expired");
  const file = await FileItem.findById(share.fileId).lean().exec();
  if (!file || file.trashedAt) throw gone("This shared item is no longer available");
  if (share.passwordHash) {
    if (!password) {
      return { file: fileDTO(file as never, idStr(file.ownerId)), requiresPassword: true, downloadCount: share.downloadCount, viewCount: share.viewCount };
    }
    const okPw = await verifyPassword(password, share.passwordHash);
    if (!okPw) throw unauthorized("Incorrect password for this share link");
  }
  const updated = await Share.findByIdAndUpdate(share._id, { $inc: { viewCount: 1 } }, { new: true }).lean().exec();
  return {
    file: fileDTO(file as never, idStr(file.ownerId)),
    requiresPassword: false,
    downloadCount: updated?.downloadCount ?? share.downloadCount,
    viewCount: updated?.viewCount ?? share.viewCount + 1,
  };
}

export async function downloadPublicShare(token: string, password?: string): Promise<{ file: FileDTO; downloadCount: number }> {
  const share = await Share.findOne({ token }).select("+passwordHash").lean().exec();
  if (!share) throw notFound("Share link not found");
  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) throw gone("This share link has expired");
  const file = await FileItem.findById(share.fileId).lean().exec();
  if (!file || file.trashedAt) throw gone("This shared item is no longer available");
  if (share.passwordHash) {
    if (!password) throw unauthorized("Password required");
    const okPw = await verifyPassword(password, share.passwordHash);
    if (!okPw) throw unauthorized("Incorrect password for this share link");
  }
  const updated = await Share.findByIdAndUpdate(share._id, { $inc: { downloadCount: 1 } }, { new: true }).lean().exec();
  const actor = await User.findById(share.ownerId).select("name").lean().exec();
  await logActivity({
    userId: idStr(share.ownerId),
    actorName: actor?.name ?? "",
    type: "share.downloaded",
    fileId: idStr(share.fileId),
    fileName: file.name,
    detail: "Downloaded via share link (simulated)",
  });
  return { file: fileDTO(file as never, idStr(file.ownerId)), downloadCount: updated?.downloadCount ?? share.downloadCount + 1 };
}
