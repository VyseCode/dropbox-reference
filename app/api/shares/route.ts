import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { createShareSchema } from "@/lib/domain/validation";
import { createShare, listMyShares } from "@/lib/services/shares-service";

export const GET = withErrors(async () => {
  await connectDB();
  const user = await requireUser();
  const shares = await listMyShares(user.id);
  return ok(shares);
});

export const POST = withErrors(async (req) => {
  await connectDB();
  const user = await requireUser();
  const body = createShareSchema.parse(await req.json());
  const share = await createShare(user.id, body);
  return ok(share, 201);
});
