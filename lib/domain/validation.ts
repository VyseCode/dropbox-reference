import { z } from "zod";
import { FILE_KINDS } from "@/models/FileItem";
import { PLANS } from "@/models/User";

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  name: z.string().trim().min(1).max(80),
  password: z.string().min(8).max(128),
}).strict();

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
}).strict();

export const patchUserSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  bio: z.string().trim().max(280).optional(),
  avatarHue: z.number().int().min(0).max(360).optional(),
  defaultView: z.enum(["list", "grid"]).optional(),
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: z.string().min(8).max(128).optional(),
}).strict().refine((v) => Object.keys(v).length > 0, { message: "Empty patch" })
  .refine((v) => (v.newPassword ? Boolean(v.currentPassword) : true), { message: "currentPassword required to change password" });

export const createFileSchema = z.object({
  kind: z.enum(FILE_KINDS),
  name: z.string().trim().min(1).max(255),
  parentId: objectId.nullable().optional(),
  sizeBytes: z.number().int().min(0).max(10 * 1024 * 1024 * 1024).optional(),
  contentText: z.string().max(20000).optional(),
}).strict();

export const patchFileSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  starred: z.boolean().optional(),
  contentText: z.string().max(20000).optional(),
  sizeBytes: z.number().int().min(0).max(10 * 1024 * 1024 * 1024).optional(),
}).strict().refine((v) => Object.keys(v).length > 0, { message: "Empty patch" });

export const moveFileSchema = z.object({
  parentId: objectId.nullable(),
}).strict();

export const createShareSchema = z.object({
  fileId: objectId,
  expiresInDays: z.number().int().min(1).max(365).optional(),
  password: z.string().min(4).max(64).optional(),
}).strict();

export const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(["viewer", "editor"]),
}).strict();

export const patchMemberSchema = z.object({
  role: z.enum(["viewer", "editor"]),
}).strict();

export const createCollectionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  ruleKinds: z.array(z.enum(FILE_KINDS)).max(10).optional(),
  maxAgeDays: z.number().int().min(0).max(3650).nullable().optional(),
  minSizeBytes: z.number().int().min(0).max(10 * 1024 * 1024 * 1024).nullable().optional(),
}).strict();

export const upgradePlanSchema = z.object({
  plan: z.enum(PLANS),
}).strict();

export const publicShareAccessSchema = z.object({
  password: z.string().max(64).optional(),
}).strict().optional();

export const listFilesQuerySchema = z.object({
  folderId: objectId.optional(),
  view: z.enum(["folder", "recent", "starred", "deleted", "shared"]).optional(),
  q: z.string().max(100).optional(),
  sort: z.enum(["name", "date", "size"]).optional(),
  order: z.enum(["asc", "desc"]).optional(),
  // limit is clamped server-side in the service (clampLimit), never trusted raw.
  limit: z.coerce.number().int().min(1).optional(),
  cursor: z.string().max(500).optional(),
}).strict();

export const bulkFilesSchema = z.object({
  action: z.enum(["trash", "restore", "star", "unstar", "move", "deleteForever"]),
  ids: z.array(objectId).min(1).max(50),
  parentId: objectId.nullable().optional(),
}).strict().refine((v) => v.action !== "move" || v.parentId !== undefined, { message: "parentId required for move" });

export const createCommentSchema = z.object({
  body: z.string().trim().min(1).max(1000),
}).strict();

export const patchCommentSchema = z.object({
  body: z.string().trim().min(1).max(1000).optional(),
  resolved: z.boolean().optional(),
}).strict().refine((v) => Object.keys(v).length > 0, { message: "Empty patch" });

export const listCommentsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).optional(),
  cursor: z.string().max(500).optional(),
}).strict();

export const activityQuerySchema = z.object({
  fileId: objectId.optional(),
  limit: z.coerce.number().int().min(1).optional(),
  cursor: z.string().max(500).optional(),
}).strict();
