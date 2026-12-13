import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ok, withErrors } from "@/lib/errors";
import { createFileSchema, listFilesQuerySchema } from "@/lib/domain/validation";
import { createFile, listFiles } from "@/lib/services/files-service";

export const GET = withErrors(async (req) => {
  await connectDB();
  const user = await requireUser();
  const url = new URL(req.url);
  const q = listFilesQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
  const result = await listFiles(user.id, {
    folderId: q.folderId,
    view: q.view,
    q: q.q,
    sort: q.sort,
    order: q.order,
    limit: q.limit,
    cursor: q.cursor,
  });
  return ok(result.items, 200, { nextCursor: result.nextCursor });
});

export const POST = withErrors(async (req) => {
  await connectDB();
  const user = await requireUser();
  const body = createFileSchema.parse(await req.json());
  const file = await createFile(user.id, body);
  return ok(file, 201);
});
