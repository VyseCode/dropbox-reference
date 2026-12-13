import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { getInsights } from "@/lib/services/storage-service";

export const GET = withErrors(async () => {
  await connectDB();
  const user = await requireUser();
  const insights = await getInsights(user.id);
  return ok(insights);
});
