import { Schema, model, models, type Model, type InferSchemaType } from "mongoose";

const collectionSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    ruleKinds: { type: [String], default: [] },
    maxAgeDays: { type: Number, default: null, min: 0 },
    minSizeBytes: { type: Number, default: null, min: 0 },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

collectionSchema.index({ ownerId: 1, createdAt: -1 });

export type CollectionDoc = InferSchemaType<typeof collectionSchema>;
export const Collection: Model<CollectionDoc> = (models.Collection as Model<CollectionDoc>) ?? model<CollectionDoc>("Collection", collectionSchema);
