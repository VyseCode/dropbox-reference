import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { moveFileSchema } from "@/lib/domain/validation";
import { moveFile } from "@/lib/services/files-service";

export const POST = withErrors(async (req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const body = moveFileSchema.parse(await req.json());
  const file = await moveFile(user.id, id, body.parentId);
  return ok(file);
});
