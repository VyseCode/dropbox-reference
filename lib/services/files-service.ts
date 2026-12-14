import { Types } from "mongoose";
import { FileItem, type FileItemDoc } from "@/models/FileItem";
import { Comment } from "@/models/Comment";
import { User } from "@/models/User";
import { badRequest, conflict, forbidden, notFound } from "@/lib/errors";
import { clampLimit, cleanSearch, decodeCursor, encodeCursor, escapeRegex } from "@/lib/pagination";
import { fileDTO, idStr, myRoleFor, type MyRole, type WithId } from "./serialize";
import { logActivity } from "./activity";
import type { FileDTO, FileVersionDTO } from "@/lib/domain/types";

const FILE_PROJECTION = "ownerId parentId kind name nameLower sizeBytes contentText starred trashedAt trashedFromParentId members versions createdAt updatedAt";

export interface ListResult {
  items: FileDTO[];
  nextCursor: string | null;
}

const ROLE_RANK: Record<MyRole, number> = { viewer: 1, editor: 2, owner: 3 };

function maxRole(a: MyRole | null, b: MyRole | null): MyRole | null {
  if (!a) return b;
  if (!b) return a;
  return ROLE_RANK[a] >= ROLE_RANK[b] ? a : b;
}

/**
 * Load a doc and resolve the caller's effective role: direct ownership/membership
 * on the doc itself, inherited from any ancestor folder membership. Owner bypass
 * is explicit. Returns 404 (ownership hiding) when the caller has no grant, or
 * when any ancestor folder is trashed (contents of a trashed folder are hidden).
 */
export async function loadVisible(userId: string, id: string): Promise<{ doc: WithId<FileItemDoc>; role: MyRole }> {
  if (!Types.ObjectId.isValid(id)) throw notFound("File not found");
  const doc = (await FileItem.findById(id).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc> | null;
  if (!doc) throw notFound("File not found");
  let role = myRoleFor(doc, userId);
  if (role !== "owner") {
    let cur: WithId<FileItemDoc> | null = doc;
    const seen = new Set<string>([idStr(doc._id)]);
    while (cur?.parentId) {
      const pid = idStr(cur.parentId);
      if (seen.has(pid)) break;
      seen.add(pid);
      const parent = (await FileItem.findById(pid).select("ownerId parentId kind trashedAt members").lean().exec()) as WithId<FileItemDoc> | null;
      if (!parent) break;
      if (parent.trashedAt) throw notFound("File not found");
      role = maxRole(role, myRoleFor(parent, userId));
      if (role === "owner") break;
      cur = parent;
    }
  }
  if (!role) throw notFound("File not found");
  return { doc, role };
}

async function loadFolderForWrite(userId: string, parentId: string | null, needEditor: boolean): Promise<void> {
  if (!parentId) return;
  const { doc, role } = await loadVisible(userId, parentId);
  if (doc.kind !== "folder") throw badRequest("Parent is not a folder");
  if (doc.trashedAt) throw badRequest("Parent folder is in trash");
  if (needEditor && role === "viewer") throw forbidden("Viewers cannot modify this folder");
}

async function assertUniqueName(ownerId: string, parentId: string | null, name: string, excludeId?: string): Promise<void> {
  const q: Record<string, unknown> = {
    ownerId: new Types.ObjectId(ownerId),
    parentId: parentId ? new Types.ObjectId(parentId) : null,
    nameLower: name.toLowerCase(),
    trashedAt: null,
  };
  if (excludeId) q._id = { $ne: new Types.ObjectId(excludeId) };
  const dup = await FileItem.findOne(q).select("_id").lean().exec();
  if (dup) throw conflict("An item with this name already exists in this folder");
}

async function actorName(userId: string): Promise<string> {
  const u = await User.findById(userId).select("name").lean().exec();
  return u?.name ?? "";
}

/** All item ids visible to the user through sharing: direct memberships plus descendants of shared folders. */
async function visibleSharedIds(userId: string): Promise<string[]> {
  const uid = new Types.ObjectId(userId);
  const direct = (await FileItem.find({ "members.userId": uid, trashedAt: null }).select("_id kind").lean().exec()) as { _id: unknown; kind: string }[];
  const ids = new Set<string>(direct.map((d) => idStr(d._id)));
  let frontier = direct.filter((d) => d.kind === "folder").map((d) => idStr(d._id));
  while (frontier.length > 0) {
    const children = (await FileItem.find({ parentId: { $in: frontier.map((x) => new Types.ObjectId(x)) }, trashedAt: null })
      .select("_id kind").lean().exec()) as { _id: unknown; kind: string }[];
    const next: string[] = [];
    for (const c of children) {
      const cid = idStr(c._id);
      if (!ids.has(cid)) {
        ids.add(cid);
        if (c.kind === "folder") next.push(cid);
      }
    }
    frontier = next;
  }
  return [...ids];
}

export async function listFiles(
  userId: string,
  opts: { folderId?: string; view?: string; q?: string; sort?: string; order?: string; limit?: number; cursor?: string },
): Promise<ListResult> {
  const limit = clampLimit(opts.limit ? String(opts.limit) : null);
  const view = opts.view ?? "folder";
  const sort = opts.sort ?? (view === "recent" ? "date" : "name");
  const order = opts.order ?? (sort === "name" ? "asc" : "desc");
  const cursor = decodeCursor(opts.cursor ?? null);
  const uid = new Types.ObjectId(userId);
  const q = cleanSearch(opts.q ?? null);

  const sortSpec: Record<string, 1 | -1> =
    sort === "size" ? { sizeBytes: order === "asc" ? 1 : -1, _id: -1 }
    : sort === "date" ? { updatedAt: order === "asc" ? 1 : -1, _id: -1 }
    : { nameLower: order === "asc" ? 1 : -1, _id: -1 };

  let filter: Record<string, unknown>;

  if (q) {
    if (q.length < 2) throw badRequest("Search query must be at least 2 characters");
    const rx = new RegExp(escapeRegex(q), "i");
    const sharedIds = await visibleSharedIds(userId);
    filter = {
      trashedAt: null,
      $or: [{ ownerId: uid }, { _id: { $in: sharedIds.map((x) => new Types.ObjectId(x)) } }],
      $and: [{ $or: [{ name: rx }, { contentText: rx }] }],
    };
  } else if (view === "recent" || view === "starred") {
    const sharedIds = await visibleSharedIds(userId);
    filter = {
      trashedAt: null,
      $or: [{ ownerId: uid }, { _id: { $in: sharedIds.map((x) => new Types.ObjectId(x)) } }],
    };
    if (view === "starred") filter.starred = true;
  } else if (view === "deleted") {
    filter = { ownerId: uid, trashedAt: { $ne: null } };
  } else if (view === "shared") {
    const sharedIds = await visibleSharedIds(userId);
    filter = {
      trashedAt: null,
      ownerId: { $ne: uid },
      _id: { $in: sharedIds.map((x) => new Types.ObjectId(x)) },
    };
  } else {
    // folder view
    if (opts.folderId) {
      const { doc } = await loadVisible(userId, opts.folderId);
      if (doc.kind !== "folder") throw badRequest("Not a folder");
      if (doc.trashedAt) throw notFound("File not found");
      filter = { parentId: new Types.ObjectId(opts.folderId), trashedAt: null };
    } else {
      filter = { parentId: null, trashedAt: null, ownerId: uid };
    }
  }

  // Keyset cursor per sort key. Must use $and: the base filter may already carry an $or.
  if (cursor) {
    const cid = new Types.ObjectId(cursor.id);
    let cond: Record<string, unknown>;
    if (sort === "date") {
      const at = new Date(cursor.createdAt);
      cond = order === "asc"
        ? { $or: [{ updatedAt: { $gt: at } }, { updatedAt: at, _id: { $gt: cid } }] }
        : { $or: [{ updatedAt: { $lt: at } }, { updatedAt: at, _id: { $lt: cid } }] };
    } else if (sort === "size") {
      const v = typeof cursor.v === "number" ? cursor.v : 0;
      cond = order === "asc"
        ? { $or: [{ sizeBytes: { $gt: v } }, { sizeBytes: v, _id: { $gt: cid } }] }
        : { $or: [{ sizeBytes: { $lt: v } }, { sizeBytes: v, _id: { $lt: cid } }] };
    } else {
      const v = typeof cursor.v === "string" ? cursor.v : "";
      cond = order === "asc"
        ? { $or: [{ nameLower: { $gt: v } }, { nameLower: v, _id: { $gt: cid } }] }
        : { $or: [{ nameLower: { $lt: v } }, { nameLower: v, _id: { $lt: cid } }] };
    }
    filter = { $and: [filter, cond] };
  }

  // Aggregate so list payloads never drag version contentText along (only counts are needed).
  const docs = (await FileItem.aggregate([
    { $match: filter },
    { $sort: sortSpec },
    { $limit: limit + 1 },
    {
      $project: {
        ownerId: 1, parentId: 1, kind: 1, name: 1, nameLower: 1, sizeBytes: 1, contentText: 1,
        starred: 1, trashedAt: 1, trashedFromParentId: 1, members: 1, createdAt: 1, updatedAt: 1,
        versions: {
          $map: {
            input: { $ifNull: ["$versions", []] },
            as: "v",
            in: { _id: "$$v._id", sizeBytes: "$$v.sizeBytes", note: "$$v.note", createdByName: "$$v.createdByName", createdAt: "$$v.createdAt" },
          },
        },
      },
    },
  ])) as WithId<FileItemDoc>[];

  const hasMore = docs.length > limit;
  const page = hasMore ? docs.slice(0, limit) : docs;
  let nextCursor: string | null = null;
  if (hasMore && page.length > 0) {
    const last = page[page.length - 1];
    nextCursor = encodeCursor({
      createdAt: new Date(last.updatedAt).toISOString(),
      id: idStr(last._id),
      v: sort === "size" ? (last.sizeBytes ?? 0) : sort === "name" ? (last.nameLower ?? last.name.toLowerCase()) : undefined,
    });
  }
  // Comment counts for the page in one grouped query (soft-deleted excluded).
  const counts = page.length > 0
    ? await Comment.aggregate<{ _id: Types.ObjectId; n: number }>([
        { $match: { fileId: { $in: page.map((d) => d._id) }, deletedAt: null } },
        { $group: { _id: "$fileId", n: { $sum: 1 } } },
      ])
    : [];
  const countById = new Map(counts.map((c) => [idStr(c._id), c.n]));
  // Effective roles for shared descendants need ancestor resolution; resolve per item only when not owner.
  const items: FileDTO[] = [];
  for (const d of page) {
    const cc = countById.get(idStr(d._id)) ?? 0;
    if (idStr(d.ownerId) === userId) {
      items.push(fileDTO(d, userId, "owner", cc));
    } else {
      try {
        const { role } = await loadVisible(userId, idStr(d._id));
        items.push(fileDTO(d, userId, role, cc));
      } catch {
        items.push(fileDTO(d, userId, "viewer", cc));
      }
    }
  }
  return { items, nextCursor };
}

export async function getFile(userId: string, id: string): Promise<FileDTO> {
  const { doc, role } = await loadVisible(userId, id);
  const commentCount = await Comment.countDocuments({ fileId: doc._id, deletedAt: null });
  return fileDTO(doc, userId, role, commentCount);
}

export async function getPath(userId: string, id: string): Promise<{ id: string; name: string; kind: string }[]> {
  const { doc } = await loadVisible(userId, id);
  const chain: { id: string; name: string; kind: string }[] = [];
  let cur: WithId<FileItemDoc> | null = doc;
  const seen = new Set<string>([id]);
  while (cur?.parentId) {
    const pid = idStr(cur.parentId);
    if (seen.has(pid)) break;
    seen.add(pid);
    const parent = (await FileItem.findById(pid).select("name kind parentId").lean().exec()) as WithId<FileItemDoc> | null;
    if (!parent) break;
    chain.unshift({ id: pid, name: parent.name, kind: parent.kind });
    cur = parent;
  }
  return chain;
}

export async function createFile(
  userId: string,
  input: { kind: FileItemDoc["kind"]; name: string; parentId?: string | null; sizeBytes?: number; contentText?: string },
): Promise<FileDTO> {
  const parentId = input.parentId ?? null;
  await loadFolderForWrite(userId, parentId, true);
  // New items inside a shared folder belong to the folder owner.
  let ownerId = userId;
  if (parentId) {
    const parent = (await FileItem.findById(parentId).select("ownerId").lean().exec()) as FileItemDoc | null;
    if (parent) ownerId = idStr(parent.ownerId);
  }
  await assertUniqueName(ownerId, parentId, input.name);
  const isFolder = input.kind === "folder";
  const doc = await FileItem.create({
    ownerId: new Types.ObjectId(ownerId),
    parentId: parentId ? new Types.ObjectId(parentId) : null,
    kind: input.kind,
    name: input.name.trim(),
    nameLower: input.name.trim().toLowerCase(),
    sizeBytes: isFolder ? 0 : (input.sizeBytes ?? 0),
    contentText: isFolder ? "" : (input.contentText ?? ""),
    starred: false,
    members: [],
    versions: [],
  });
  const name = await actorName(userId);
  await logActivity({ userId, actorName: name, type: "file.created", fileId: doc._id.toString(), fileName: doc.name, detail: isFolder ? "Created folder" : "Created file (simulated)" });
  const lean = (await FileItem.findById(doc._id).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
  return fileDTO(lean, userId, ownerId === userId ? "owner" : "editor");
}

export async function patchFile(
  userId: string,
  id: string,
  patch: { name?: string; starred?: boolean; contentText?: string; sizeBytes?: number },
): Promise<FileDTO> {
  const { doc, role } = await loadVisible(userId, id);
  if (doc.trashedAt) throw notFound("File not found");
  const isStarOnly = patch.name === undefined && patch.contentText === undefined && patch.sizeBytes === undefined;
  if (!isStarOnly && role === "viewer") throw forbidden("Viewers cannot modify this item");
  const update: Record<string, unknown> = {};
  const name = await actorName(userId);
  if (patch.name !== undefined) {
    const trimmed = patch.name.trim();
    await assertUniqueName(idStr(doc.ownerId), doc.parentId ? idStr(doc.parentId) : null, trimmed, id);
    update.name = trimmed;
    update.nameLower = trimmed.toLowerCase();
    await logActivity({ userId, actorName: name, type: "file.renamed", fileId: id, fileName: trimmed, detail: `Renamed from "${doc.name}"` });
  }
  if (patch.starred !== undefined) {
    update.starred = patch.starred;
    await logActivity({ userId, actorName: name, type: patch.starred ? "file.starred" : "file.unstarred", fileId: id, fileName: doc.name });
  }
  if (patch.contentText !== undefined || patch.sizeBytes !== undefined) {
    if (doc.kind === "folder") throw badRequest("Folders cannot have content");
    const newContent = patch.contentText ?? doc.contentText ?? "";
    const newSize = patch.sizeBytes ?? doc.sizeBytes ?? 0;
    const versions = [...(doc.versions ?? []), {
      sizeBytes: doc.sizeBytes ?? 0,
      contentText: doc.contentText ?? "",
      note: "Previous version",
      createdBy: new Types.ObjectId(userId),
      createdByName: name,
      createdAt: new Date(),
    }].slice(-20);
    update.contentText = newContent;
    update.sizeBytes = newSize;
    update.versions = versions;
    await logActivity({ userId, actorName: name, type: "file.edited", fileId: id, fileName: doc.name, detail: "Edited content (new version saved)" });
  }
  const updated = (await FileItem.findByIdAndUpdate(id, { $set: update }, { new: true }).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
  return fileDTO(updated, userId, role);
}

export async function listVersions(userId: string, id: string): Promise<FileVersionDTO[]> {
  const { doc } = await loadVisible(userId, id);
  return (doc.versions ?? []).map((v) => ({
    id: idStr(v._id),
    sizeBytes: v.sizeBytes,
    contentText: v.contentText ?? "",
    note: v.note ?? "",
    createdByName: v.createdByName ?? "",
    createdAt: v.createdAt ? new Date(v.createdAt).toISOString() : "",
  })).reverse();
}

export async function restoreVersion(userId: string, id: string, versionId: string): Promise<FileDTO> {
  const { doc, role } = await loadVisible(userId, id);
  if (role === "viewer") throw forbidden("Viewers cannot restore versions");
  if (doc.trashedAt) throw notFound("File not found");
  const version = (doc.versions ?? []).find((v) => idStr(v._id) === versionId);
  if (!version) throw notFound("Version not found");
  const name = await actorName(userId);
  const versions = [...(doc.versions ?? []), {
    sizeBytes: doc.sizeBytes ?? 0,
    contentText: doc.contentText ?? "",
    note: "Before restore",
    createdBy: new Types.ObjectId(userId),
    createdByName: name,
    createdAt: new Date(),
  }].slice(-20);
  const updated = (await FileItem.findByIdAndUpdate(id, {
    $set: { contentText: version.contentText ?? "", sizeBytes: version.sizeBytes, versions },
  }, { new: true }).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
  await logActivity({ userId, actorName: name, type: "file.version_restored", fileId: id, fileName: doc.name, detail: "Restored a previous version" });
  return fileDTO(updated, userId, role);
}

async function isDescendant(candidateId: string, ancestorId: string): Promise<boolean> {
  let cur: string | null = candidateId;
  const seen = new Set<string>();
  while (cur) {
    if (cur === ancestorId) return true;
    if (seen.has(cur)) return false;
    seen.add(cur);
    const doc = (await FileItem.findById(cur).select("parentId").lean().exec()) as FileItemDoc | null;
    cur = doc?.parentId ? idStr(doc.parentId) : null;
  }
  return false;
}

export async function moveFile(userId: string, id: string, parentId: string | null): Promise<FileDTO> {
  const { doc, role } = await loadVisible(userId, id);
  if (role === "viewer") throw forbidden("Viewers cannot move items");
  if (doc.trashedAt) throw notFound("File not found");
  let newOwnerId = idStr(doc.ownerId);
  if (parentId) {
    if (doc.kind === "folder" && (await isDescendant(parentId, id))) throw badRequest("Cannot move a folder into itself");
    await loadFolderForWrite(userId, parentId, true);
    const dest = (await FileItem.findById(parentId).select("ownerId").lean().exec()) as FileItemDoc | null;
    if (dest) newOwnerId = idStr(dest.ownerId);
  } else if (newOwnerId !== userId) {
    // Moving a shared item to your own root makes you its owner.
    newOwnerId = userId;
  }
  await assertUniqueName(newOwnerId, parentId, doc.name, id);
  const updated = (await FileItem.findByIdAndUpdate(id, {
    $set: { parentId: parentId ? new Types.ObjectId(parentId) : null, ownerId: new Types.ObjectId(newOwnerId) },
  }, { new: true }).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
  const name = await actorName(userId);
  await logActivity({ userId, actorName: name, type: "file.moved", fileId: id, fileName: doc.name, detail: "Moved item" });
  return fileDTO(updated, userId, newOwnerId === userId ? "owner" : role);
}

async function copySubtree(src: WithId<FileItemDoc>, newParentId: string | null): Promise<WithId<FileItemDoc>> {
  const baseName = src.name;
  let candidate = `${baseName} (copy)`;
  let n = 2;
  while (await FileItem.findOne({ ownerId: src.ownerId, parentId: newParentId ? new Types.ObjectId(newParentId) : null, nameLower: candidate.toLowerCase(), trashedAt: null }).select("_id").lean().exec()) {
    candidate = `${baseName} (copy ${n})`;
    n += 1;
  }
  const created = await FileItem.create({
    ownerId: src.ownerId,
    parentId: newParentId ? new Types.ObjectId(newParentId) : null,
    kind: src.kind,
    name: candidate,
    nameLower: candidate.toLowerCase(),
    sizeBytes: src.sizeBytes ?? 0,
    contentText: src.contentText ?? "",
    starred: false,
    members: [],
    versions: [],
  });
  if (src.kind === "folder") {
    const children = (await FileItem.find({ parentId: src._id, trashedAt: null }).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>[];
    for (const child of children) {
      await copySubtree(child, created._id.toString());
    }
  }
  return (await FileItem.findById(created._id).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
}

export async function copyFile(userId: string, id: string): Promise<FileDTO> {
  const { doc, role } = await loadVisible(userId, id);
  if (role === "viewer") throw forbidden("Viewers cannot copy items");
  if (doc.trashedAt) throw notFound("File not found");
  const parentId = doc.parentId ? idStr(doc.parentId) : null;
  const copied = await copySubtree(doc, parentId);
  await logActivity({ userId, actorName: await actorName(userId), type: "file.copied", fileId: copied._id.toString(), fileName: copied.name, detail: `Copied from "${doc.name}"` });
  return fileDTO(copied, userId, role);
}

export async function trashFile(userId: string, id: string): Promise<FileDTO> {
  const { doc, role } = await loadVisible(userId, id);
  if (role === "viewer") throw forbidden("Viewers cannot delete items");
  if (doc.trashedAt) throw notFound("File not found");
  const updated = (await FileItem.findByIdAndUpdate(id, {
    $set: { trashedAt: new Date(), trashedFromParentId: doc.parentId ?? null },
  }, { new: true }).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
  await logActivity({ userId, actorName: await actorName(userId), type: "file.trashed", fileId: id, fileName: doc.name, detail: "Moved to trash" });
  return fileDTO(updated, userId, role);
}

export async function restoreFile(userId: string, id: string): Promise<FileDTO> {
  const { doc, role } = await loadVisible(userId, id);
  if (role === "viewer") throw forbidden("Viewers cannot restore items");
  if (!doc.trashedAt) throw badRequest("Item is not in trash");
  const parentId = doc.trashedFromParentId ? idStr(doc.trashedFromParentId) : (doc.parentId ? idStr(doc.parentId) : null);
  if (parentId) {
    const parent = (await FileItem.findById(parentId).select("trashedAt kind").lean().exec()) as FileItemDoc | null;
    if (!parent || parent.trashedAt || parent.kind !== "folder") {
      // Parent gone/trashed: restore to root.
      const updated = (await FileItem.findByIdAndUpdate(id, { $set: { trashedAt: null, trashedFromParentId: null, parentId: null } }, { new: true }).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
      await logActivity({ userId, actorName: await actorName(userId), type: "file.restored", fileId: id, fileName: doc.name, detail: "Restored to root (original folder unavailable)" });
      return fileDTO(updated, userId, role);
    }
  }
  await assertUniqueName(idStr(doc.ownerId), parentId, doc.name, id);
  const updated = (await FileItem.findByIdAndUpdate(id, { $set: { trashedAt: null, trashedFromParentId: null, parentId: parentId ? new Types.ObjectId(parentId) : null } }, { new: true }).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
  await logActivity({ userId, actorName: await actorName(userId), type: "file.restored", fileId: id, fileName: doc.name, detail: "Restored from trash" });
  return fileDTO(updated, userId, role);
}

export async function deleteForever(userId: string, id: string): Promise<void> {
  const { doc, role } = await loadVisible(userId, id);
  if (role !== "owner") throw forbidden("Only the owner can delete forever");
  if (!doc.trashedAt) throw badRequest("Item must be in trash before permanent deletion");
  const ids: string[] = [];
  async function collect(fid: string): Promise<void> {
    ids.push(fid);
    const children = (await FileItem.find({ parentId: fid }).select("_id").lean().exec()) as { _id: unknown }[];
    for (const c of children) await collect(idStr(c._id));
  }
  await collect(id);
  const { Share } = await import("@/models/Share");
  await Share.deleteMany({ fileId: { $in: ids.map((x) => new Types.ObjectId(x)) } });
  await Comment.deleteMany({ fileId: { $in: ids.map((x) => new Types.ObjectId(x)) } });
  await FileItem.deleteMany({ _id: { $in: ids.map((x) => new Types.ObjectId(x)) } });
  await logActivity({ userId, actorName: await actorName(userId), type: "file.deleted", fileId: id, fileName: doc.name, detail: "Deleted forever" });
}

export async function addMember(userId: string, fileId: string, email: string, role: "viewer" | "editor"): Promise<FileDTO> {
  const { doc, role: myRole } = await loadVisible(userId, fileId);
  if (myRole !== "owner") throw forbidden("Only the owner can share this item");
  if (doc.trashedAt) throw notFound("File not found");
  const target = await User.findOne({ email }).select("_id name").lean().exec();
  if (!target) throw notFound("No user with that email");
  const targetId = idStr(target._id);
  if (targetId === userId) throw badRequest("You already own this item");
  if ((doc.members ?? []).some((m) => idStr(m.userId) === targetId)) throw conflict("User is already a member");
  const updated = (await FileItem.findByIdAndUpdate(fileId, {
    $push: { members: { userId: new Types.ObjectId(targetId), role, addedAt: new Date() } },
  }, { new: true }).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
  await logActivity({ userId, actorName: await actorName(userId), type: "member.added", fileId, fileName: doc.name, detail: `Shared with ${email} as ${role}` });
  return fileDTO(updated, userId, myRole);
}

export async function patchMember(userId: string, fileId: string, memberUserId: string, role: "viewer" | "editor"): Promise<FileDTO> {
  const { doc, role: myRole } = await loadVisible(userId, fileId);
  if (myRole !== "owner") throw forbidden("Only the owner can change roles");
  if (!(doc.members ?? []).some((m) => idStr(m.userId) === memberUserId)) throw notFound("Member not found");
  const updated = (await FileItem.findOneAndUpdate(
    { _id: fileId, "members.userId": new Types.ObjectId(memberUserId) },
    { $set: { "members.$.role": role } },
    { new: true },
  ).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
  await logActivity({ userId, actorName: await actorName(userId), type: "member.role_changed", fileId, fileName: doc.name, detail: `Role changed to ${role}` });
  return fileDTO(updated, userId, myRole);
}

export async function removeMember(userId: string, fileId: string, memberUserId: string): Promise<FileDTO> {
  const { doc, role: myRole } = await loadVisible(userId, fileId);
  if (myRole !== "owner") throw forbidden("Only the owner can remove members");
  if (!(doc.members ?? []).some((m) => idStr(m.userId) === memberUserId)) throw notFound("Member not found");
  const updated = (await FileItem.findByIdAndUpdate(fileId, {
    $pull: { members: { userId: new Types.ObjectId(memberUserId) } },
  }, { new: true }).select(FILE_PROJECTION).lean().exec()) as WithId<FileItemDoc>;
  await logActivity({ userId, actorName: await actorName(userId), type: "member.removed", fileId, fileName: doc.name, detail: "Removed a member" });
  return fileDTO(updated, userId, myRole);
}

export async function listMembers(userId: string, fileId: string) {
  const { doc } = await loadVisible(userId, fileId);
  const memberIds = (doc.members ?? []).map((m) => m.userId);
  const users = memberIds.length
    ? await User.find({ _id: { $in: memberIds } }).select("email name").lean().exec()
    : [];
  const byId = new Map(users.map((u) => [idStr(u._id), u]));
  return (doc.members ?? []).map((m) => {
    const u = byId.get(idStr(m.userId));
    return { userId: idStr(m.userId), email: u?.email ?? "", name: u?.name ?? "", role: m.role as "viewer" | "editor" };
  });
}

// ---- Bulk operations (multi-select toolbar) ----

export type BulkAction = "trash" | "restore" | "star" | "unstar" | "move" | "deleteForever";

export interface BulkResult {
  succeeded: string[];
  failed: { id: string; message: string }[];
}

export async function bulkFiles(
  userId: string,
  action: BulkAction,
  ids: string[],
  parentId?: string | null,
): Promise<BulkResult> {
  const succeeded: string[] = [];
  const failed: { id: string; message: string }[] = [];
  for (const id of ids) {
    try {
      if (action === "trash") await trashFile(userId, id);
      else if (action === "restore") await restoreFile(userId, id);
      else if (action === "star") await patchFile(userId, id, { starred: true });
      else if (action === "unstar") await patchFile(userId, id, { starred: false });
      else if (action === "move") await moveFile(userId, id, parentId ?? null);
      else if (action === "deleteForever") await deleteForever(userId, id);
      succeeded.push(id);
    } catch (e) {
      failed.push({ id, message: e instanceof Error ? e.message : "Failed" });
    }
  }
  return { succeeded, failed };
}
