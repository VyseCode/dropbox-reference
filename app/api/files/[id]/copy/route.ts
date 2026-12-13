import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { copyFile } from "@/lib/services/files-service";

export const POST = withErrors(async (_req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const file = await copyFile(user.id, id);
  return ok(file, 201);
});
