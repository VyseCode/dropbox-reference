import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { patchMemberSchema } from "@/lib/domain/validation";
import { patchMember, removeMember } from "@/lib/services/files-service";

export const PATCH = withErrors(async (req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id, userId } = await ctx.params;
  const body = patchMemberSchema.parse(await req.json());
  const file = await patchMember(user.id, id, userId, body.role);
  return ok(file);
});

export const DELETE = withErrors(async (_req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id, userId } = await ctx.params;
  const file = await removeMember(user.id, id, userId);
  return ok(file);
});
