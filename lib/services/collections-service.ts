import { Types, type PipelineStage } from "mongoose";
import { Collection } from "@/models/Collection";
import { FileItem } from "@/models/FileItem";
import { User } from "@/models/User";
import { notFound } from "@/lib/errors";
import { clampLimit } from "@/lib/pagination";
import { collectionDTO, fileDTO } from "./serialize";
import { logActivity } from "./activity";
import type { CollectionDTO, FileDTO } from "@/lib/domain/types";

function ruleFilter(ownerId: string, doc: { ruleKinds?: string[]; maxAgeDays?: number | null; minSizeBytes?: number | null }) {
  const filter: Record<string, unknown> = { ownerId: new Types.ObjectId(ownerId), trashedAt: null, kind: { $ne: "folder" } };
  if (doc.ruleKinds && doc.ruleKinds.length > 0) filter.kind = { $in: doc.ruleKinds };
  if (doc.maxAgeDays != null) filter.updatedAt = { $gte: new Date(Date.now() - doc.maxAgeDays * 24 * 60 * 60 * 1000) };
  if (doc.minSizeBytes != null) filter.sizeBytes = { $gte: doc.minSizeBytes };
  return filter;
}

export async function listCollections(userId: string): Promise<CollectionDTO[]> {
  const docs = await Collection.find({ ownerId: new Types.ObjectId(userId) }).sort({ createdAt: -1 }).limit(50).lean().exec();
  if (docs.length === 0) return [];
  // One aggregation pass computes every collection's live count (no N+1).
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const facetSpec: Record<string, PipelineStage[]> = {};
  for (const d of docs) {
    const m: Record<string, unknown> = {};
    if (d.ruleKinds && d.ruleKinds.length > 0) m.kind = { $in: d.ruleKinds };
    if (d.maxAgeDays != null) m.updatedAt = { $gte: new Date(now - d.maxAgeDays * dayMs) };
    if (d.minSizeBytes != null) m.sizeBytes = { $gte: d.minSizeBytes };
    facetSpec[String(d._id)] = [{ $match: m }, { $count: "count" }] as PipelineStage[];
  }
  const pipeline: PipelineStage[] = [
    { $match: { ownerId: new Types.ObjectId(userId), trashedAt: null, kind: { $ne: "folder" } } },
    { $facet: facetSpec } as PipelineStage,
  ];
  const agg = (await FileItem.aggregate(pipeline)) as Record<string, { count: number }[]>[];
  const facet = agg[0] ?? {};
  return docs.map((d) => collectionDTO(d as never, facet[String(d._id)]?.[0]?.count ?? 0));
}

export async function createCollection(
  userId: string,
  input: { name: string; ruleKinds?: string[]; maxAgeDays?: number | null; minSizeBytes?: number | null },
): Promise<CollectionDTO> {
  const doc = await Collection.create({
    ownerId: new Types.ObjectId(userId),
    name: input.name,
    ruleKinds: input.ruleKinds ?? [],
    maxAgeDays: input.maxAgeDays ?? null,
    minSizeBytes: input.minSizeBytes ?? null,
  });
  const actor = await User.findById(userId).select("name").lean().exec();
  await logActivity({ userId, actorName: actor?.name ?? "", type: "collection.created", detail: `Created smart collection "${input.name}"` });
  const count = await FileItem.countDocuments(ruleFilter(userId, doc.toObject() as never));
  return collectionDTO(doc.toObject() as never, count);
}

export async function deleteCollection(userId: string, id: string): Promise<void> {
  const doc = await Collection.findOne({ _id: id, ownerId: new Types.ObjectId(userId) }).lean().exec();
  if (!doc) throw notFound("Collection not found");
  await Collection.deleteOne({ _id: doc._id });
  const actor = await User.findById(userId).select("name").lean().exec();
  await logActivity({ userId, actorName: actor?.name ?? "", type: "collection.deleted", detail: `Deleted smart collection "${doc.name}"` });
}

export async function listCollectionItems(userId: string, id: string, limitRaw?: number): Promise<FileDTO[]> {
  const doc = await Collection.findOne({ _id: id, ownerId: new Types.ObjectId(userId) }).lean().exec();
  if (!doc) throw notFound("Collection not found");
  const limit = clampLimit(limitRaw ? String(limitRaw) : null, 50, 100);
  const items = await FileItem.find(ruleFilter(userId, doc)).sort({ updatedAt: -1, _id: -1 }).limit(limit).lean().exec();
  return items.map((f) => fileDTO(f as never, userId));
}
