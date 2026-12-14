import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { patchCommentSchema } from "@/lib/domain/validation";
import { deleteComment, patchComment } from "@/lib/services/comments-service";

export const PATCH = withErrors(async (req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id, cid } = await ctx.params;
  const body = patchCommentSchema.parse(await req.json());
  const comment = await patchComment(user.id, id, cid, body);
  return ok(comment);
});

export const DELETE = withErrors(async (_req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id, cid } = await ctx.params;
  await deleteComment(user.id, id, cid);
  return ok({ deleted: true });
});
