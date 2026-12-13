import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { createCollectionSchema } from "@/lib/domain/validation";
import { createCollection, listCollections } from "@/lib/services/collections-service";

export const GET = withErrors(async () => {
  await connectDB();
  const user = await requireUser();
  const collections = await listCollections(user.id);
  return ok(collections);
});

export const POST = withErrors(async (req) => {
  await connectDB();
  const user = await requireUser();
  const body = createCollectionSchema.parse(await req.json());
  const collection = await createCollection(user.id, body);
  return ok(collection, 201);
});
