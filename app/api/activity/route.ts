import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { activityQuerySchema } from "@/lib/domain/validation";
import { listActivity } from "@/lib/services/activity-service";

export const GET = withErrors(async (req) => {
  await connectDB();
  const user = await requireUser();
  const url = new URL(req.url);
  const q = activityQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
  const result = await listActivity(user.id, { fileId: q.fileId, limit: q.limit, cursor: q.cursor });
  return ok(result.items, 200, { nextCursor: result.nextCursor });
});
