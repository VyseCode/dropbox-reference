import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { createCommentSchema, listCommentsQuerySchema } from "@/lib/domain/validation";
import { createComment, listComments } from "@/lib/services/comments-service";

export const GET = withErrors(async (req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const q = listCommentsQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
  const result = await listComments(user.id, id, { limit: q.limit, cursor: q.cursor });
  return ok(result.items, 200, { nextCursor: result.nextCursor });
});

export const POST = withErrors(async (req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const body = createCommentSchema.parse(await req.json());
  const comment = await createComment(user.id, id, body.body);
  return ok(comment, 201);
});
