import { Schema, model, models, type Model, type InferSchemaType, type Types } from "mongoose";

export const FILE_KINDS = ["folder", "doc", "sheet", "slides", "image", "video", "audio", "archive", "pdf", "other"] as const;
export type FileKind = (typeof FILE_KINDS)[number];

const versionSchema = new Schema(
  {
    sizeBytes: { type: Number, required: true, min: 0 },
    contentText: { type: String, default: "", maxlength: 20000 },
    note: { type: String, default: "", maxlength: 200 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdByName: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const memberSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["viewer", "editor"], required: true },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const fileItemSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    parentId: { type: Schema.Types.ObjectId, ref: "FileItem", default: null },
    kind: { type: String, enum: FILE_KINDS, required: true },
    name: { type: String, required: true, trim: true, maxlength: 255 },
    nameLower: { type: String, required: true, lowercase: true, trim: true },
    sizeBytes: { type: Number, default: 0, min: 0 },
    contentText: { type: String, default: "", maxlength: 20000 },
    starred: { type: Boolean, default: false },
    trashedAt: { type: Date, default: null },
    trashedFromParentId: { type: Schema.Types.ObjectId, ref: "FileItem", default: null },
    members: { type: [memberSchema], default: [] },
    versions: { type: [versionSchema], default: [] },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

fileItemSchema.index({ ownerId: 1, parentId: 1, trashedAt: 1, nameLower: 1 });
fileItemSchema.index({ ownerId: 1, trashedAt: 1, updatedAt: -1, _id: -1 });
fileItemSchema.index({ ownerId: 1, starred: 1, trashedAt: 1 });
fileItemSchema.index({ "members.userId": 1, trashedAt: 1 });
fileItemSchema.index({ name: "text", contentText: "text" });

export type FileItemDoc = InferSchemaType<typeof fileItemSchema>;
export type FileVersion = FileItemDoc["versions"][number];
export type FileMember = FileItemDoc["members"][number];
export const FileItem: Model<FileItemDoc> = (models.FileItem as Model<FileItemDoc>) ?? model<FileItemDoc>("FileItem", fileItemSchema);

export function oid(v: unknown): Types.ObjectId {
  return v as Types.ObjectId;
}
