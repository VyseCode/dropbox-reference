import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { addMemberSchema } from "@/lib/domain/validation";
import { addMember, listMembers } from "@/lib/services/files-service";

export const GET = withErrors(async (_req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const members = await listMembers(user.id, id);
  return ok(members);
});

export const POST = withErrors(async (req, ctx) => {
  await connectDB();
  const user = await requireUser();
  const { id } = await ctx.params;
  const body = addMemberSchema.parse(await req.json());
  const file = await addMember(user.id, id, body.email, body.role);
  return ok(file, 201);
});
