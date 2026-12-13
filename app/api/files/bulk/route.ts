import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { bulkFilesSchema } from "@/lib/domain/validation";
import { bulkFiles } from "@/lib/services/files-service";

export const POST = withErrors(async (req) => {
  await connectDB();
  const user = await requireUser();
  const body = bulkFilesSchema.parse(await req.json());
  const result = await bulkFiles(user.id, body.action, body.ids, body.parentId);
  return ok(result);
});
