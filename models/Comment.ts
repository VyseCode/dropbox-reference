import { Schema, model, models, type Model, type InferSchemaType } from "mongoose";

const commentSchema = new Schema(
  {
    fileId: { type: Schema.Types.ObjectId, ref: "FileItem", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    authorName: { type: String, default: "" },
    body: { type: String, required: true, trim: true, maxlength: 1000 },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    deletedAt: { type: Date, default: null },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

commentSchema.index({ fileId: 1, createdAt: -1, _id: -1 });
commentSchema.index({ authorId: 1, createdAt: -1 });

export type CommentDoc = InferSchemaType<typeof commentSchema>;
export const Comment: Model<CommentDoc> = (models.Comment as Model<CommentDoc>) ?? model<CommentDoc>("Comment", commentSchema);
