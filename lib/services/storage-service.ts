import { Types } from "mongoose";
import { FileItem } from "@/models/FileItem";
import { User, PLAN_QUOTA_BYTES, PLANS, type Plan } from "@/models/User";
import { conflict, notFound } from "@/lib/errors";
import { fileDTO, idStr } from "./serialize";
import { logActivity } from "./activity";
import type { InsightsDTO, StorageDTO } from "@/lib/domain/types";

export async function getStorage(userId: string): Promise<StorageDTO> {
  const user = await User.findById(userId).select("plan").lean().exec();
  if (!user) throw notFound("User not found");
  const uid = new Types.ObjectId(userId);
  const [agg] = await FileItem.aggregate([
    { $match: { ownerId: uid, trashedAt: null } },
    { $group: { _id: null, bytes: { $sum: "$sizeBytes" }, files: { $sum: { $cond: [{ $ne: ["$kind", "folder"] }, 1, 0] } }, folders: { $sum: { $cond: [{ $eq: ["$kind", "folder"] }, 1, 0] } } } },
  ]);
  const used = agg?.bytes ?? 0;
  const quota = PLAN_QUOTA_BYTES[user.plan as Plan];
  return {
    usedBytes: used,
    quotaBytes: quota,
    plan: user.plan as Plan,
    fileCount: agg?.files ?? 0,
    folderCount: agg?.folders ?? 0,
    percentUsed: quota > 0 ? Math.min(100, Math.round((used / quota) * 10000) / 100) : 0,
  };
}

export async function upgradePlan(userId: string, plan: Plan): Promise<StorageDTO> {
  const user = await User.findById(userId).select("plan name").lean().exec();
  if (!user) throw notFound("User not found");
  const order = PLANS.indexOf(plan);
  const current = PLANS.indexOf(user.plan as Plan);
  if (order <= current) throw conflict("This plan is not an upgrade from your current plan");
  await User.findByIdAndUpdate(userId, { $set: { plan } });
  await logActivity({ userId, actorName: user.name, type: "plan.upgraded", detail: `Upgraded to ${plan} (simulated)` });
  return getStorage(userId);
}

export async function getInsights(userId: string): Promise<InsightsDTO> {
  const uid = new Types.ObjectId(userId);
  const largest = await FileItem.find({ ownerId: uid, trashedAt: null, kind: { $ne: "folder" } })
    .sort({ sizeBytes: -1, _id: -1 }).limit(10).lean().exec();
  const all = await FileItem.find({ ownerId: uid, trashedAt: null, kind: { $ne: "folder" } })
    .select("nameLower name sizeBytes kind").lean().exec();
  const byKey = new Map<string, { name: string; sizeBytes: number; count: number; fileIds: string[] }>();
  const byKind = new Map<string, { kind: string; count: number; bytes: number }>();
  let total = 0;
  for (const f of all) {
    total += f.sizeBytes ?? 0;
    const k = `${f.nameLower}::${f.sizeBytes}`;
    const entry = byKey.get(k) ?? { name: f.name, sizeBytes: f.sizeBytes ?? 0, count: 0, fileIds: [] };
    entry.count += 1;
    entry.fileIds.push(idStr(f._id));
    byKey.set(k, entry);
    const bk = byKind.get(f.kind) ?? { kind: f.kind, count: 0, bytes: 0 };
    bk.count += 1;
    bk.bytes += f.sizeBytes ?? 0;
    byKind.set(f.kind, bk);
  }
  const duplicates = [...byKey.values()]
    .filter((d) => d.count > 1)
    .map((d) => ({ ...d, totalBytes: d.sizeBytes * d.count }))
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .slice(0, 10);
  return {
    largest: largest.map((f) => fileDTO(f as never, userId)),
    duplicates,
    byKind: [...byKind.values()].sort((a, b) => b.bytes - a.bytes),
    totalBytes: total,
    fileCount: all.length,
  };
}
