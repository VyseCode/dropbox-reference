import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (msg = "Validation failed", details?: unknown) => new ApiError(400, "bad_request", msg, details);
export const unauthorized = (msg = "Authentication required") => new ApiError(401, "unauthorized", msg);
export const forbidden = (msg = "Forbidden") => new ApiError(403, "forbidden", msg);
export const notFound = (msg = "Not found") => new ApiError(404, "not_found", msg);
export const conflict = (msg = "Conflict") => new ApiError(409, "conflict", msg);
export const gone = (msg = "Gone") => new ApiError(410, "gone", msg);

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { ok: false, error: { code: err.code, message: err.message, ...(err.details !== undefined ? { details: err.details } : {}) } },
      { status: err.status, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    return NextResponse.json(
      { ok: false, error: { code: "bad_request", message: "Validation failed", details } },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const e = err as { code?: number; name?: string; message?: string };
  if (e?.code === 11000) {
    return NextResponse.json(
      { ok: false, error: { code: "conflict", message: "A record with the same unique value already exists" } },
      { status: 409, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (e?.name === "CastError") {
    return NextResponse.json(
      { ok: false, error: { code: "bad_request", message: "Invalid identifier" } },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  console.error("[api] unhandled error", err);
  return NextResponse.json(
    { ok: false, error: { code: "internal", message: "Internal server error" } },
    { status: 500, headers: { "Cache-Control": "private, no-store" } },
  );
}

export function ok<T>(data: T, status = 200, meta?: Record<string, unknown>): NextResponse {
  return NextResponse.json(
    { ok: true, data, ...(meta ? { meta } : {}) },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

export function withErrors(fn: (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<NextResponse>) {
  return async (req: Request, ctx: { params: Promise<Record<string, string>> }) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}
