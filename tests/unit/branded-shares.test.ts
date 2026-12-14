import { test } from "node:test";
import assert from "node:assert/strict";
import { createShareSchema, publicShareAccessSchema } from "@/lib/domain/validation";
import { shareDTO, DEFAULT_ACCENT_COLOR, type WithId } from "@/lib/services/serialize";
import type { ShareDoc } from "@/models/Share";

const fileId = "507f1f77bcf86cd799439011";

function fakeShare(over: Partial<ShareDoc> = {}): WithId<ShareDoc> {
  return {
    _id: "507f1f77bcf86cd799439020" as never,
    fileId: fileId as never,
    ownerId: "507f1f77bcf86cd799439021" as never,
    token: "tok123",
    passwordHash: null,
    expiresAt: null,
    title: "",
    message: "",
    accentColor: DEFAULT_ACCENT_COLOR,
    logoInitial: "",
    maxDownloads: null,
    requireEmail: false,
    lastRecipientEmail: "",
    viewCount: 0,
    downloadCount: 0,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    ...over,
  } as WithId<ShareDoc>;
}

test("createShareSchema accepts branded fields and normalizes the logo initial", () => {
  const r = createShareSchema.parse({
    fileId,
    title: "  Autumn assets  ",
    message: "For the client review",
    accentColor: "#B45309",
    logoInitial: "a",
    maxDownloads: 5,
    requireEmail: true,
  });
  assert.equal(r.title, "Autumn assets");
  assert.equal(r.accentColor, "#B45309");
  assert.equal(r.logoInitial, "A");
  assert.equal(r.maxDownloads, 5);
  assert.equal(r.requireEmail, true);
});

test("createShareSchema rejects malformed branding and unknown fields", () => {
  assert.throws(() => createShareSchema.parse({ fileId, accentColor: "blue" }));
  assert.throws(() => createShareSchema.parse({ fileId, accentColor: "#12345" }));
  assert.throws(() => createShareSchema.parse({ fileId, logoInitial: "AB" }));
  assert.throws(() => createShareSchema.parse({ fileId, logoInitial: "!" }));
  assert.throws(() => createShareSchema.parse({ fileId, maxDownloads: 0 }));
  assert.throws(() => createShareSchema.parse({ fileId, maxDownloads: 1.5 }));
  assert.throws(() => createShareSchema.parse({ fileId, title: "x".repeat(121) }));
  assert.throws(() => createShareSchema.parse({ fileId, message: "x".repeat(501) }));
  assert.throws(() => createShareSchema.parse({ fileId, branding: {} }));
  // Legacy payloads still parse.
  assert.equal(createShareSchema.parse({ fileId, expiresInDays: 7 }).expiresInDays, 7);
  assert.equal(createShareSchema.parse({ fileId, maxDownloads: null }).maxDownloads, null);
});

test("publicShareAccessSchema accepts email and rejects malformed emails", () => {
  assert.equal(publicShareAccessSchema?.parse({ email: "  Client@Example.TEST " })?.email, "client@example.test");
  assert.throws(() => publicShareAccessSchema?.parse({ email: "not-an-email" }));
  assert.throws(() => publicShareAccessSchema?.parse({ password: "x", token: "nope" }));
});

test("shareDTO defaults branding for legacy links (backward compatible)", () => {
  const legacy = fakeShare({ accentColor: undefined as never, title: undefined as never, maxDownloads: undefined as never });
  const dto = shareDTO(legacy, "old.pdf");
  assert.equal(dto.accentColor, DEFAULT_ACCENT_COLOR);
  assert.equal(dto.title, "");
  assert.equal(dto.message, "");
  assert.equal(dto.logoInitial, "");
  assert.equal(dto.maxDownloads, null);
  assert.equal(dto.downloadsRemaining, null);
  assert.equal(dto.requireEmail, false);
  assert.equal(dto.lastRecipientEmail, "");
});

test("shareDTO computes downloadsRemaining and clamps at zero", () => {
  const dto = shareDTO(fakeShare({ maxDownloads: 5, downloadCount: 2, requireEmail: true, lastRecipientEmail: "c@example.test", title: "Assets" }), "hero.png");
  assert.equal(dto.downloadsRemaining, 3);
  assert.equal(dto.requireEmail, true);
  assert.equal(dto.lastRecipientEmail, "c@example.test");
  const capped = shareDTO(fakeShare({ maxDownloads: 5, downloadCount: 9 }), "hero.png");
  assert.equal(capped.downloadsRemaining, 0);
});
