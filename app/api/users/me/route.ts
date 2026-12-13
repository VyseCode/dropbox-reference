import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { patchUserSchema } from "@/lib/domain/validation";
import { patchMe } from "@/lib/services/auth-service";

export const PATCH = withErrors(async (req) => {
  await connectDB();
  const user = await requireUser();
  const body = patchUserSchema.parse(await req.json());
  const updated = await patchMe(user.id, body);
  return ok(updated);
});
