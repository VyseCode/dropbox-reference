import { Types } from "mongoose";
import { Comment } from "@/models/Comment";
import { User } from "@/models/User";
import { badRequest, forbidden, notFound } from "@/lib/errors";
import { clampLimit, decodeCursor, encodeCursor } from "@/lib/pagination";
import { commentDTO, idStr, type WithId } from "./serialize";
import { loadVisible } from "./files-service";
import { logActivity } from "./activity";
import type { CommentDTO } from "@/lib/domain/types";
import type { CommentDoc } from "@/models/Comment";

async function actorName(userId: string): Promise<string> {
  const u = await User.findById(userId).select("name").lean().exec();
  return u?.name ?? "";
}

function canResolveRole(role: "owner" | "editor" | "viewer"): boolean {
  return role === "owner" || role === "editor";
}

/** Load a live (non-deleted) comment scoped to its file; foreign/missing ids hide as 404. */
async function loadComment(fileId: string, commentId: string): Promise<WithId<CommentDoc>> {
  if (!Types.ObjectId.isValid(commentId)) throw notFound("Comment not found");
  const doc = (await Comment.findOne({ _id: commentId, fileId: new Types.ObjectId(fileId), deletedAt: null }).lean().exec()) as WithId<CommentDoc> | null;
  if (!doc) throw notFound("Comment not found");
  return doc;
}

export async function listComments(
  userId: string,
  fileId: string,
  opts: { limit?: number; cursor?: string },
): Promise<{ items: CommentDTO[]; nextCursor: string | null }> {
  const { doc, role } = await loadVisible(userId, fileId);
  if (doc.trashedAt) throw notFound("File not found");
  const limit = clampLimit(opts.limit ? String(opts.limit) : null);
  const cursor = decodeCursor(opts.cursor ?? null);
  const filter: Record<string, unknown> = { fileId: doc._id, deletedAt: null };
  if (cursor) {
    filter.$or = [
      { createdAt: { $lt: new Date(cursor.createdAt) } },
      { createdAt: new Date(cursor.createdAt), _id: { $lt: new Types.ObjectId(cursor.id) } },
    ];
  }
  const docs = (await Comment.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean().exec()) as WithId<CommentDoc>[];
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  let nextCursor: string | null = null;
  if (hasMore && page.length > 0) {
    const last = page[page.length - 1];
    nextCursor = encodeCursor({ createdAt: new Date(last.createdAt).toISOString(), id: idStr(last._id) });
  }
  const resolveOk = canResolveRole(role);
  return { items: page.map((d) => commentDTO(d, userId, resolveOk)), nextCursor };
}

export async function createComment(userId: string, fileId: string, body: string): Promise<CommentDTO> {
  const { doc, role } = await loadVisible(userId, fileId);
  if (doc.trashedAt) throw notFound("File not found");
  const trimmed = body.trim();
  if (!trimmed) throw badRequest("Comment body is required");
  const name = await actorName(userId);
  const created = await Comment.create({
    fileId: doc._id,
    authorId: new Types.ObjectId(userId),
    authorName: name,
    body: trimmed,
  });
  await logActivity({ userId, actorName: name, type: "comment.added", fileId, fileName: doc.name, detail: "Added a comment" });
  return commentDTO(created.toObject() as WithId<CommentDoc>, userId, canResolveRole(role));
}

export async function patchComment(
  userId: string,
  fileId: string,
  commentId: string,
  patch: { body?: string; resolved?: boolean },
): Promise<CommentDTO> {
  const { doc, role } = await loadVisible(userId, fileId);
  if (doc.trashedAt) throw notFound("File not found");
  const comment = await loadComment(fileId, commentId);
  const isAuthor = idStr(comment.authorId) === userId;
  const set: Record<string, unknown> = {};
  let resolvedChanged = false;
  const wasResolved = Boolean(comment.resolvedAt);

  if (patch.body !== undefined) {
    if (!isAuthor) throw forbidden("Only the author can edit this comment");
    const trimmed = patch.body.trim();
    if (!trimmed) throw badRequest("Comment body is required");
    set.body = trimmed;
  }
  if (patch.resolved !== undefined) {
    if (!canResolveRole(role)) throw forbidden("Only editors and the owner can resolve comments");
    resolvedChanged = patch.resolved !== wasResolved;
    if (patch.resolved) {
      set.resolvedAt = new Date();
      set.resolvedBy = new Types.ObjectId(userId);
    } else {
      set.resolvedAt = null;
      set.resolvedBy = null;
    }
  }
  if (Object.keys(set).length === 0) {
    return commentDTO(comment, userId, canResolveRole(role));
  }
  const updated = (await Comment.findByIdAndUpdate(comment._id, { $set: set }, { new: true }).lean().exec()) as WithId<CommentDoc>;
  const name = await actorName(userId);
  if (patch.body !== undefined) {
    await logActivity({ userId, actorName: name, type: "comment.edited", fileId, fileName: doc.name, detail: "Edited a comment" });
  }
  if (resolvedChanged) {
    await logActivity({
      userId,
      actorName: name,
      type: patch.resolved ? "comment.resolved" : "comment.reopened",
      fileId,
      fileName: doc.name,
      detail: patch.resolved ? "Resolved a comment thread" : "Reopened a comment thread",
    });
  }
  return commentDTO(updated, userId, canResolveRole(role));
}

export async function deleteComment(userId: string, fileId: string, commentId: string): Promise<void> {
  const { doc, role } = await loadVisible(userId, fileId);
  if (doc.trashedAt) throw notFound("File not found");
  const comment = await loadComment(fileId, commentId);
  const isAuthor = idStr(comment.authorId) === userId;
  if (!isAuthor && role !== "owner") throw forbidden("Only the author or the file owner can delete this comment");
  await Comment.findByIdAndUpdate(comment._id, { $set: { deletedAt: new Date() } });
  await logActivity({ userId, actorName: await actorName(userId), type: "comment.deleted", fileId, fileName: doc.name, detail: "Deleted a comment" });
}
