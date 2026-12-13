import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";

export async function GET() {
  try {
    await connectDB();
    const state = mongoose.connection.readyState;
    if (state !== 1) throw new Error("not connected");
    return NextResponse.json({ ok: true, data: { status: "healthy", db: mongoose.connection.name } });
  } catch {
    return NextResponse.json({ ok: false, error: { code: "unavailable", message: "Database unavailable" } }, { status: 503 });
  }
}
