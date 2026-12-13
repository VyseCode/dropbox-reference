import mongoose from "mongoose";
import { env } from "./env";

declare global {
  var __boxdropMongoose: { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
}

const g = globalThis as typeof globalThis & { __boxdropMongoose?: { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null } };
if (!g.__boxdropMongoose) g.__boxdropMongoose = { conn: null, promise: null };

export async function connectDB(): Promise<typeof mongoose> {
  const cache = g.__boxdropMongoose!;
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    cache.promise = mongoose.connect(env().MONGODB_URI, {
      maxPoolSize: 20,
      bufferCommands: false,
    });
  }
  try {
    cache.conn = await cache.promise;
  } catch (e) {
    cache.promise = null;
    throw e;
  }
  return cache.conn;
}

export function dbName(): string {
  return mongoose.connection.name;
}
