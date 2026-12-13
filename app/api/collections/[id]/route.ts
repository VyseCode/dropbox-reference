import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { deleteCollection } from "@/lib/services/collections-service";

export const DELETE = withErrors(async (_req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  await deleteCollection(user.id, id);
  return ok({ deleted: true });
});
