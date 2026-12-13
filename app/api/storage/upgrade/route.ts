import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { upgradePlanSchema } from "@/lib/domain/validation";
import { upgradePlan } from "@/lib/services/storage-service";

export const POST = withErrors(async (req) => {
  await connectDB();
  const user = await requireUser();
  const body = upgradePlanSchema.parse(await req.json());
  const storage = await upgradePlan(user.id, body.plan);
  return ok(storage);
});
