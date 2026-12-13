import { Types } from "mongoose";
import { Activity } from "@/models/Activity";
import { clampLimit, decodeCursor, encodeCursor } from "@/lib/pagination";
import { activityDTO, idStr } from "./serialize";
import type { ActivityDTO } from "@/lib/domain/types";

export async function listActivity(
  userId: string,
  opts: { fileId?: string; limit?: number; cursor?: string },
): Promise<{ items: ActivityDTO[]; nextCursor: string | null }> {
  const limit = clampLimit(opts.limit ? String(opts.limit) : null);
  const cursor = decodeCursor(opts.cursor ?? null);
  const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId) };
  if (opts.fileId) filter.fileId = new Types.ObjectId(opts.fileId);
  if (cursor) {
    filter.$or = [
      { createdAt: { $lt: new Date(cursor.createdAt) } },
      { createdAt: new Date(cursor.createdAt), _id: { $lt: new Types.ObjectId(cursor.id) } },
    ];
  }
  const docs = await Activity.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean().exec();
  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  let nextCursor: string | null = null;
  if (hasMore && page.length > 0) {
    const last = page[page.length - 1];
    nextCursor = encodeCursor({ createdAt: new Date(last.createdAt).toISOString(), id: idStr(last._id) });
  }
  return { items: page.map((d) => activityDTO(d as never)), nextCursor };
}
