import { badRequest } from "./errors";

export function clampLimit(raw: string | null | undefined, def = 20, max = 100): number {
  const n = raw ? Number.parseInt(raw, 10) : NaN;
  if (Number.isNaN(n)) return def;
  return Math.min(Math.max(n, 1), max);
}

export function clampPage(raw: string | null | undefined): number {
  const n = raw ? Number.parseInt(raw, 10) : NaN;
  if (Number.isNaN(n)) return 1;
  return Math.min(Math.max(n, 1), 10000);
}

export interface CursorPayload {
  createdAt: string;
  id: string;
  /** Sort-key value of the last item (nameLower string or sizeBytes number) for keyset pagination. */
  v?: string | number;
}

export function encodeCursor(c: CursorPayload): string {
  return Buffer.from(JSON.stringify(c), "utf8").toString("base64url");
}

export function decodeCursor(raw: string | null | undefined): CursorPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as unknown;
    const p = parsed as CursorPayload;
    if (
      typeof parsed === "object" && parsed !== null &&
      typeof p.createdAt === "string" &&
      typeof p.id === "string" &&
      /^[a-f\d]{24}$/i.test(p.id) &&
      (p.v === undefined || typeof p.v === "string" || typeof p.v === "number")
    ) {
      return p;
    }
    throw badRequest("Invalid cursor");
  } catch (e) {
    if (e instanceof Error && e.message === "Invalid cursor") throw e;
    throw badRequest("Invalid cursor");
  }
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function cleanSearch(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.trim().slice(0, 100);
}
