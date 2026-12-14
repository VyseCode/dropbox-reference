import { test } from "node:test";
import assert from "node:assert/strict";
import { createCommentSchema, patchCommentSchema, listCommentsQuerySchema } from "@/lib/domain/validation";
import { commentDTO, type WithId } from "@/lib/services/serialize";
import type { CommentDoc } from "@/models/Comment";

const owner = "507f1f77bcf86cd799439011";
const author = "507f1f77bcf86cd799439012";

function fakeComment(over: Partial<CommentDoc> = {}): WithId<CommentDoc> {
  return {
    _id: "507f1f77bcf86cd799439020" as never,
    fileId: "507f1f77bcf86cd799439021" as never,
    authorId: author as never,
    authorName: "Maya Chen",
    body: "Hello @Alex, please review",
    resolvedAt: null,
    resolvedBy: null,
    deletedAt: null,
    createdAt: new Date("2026-01-02T00:00:00Z"),
    updatedAt: new Date("2026-01-02T00:00:00Z"),
    ...over,
  } as WithId<CommentDoc>;
}

test("createCommentSchema trims and bounds body, rejects unknown fields", () => {
  assert.equal(createCommentSchema.parse({ body: "  hi there  " }).body, "hi there");
  assert.throws(() => createCommentSchema.parse({ body: "   " }));
  assert.throws(() => createCommentSchema.parse({ body: "x".repeat(1001) }));
  assert.throws(() => createCommentSchema.parse({ body: "ok", authorId: owner }));
  assert.throws(() => createCommentSchema.parse({}));
});

test("patchCommentSchema requires at least one field and rejects identity fields", () => {
  assert.throws(() => patchCommentSchema.parse({}));
  assert.throws(() => patchCommentSchema.parse({ authorId: owner }));
  assert.throws(() => patchCommentSchema.parse({ resolved: "yes" }));
  assert.equal(patchCommentSchema.parse({ resolved: true }).resolved, true);
  assert.equal(patchCommentSchema.parse({ body: "edited" }).body, "edited");
});

test("listCommentsQuerySchema coerces limit and rejects unknown params", () => {
  assert.equal(listCommentsQuerySchema.parse({ limit: "10" }).limit, 10);
  assert.throws(() => listCommentsQuerySchema.parse({ limit: "0" }));
  assert.throws(() => listCommentsQuerySchema.parse({ fileId: owner }));
});

test("commentDTO marks authorship and resolve capability without leaking internals", () => {
  const mine = commentDTO(fakeComment(), author, true);
  assert.equal(mine.isMine, true);
  assert.equal(mine.canResolve, true);
  assert.equal(mine.resolvedAt, null);
  assert.equal(mine.authorName, "Maya Chen");

  const theirs = commentDTO(fakeComment(), owner, false);
  assert.equal(theirs.isMine, false);
  assert.equal(theirs.canResolve, false);
  assert.equal("deletedAt" in theirs, false);
  assert.equal("seedKey" in theirs, false);
});

test("commentDTO serializes resolved state", () => {
  const resolvedAt = new Date("2026-01-03T00:00:00Z");
  const dto = commentDTO(fakeComment({ resolvedAt, resolvedBy: owner as never }), owner, true);
  assert.equal(dto.resolvedAt, "2026-01-03T00:00:00.000Z");
  assert.equal(dto.resolvedBy, owner);
});
