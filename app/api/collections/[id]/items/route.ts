import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { listCollectionItems } from "@/lib/services/collections-service";

export const GET = withErrors(async (req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const limit = url.searchParams.get("limit") ? Number(url.searchParams.get("limit")) : undefined;
  const items = await listCollectionItems(user.id, id, limit);
  return ok(items);
});
