import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getUserById } from "@/lib/services/auth-service";
import { BoxdropApp } from "@/components/BoxdropApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await connectDB();
  const session = await getSessionUser();
  if (!session) redirect("/login");
  const user = await getUserById(session.id);
  if (!user) redirect("/login");
  return <BoxdropApp initialUser={user} />;
}
