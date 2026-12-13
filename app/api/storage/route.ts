import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { getStorage } from "@/lib/services/storage-service";

export const GET = withErrors(async () => {
  await connectDB();
  const user = await requireUser();
  const storage = await getStorage(user.id);
  return ok(storage);
});
