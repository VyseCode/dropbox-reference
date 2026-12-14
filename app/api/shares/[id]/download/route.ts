import { connectDB } from "@/lib/db";
import { ok, withErrors } from "@/lib/errors";
import { publicShareAccessSchema } from "@/lib/domain/validation";
import { downloadPublicShare } from "@/lib/services/shares-service";

export const POST = withErrors(async (req, ctx) => {
  await connectDB();
  const { id } = await ctx.params;
  const body = publicShareAccessSchema.parse(await req.json().catch(() => ({})));
  const result = await downloadPublicShare(id, body?.password, body?.email);
  return ok(result);
});
