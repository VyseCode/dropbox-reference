"use client";

import { useCallback, useEffect, useState } from "react";
import type { ActivityDTO } from "@/lib/domain/types";
import { qs } from "@/lib/api-client";
import { Button, ErrorState, SkeletonRows, timeAgo } from "./ui/primitives";
import { IconActivity } from "./icons";

const TYPE_LABELS: Record<string, string> = {
  "file.created": "created",
  "file.renamed": "renamed",
  "file.moved": "moved",
  "file.copied": "copied",
  "file.trashed": "moved to trash",
  "file.restored": "restored",
  "file.deleted": "deleted forever",
  "file.starred": "starred",
  "file.unstarred": "unstarred",
  "file.edited": "edited",
  "file.version_restored": "restored a version of",
  "share.created": "created a share link for",
  "share.revoked": "revoked a share link for",
  "share.downloaded": "downloaded via link",
  "member.added": "shared",
  "member.removed": "removed a member from",
  "member.role_changed": "changed a role on",
  "collection.created": "created a smart collection",
  "collection.deleted": "deleted a smart collection",
  "plan.upgraded": "upgraded the plan",
  "user.registered": "joined Boxdrop",
};

export function ActivityView() {
  const [items, setItems] = useState<ActivityDTO[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (cursor?: string) => {
    if (cursor) setLoadingMore(true); else setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/activity${qs({ limit: 30, cursor })}`, { credentials: "same-origin" });
      const json = (await res.json()) as { ok: boolean; data?: ActivityDTO[]; meta?: { nextCursor?: string | null }; error?: { message: string } };
      if (!res.ok || !json.ok) throw new Error(json.error?.message ?? "Could not load activity");
      setItems((prev) => (cursor ? [...prev, ...(json.data ?? [])] : json.data ?? []));
      setNextCursor(json.meta?.nextCursor ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load activity");
    } finally { setLoading(false); setLoadingMore(false); }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => { if (!cancelled) void load(); }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [load]);

  if (loading) return <SkeletonRows count={8} />;
  if (error && items.length === 0) return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-text-primary"><IconActivity size={20} /> Activity</h2>
      <p className="mt-1 mb-5 text-sm text-text-secondary">Everything that happened in your Boxdrop, newest first.</p>
      {items.length === 0 ? (
        <p className="text-sm text-text-muted">No activity yet. Create a folder or share a file to see events here.</p>
      ) : (
        <>
          <ol className="relative space-y-4 border-l border-border-subtle pl-6">
            {items.map((a) => (
              <li key={a.id} className="relative">
                <span className="absolute top-1.5 -left-[27px] h-2.5 w-2.5 rounded-full border-2 border-bg-panel bg-accent" aria-hidden="true" />
                <p className="text-sm text-text-primary">
                  <span className="font-medium">{a.actorName || "Someone"}</span>{" "}
                  {TYPE_LABELS[a.type] ?? a.type.replace(".", " ")}
                  {a.fileName ? <> <span className="font-medium">“{a.fileName}”</span></> : null}
                </p>
                {a.detail ? <p className="text-[13px] text-text-secondary">{a.detail}</p> : null}
                <p className="text-xs text-text-muted">{timeAgo(a.createdAt)}</p>
              </li>
            ))}
          </ol>
          {nextCursor ? (
            <div className="mt-6 flex justify-center">
              <Button variant="secondary" loading={loadingMore} onClick={() => void load(nextCursor)}>Load more</Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
