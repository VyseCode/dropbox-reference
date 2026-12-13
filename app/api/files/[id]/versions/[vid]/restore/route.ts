import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { restoreVersion } from "@/lib/services/files-service";

export const POST = withErrors(async (_req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id, vid } = await ctx.params;
  const file = await restoreVersion(user.id, id, vid);
  return ok(file);
});
