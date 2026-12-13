import { clearSessionCookie } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";

export const POST = withErrors(async () => {
  await clearSessionCookie();
  return ok({ loggedOut: true });
});
