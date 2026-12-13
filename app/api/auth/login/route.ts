import { connectDB } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { loginSchema } from "@/lib/domain/validation";
import { loginUser } from "@/lib/services/auth-service";

export const POST = withErrors(async (req) => {
  await connectDB();
  const body = loginSchema.parse(await req.json());
  const { user, session } = await loginUser(body);
  await setSessionCookie(session);
  return ok(user);
});
