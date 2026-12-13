import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { restoreFile } from "@/lib/services/files-service";

export const POST = withErrors(async (_req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const file = await restoreFile(user.id, id);
  return ok(file);
});
