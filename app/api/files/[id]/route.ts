import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { patchFileSchema } from "@/lib/domain/validation";
import { deleteForever, getFile, getPath, patchFile, trashFile } from "@/lib/services/files-service";

export const GET = withErrors(async (_req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const file = await getFile(user.id, id);
  const path = await getPath(user.id, id);
  return ok({ file, path });
});

export const PATCH = withErrors(async (req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const body = patchFileSchema.parse(await req.json());
  const file = await patchFile(user.id, id, body);
  return ok(file);
});

export const DELETE = withErrors(async (req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const url = new URL(req.url);
  if (url.searchParams.get("permanent") === "1") {
    await deleteForever(user.id, id);
    return ok({ deleted: true });
  }
  const file = await trashFile(user.id, id);
  return ok(file);
});
