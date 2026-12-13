import { Types } from "mongoose";
import { User } from "@/models/User";
import { hashPassword, verifyPassword, type SessionUser } from "@/lib/auth";
import { badRequest, conflict, unauthorized } from "@/lib/errors";
import { publicUser } from "./serialize";
import { logActivity } from "./activity";
import type { PublicUser as PublicUserDTO } from "@/lib/domain/types";

export async function registerUser(input: { email: string; name: string; password: string }): Promise<{ user: PublicUserDTO; session: SessionUser }> {
  const existing = await User.findOne({ email: input.email }).lean().exec();
  if (existing) throw conflict("An account with this email already exists");
  const passwordHash = await hashPassword(input.password);
  const hue = [...input.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 0);
  const user = await User.create({
    email: input.email,
    name: input.name,
    passwordHash,
    avatarHue: hue,
    plan: "basic",
    defaultView: "list",
  });
  await logActivity({ userId: user._id.toString(), actorName: user.name, type: "user.registered", detail: "Created Boxdrop account" });
  const lean = await User.findById(user._id).lean().exec();
  return {
    user: publicUser(lean!),
    session: { id: user._id.toString(), email: user.email, name: user.name },
  };
}

export async function loginUser(input: { email: string; password: string }): Promise<{ user: PublicUserDTO; session: SessionUser }> {
  const user = await User.findOne({ email: input.email }).select("+passwordHash").lean().exec();
  if (!user) throw unauthorized("Invalid email or password");
  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) throw unauthorized("Invalid email or password");
  return {
    user: publicUser(user),
    session: { id: user._id.toString(), email: user.email, name: user.name },
  };
}

export async function getUserById(id: string): Promise<PublicUserDTO | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  const user = await User.findById(id).lean().exec();
  return user ? publicUser(user) : null;
}

export async function patchMe(
  userId: string,
  patch: { name?: string; bio?: string; avatarHue?: number; defaultView?: "list" | "grid"; currentPassword?: string; newPassword?: string },
): Promise<PublicUserDTO> {
  const update: Record<string, unknown> = {};
  if (patch.name !== undefined) update.name = patch.name;
  if (patch.bio !== undefined) update.bio = patch.bio;
  if (patch.avatarHue !== undefined) update.avatarHue = patch.avatarHue;
  if (patch.defaultView !== undefined) update.defaultView = patch.defaultView;
  if (patch.newPassword) {
    const user = await User.findById(userId).select("+passwordHash").lean().exec();
    if (!user) throw unauthorized();
    const ok = await verifyPassword(patch.currentPassword ?? "", user.passwordHash);
    if (!ok) throw badRequest("Current password is incorrect");
    update.passwordHash = await hashPassword(patch.newPassword);
  }
  const updated = await User.findByIdAndUpdate(userId, { $set: update }, { new: true }).lean().exec();
  if (!updated) throw unauthorized();
  return publicUser(updated);
}
