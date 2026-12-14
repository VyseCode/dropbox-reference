import { Schema, model, models, type Model, type InferSchemaType } from "mongoose";

export const ACTIVITY_TYPES = [
  "file.created", "file.renamed", "file.moved", "file.copied", "file.trashed",
  "file.restored", "file.deleted", "file.starred", "file.unstarred", "file.edited",
  "file.version_restored", "share.created", "share.revoked", "share.downloaded",
  "member.added", "member.removed", "member.role_changed", "collection.created",
  "collection.deleted", "plan.upgraded", "user.registered",
  "comment.added", "comment.edited", "comment.resolved", "comment.reopened", "comment.deleted",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

const activitySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorName: { type: String, default: "" },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    fileId: { type: Schema.Types.ObjectId, ref: "FileItem", default: null },
    fileName: { type: String, default: "" },
    detail: { type: String, default: "", maxlength: 300 },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

activitySchema.index({ userId: 1, createdAt: -1, _id: -1 });
activitySchema.index({ fileId: 1, createdAt: -1, _id: -1 });

export type ActivityDoc = InferSchemaType<typeof activitySchema>;
export const Activity: Model<ActivityDoc> = (models.Activity as Model<ActivityDoc>) ?? model<ActivityDoc>("Activity", activitySchema);
