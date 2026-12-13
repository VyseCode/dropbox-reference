import { Schema, model, models, type Model, type InferSchemaType } from "mongoose";

export const PLANS = ["basic", "plus", "professional"] as const;
export type Plan = (typeof PLANS)[number];

export const PLAN_QUOTA_BYTES: Record<Plan, number> = {
  basic: 2 * 1024 * 1024 * 1024,
  plus: 2 * 1024 * 1024 * 1024 * 1024,
  professional: 3 * 1024 * 1024 * 1024 * 1024,
};

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    passwordHash: { type: String, required: true, select: false },
    bio: { type: String, default: "", trim: true, maxlength: 280 },
    avatarHue: { type: Number, default: 210, min: 0, max: 360 },
    plan: { type: String, enum: PLANS, default: "basic" },
    defaultView: { type: String, enum: ["list", "grid"], default: "list" },
    seedKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true, strict: true },
);

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User: Model<UserDoc> = (models.User as Model<UserDoc>) ?? model<UserDoc>("User", userSchema);
