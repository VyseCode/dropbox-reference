import { connectDB } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { registerSchema } from "@/lib/domain/validation";
import { registerUser } from "@/lib/services/auth-service";

export const POST = withErrors(async (req) => {
  await connectDB();
  const body = registerSchema.parse(await req.json());
  const { user, session } = await registerUser(body);
  await setSessionCookie(session);
  return ok(user, 201);
});
