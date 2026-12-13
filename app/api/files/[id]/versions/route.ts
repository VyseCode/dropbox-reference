import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { listVersions } from "@/lib/services/files-service";

export const GET = withErrors(async (_req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const versions = await listVersions(user.id, id);
  return ok(versions);
});
