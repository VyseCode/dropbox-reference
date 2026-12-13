import { test } from "node:test";
import assert from "node:assert/strict";
import { myRoleFor, publicUser, type WithId } from "@/lib/services/serialize";
import type { UserDoc } from "@/models/User";

const owner = "507f1f77bcf86cd799439011";
const editor = "507f1f77bcf86cd799439012";
const viewer = "507f1f77bcf86cd799439013";
const stranger = "507f1f77bcf86cd799439014";

const doc = {
  ownerId: owner,
  members: [
    { userId: editor, role: "editor" },
    { userId: viewer, role: "viewer" },
  ],
};

test("myRoleFor: owner bypass is explicit", () => {
  assert.equal(myRoleFor(doc, owner), "owner");
});

test("myRoleFor: editor and viewer members resolve", () => {
  assert.equal(myRoleFor(doc, editor), "editor");
  assert.equal(myRoleFor(doc, viewer), "viewer");
});

test("myRoleFor: stranger gets null (ownership hiding -> 404)", () => {
  assert.equal(myRoleFor(doc, stranger), null);
});

test("myRoleFor: owner who is also listed as member stays owner", () => {
  const d = { ownerId: owner, members: [{ userId: owner, role: "viewer" }] };
  assert.equal(myRoleFor(d, owner), "owner");
});

test("publicUser never leaks passwordHash", () => {
  const u = {
    _id: owner, email: "a@b.test", name: "A B", bio: "", avatarHue: 10,
    plan: "basic", defaultView: "list", passwordHash: "super-secret-hash",
    createdAt: new Date("2026-01-01T00:00:00Z"), updatedAt: new Date(),
  } as unknown as WithId<UserDoc>;
  const dto = publicUser(u);
  assert.equal("passwordHash" in dto, false);
  assert.equal(JSON.stringify(dto).includes("super-secret-hash"), false);
  assert.equal(dto.id, owner);
  assert.equal(dto.createdAt, "2026-01-01T00:00:00.000Z");
});
