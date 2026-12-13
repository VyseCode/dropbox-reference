import { test } from "node:test";
import assert from "node:assert/strict";
import {
  registerSchema, loginSchema, patchUserSchema, createFileSchema, patchFileSchema,
  moveFileSchema, createShareSchema, addMemberSchema, createCollectionSchema,
  upgradePlanSchema, listFilesQuerySchema,
} from "@/lib/domain/validation";
import { clampLimit, clampPage, encodeCursor, decodeCursor, escapeRegex, cleanSearch } from "@/lib/pagination";
import { PLAN_QUOTA_BYTES } from "@/models/User";

test("registerSchema accepts valid payload and lowercases email", () => {
  const r = registerSchema.parse({ email: "  Alex@Example.TEST ", name: " Alex ", password: "Demo1234!" });
  assert.equal(r.email, "alex@example.test");
  assert.equal(r.name, "Alex");
});

test("registerSchema rejects weak password and unknown fields", () => {
  assert.throws(() => registerSchema.parse({ email: "a@b.test", name: "A", password: "short" }));
  assert.throws(() => registerSchema.parse({ email: "a@b.test", name: "A", password: "longenough1", role: "admin" }));
  assert.throws(() => registerSchema.parse({ email: "not-an-email", name: "A", password: "longenough1" }));
});

test("loginSchema rejects missing password", () => {
  assert.throws(() => loginSchema.parse({ email: "a@b.test" }));
});

test("patchUserSchema rejects empty patch and locked fields", () => {
  assert.throws(() => patchUserSchema.parse({}));
  assert.throws(() => patchUserSchema.parse({ plan: "professional" }));
  assert.throws(() => patchUserSchema.parse({ email: "x@y.test" }));
  assert.throws(() => patchUserSchema.parse({ newPassword: "newpassword1" })); // needs currentPassword
  const ok = patchUserSchema.parse({ name: "New Name" });
  assert.equal(ok.name, "New Name");
});

test("createFileSchema validates kind, name bounds, size bounds", () => {
  assert.equal(createFileSchema.parse({ kind: "doc", name: "a.docx" }).kind, "doc");
  assert.throws(() => createFileSchema.parse({ kind: "exe", name: "a" }));
  assert.throws(() => createFileSchema.parse({ kind: "doc", name: "" }));
  assert.throws(() => createFileSchema.parse({ kind: "doc", name: "x".repeat(256) }));
  assert.throws(() => createFileSchema.parse({ kind: "doc", name: "a", sizeBytes: -1 }));
  assert.throws(() => createFileSchema.parse({ kind: "doc", name: "a", parentId: "not-an-id" }));
});

test("patchFileSchema rejects empty and identity fields", () => {
  assert.throws(() => patchFileSchema.parse({}));
  assert.throws(() => patchFileSchema.parse({ ownerId: "507f1f77bcf86cd799439011" }));
  assert.throws(() => patchFileSchema.parse({ parentId: null }));
  assert.equal(patchFileSchema.parse({ starred: true }).starred, true);
});

test("moveFileSchema requires parentId key (nullable)", () => {
  assert.equal(moveFileSchema.parse({ parentId: null }).parentId, null);
  assert.throws(() => moveFileSchema.parse({}));
});

test("createShareSchema bounds expiry", () => {
  assert.equal(createShareSchema.parse({ fileId: "507f1f77bcf86cd799439011", expiresInDays: 7 }).expiresInDays, 7);
  assert.throws(() => createShareSchema.parse({ fileId: "507f1f77bcf86cd799439011", expiresInDays: 0 }));
  assert.throws(() => createShareSchema.parse({ fileId: "507f1f77bcf86cd799439011", expiresInDays: 366 }));
});

test("addMemberSchema validates role enum and email", () => {
  assert.equal(addMemberSchema.parse({ email: "Maya@Example.test", role: "editor" }).email, "maya@example.test");
  assert.throws(() => addMemberSchema.parse({ email: "maya@example.test", role: "owner" }));
});

test("createCollectionSchema validates kinds", () => {
  assert.deepEqual(createCollectionSchema.parse({ name: "Big", ruleKinds: ["doc"] }).ruleKinds, ["doc"]);
  assert.throws(() => createCollectionSchema.parse({ name: "Big", ruleKinds: ["exe"] }));
});

test("upgradePlanSchema rejects unknown plan", () => {
  assert.equal(upgradePlanSchema.parse({ plan: "plus" }).plan, "plus");
  assert.throws(() => upgradePlanSchema.parse({ plan: "enterprise" }));
});

test("listFilesQuerySchema coerces limit and rejects unknown params", () => {
  assert.equal(listFilesQuerySchema.parse({ limit: "25" }).limit, 25);
  assert.equal(listFilesQuerySchema.parse({ limit: "500" }).limit, 500); // service clamps to 100
  assert.throws(() => listFilesQuerySchema.parse({ limit: "0" }));
  assert.throws(() => listFilesQuerySchema.parse({ view: "everything" }));
});

test("clampLimit clamps to [1,100] with default 20", () => {
  assert.equal(clampLimit(null), 20);
  assert.equal(clampLimit("500"), 100);
  assert.equal(clampLimit("0"), 1);
  assert.equal(clampLimit("abc"), 20);
  assert.equal(clampLimit("7"), 7);
});

test("clampPage clamps to [1,10000]", () => {
  assert.equal(clampPage(null), 1);
  assert.equal(clampPage("99999"), 10000);
  assert.equal(clampPage("-3"), 1);
});

test("cursor encode/decode round-trips and rejects tampered cursors", () => {
  const c = encodeCursor({ createdAt: "2026-01-01T00:00:00.000Z", id: "507f1f77bcf86cd799439011" });
  const d = decodeCursor(c);
  assert.equal(d?.id, "507f1f77bcf86cd799439011");
  assert.equal(d?.createdAt, "2026-01-01T00:00:00.000Z");
  assert.equal(decodeCursor(null), null);
  assert.throws(() => decodeCursor("!!!not-base64!!!"));
  assert.throws(() => decodeCursor(Buffer.from(JSON.stringify({ createdAt: "x", id: "nope" })).toString("base64url")));
});

test("escapeRegex neutralizes regex metacharacters", () => {
  assert.equal(escapeRegex(".*"), "\\.\\*");
  assert.equal(escapeRegex("a+b?c"), "a\\+b\\?c");
  const rx = new RegExp(escapeRegex(".*"), "i");
  assert.equal(rx.test("anything"), false);
  assert.equal(rx.test("literal .* here"), true);
});

test("cleanSearch trims and caps length", () => {
  assert.equal(cleanSearch("  hello  "), "hello");
  assert.equal(cleanSearch("x".repeat(200)).length, 100);
  assert.equal(cleanSearch(null), "");
});

test("plan quotas are ordered basic < plus < professional", () => {
  assert.ok(PLAN_QUOTA_BYTES.basic < PLAN_QUOTA_BYTES.plus);
  assert.ok(PLAN_QUOTA_BYTES.plus < PLAN_QUOTA_BYTES.professional);
  assert.equal(PLAN_QUOTA_BYTES.basic, 2 * 1024 * 1024 * 1024);
});
