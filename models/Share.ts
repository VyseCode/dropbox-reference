import { Schema, model, models, type Model, type InferSchemaType } from "mongoose";

const shareSchema = new Schema(
  {
    fileId: { type: Schema.Types.ObjectId, ref: "FileItem", required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    token: { type: String, required: true, unique: true },
    passwordHash: { type: String, default: null, select: false },
    expiresAt: { type: Date, default: null },
    // Branded transfer fields (all optional; legacy links render with defaults).
    title: { type: String, default: "", trim: true, maxlength: 120 },
    message: { type: String, default: "", trim: true, maxlength: 500 },
    accentColor: { type: String, default: "#0061ff", maxlength: 7 },
    logoInitial: { type: String, default: "", maxlength: 1 },
    maxDownloads: { type: Number, default: null, min: 1 },
    requireEmail: { type: Boolean, default: false },
    lastRecipientEmail: { type: String, default: "", maxlength: 254 },
    viewCount: { type: Number, default: 0, min: 0 },
    downloadCount: { type: Number, default: 0, min: 0 },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

shareSchema.index({ ownerId: 1, createdAt: -1, _id: -1 });
shareSchema.index({ fileId: 1 });

export type ShareDoc = InferSchemaType<typeof shareSchema>;
export const Share: Model<ShareDoc> = (models.Share as Model<ShareDoc>) ?? model<ShareDoc>("Share", shareSchema);
