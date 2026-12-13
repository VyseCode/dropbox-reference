import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { listFiles } from "@/lib/services/files-service";

export const GET = withErrors(async () => {
  await connectDB();
  const user = await requireUser();
  const result = await listFiles(user.id, { view: "shared", limit: 100 });
  return ok(result.items, 200, { nextCursor: result.nextCursor });
});
