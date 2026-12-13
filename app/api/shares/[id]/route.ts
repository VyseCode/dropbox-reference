import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { revokeShare } from "@/lib/services/shares-service";

export const DELETE = withErrors(async (_req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  await revokeShare(user.id, id);
  return ok({ revoked: true });
});
