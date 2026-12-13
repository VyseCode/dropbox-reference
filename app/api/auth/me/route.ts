import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { getUserById } from "@/lib/services/auth-service";

export const GET = withErrors(async () => {
  await connectDB();
  const session = await getSessionUser();
  if (!session) return ok({ user: null });
  const user = await getUserById(session.id);
  return ok({ user });
});
