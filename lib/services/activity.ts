import { Types } from "mongoose";
import { Activity, type ActivityType } from "@/models/Activity";
import { publish } from "@/lib/events";

export async function logActivity(params: {
  userId: string;
  actorName: string;
  type: ActivityType;
  fileId?: string | null;
  fileName?: string;
  detail?: string;
}): Promise<void> {
  await Activity.create({
    userId: new Types.ObjectId(params.userId),
    actorName: params.actorName,
    type: params.type,
    fileId: params.fileId ? new Types.ObjectId(params.fileId) : null,
    fileName: params.fileName ?? "",
    detail: params.detail ?? "",
  });
  publish({
    type: params.type,
    entity: "file",
    entityId: params.fileId ?? params.userId,
    actorId: params.userId,
    occurredAt: new Date().toISOString(),
  });
}
