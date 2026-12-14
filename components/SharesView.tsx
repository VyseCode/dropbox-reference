"use client";

import { useCallback, useEffect, useState } from "react";
import type { ShareDTO } from "@/lib/domain/types";
import { api } from "@/lib/api-client";
import { Badge, Button, EmptyState, ErrorState, SkeletonRows, formatDate } from "./ui/primitives";
import { useToast } from "./Toasts";
import { IconCopy, IconDownload, IconEye, IconLink, IconLock, IconTrash } from "./icons";
import { FauxQrCode } from "./Dialogs";

export function SharesView() {
  const toast = useToast();
  const [shares, setShares] = useState<ShareDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nowMs] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setShares(await api.get<ShareDTO[]>("/api/shares"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load share links");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => { if (!cancelled) void load(); }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [load]);

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${url}`);
      toast("Link copied");
    } catch {
      toast("Copy failed — select the link manually", "error");
    }
  };

  const revoke = async (id: string) => {
    try {
      await api.del(`/api/shares/${id}`);
      toast("Link revoked");
      void load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Revoke failed", "error");
    }
  };

  if (loading) return <SkeletonRows count={6} />;
  if (error && shares.length === 0) return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-text-primary"><IconLink size={20} /> My share links</h2>
      <p className="mt-1 mb-5 text-sm text-text-secondary">Transfer links you created, with live view and download counters. Revoking a link stops access immediately.</p>
      {shares.length === 0 ? (
        <EmptyState
          icon={<IconLink size={28} />}
          title="No share links yet"
          description="Open any file's Share dialog to create a transfer link with expiry and an optional password."
        />
      ) : (
        <ul className="space-y-3">
          {shares.map((s) => {
            const expired = s.expiresAt !== null && new Date(s.expiresAt).getTime() < nowMs;
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border-subtle bg-bg-panel px-4 py-3">
                <FauxQrCode seed={s.token} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-text-primary">{s.fileName}</p>
                  <p className="truncate text-[13px] text-accent">{s.url}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                    <span className="inline-flex items-center gap-1"><IconEye size={12} /> {s.viewCount} views</span>
                    <span className="inline-flex items-center gap-1"><IconDownload size={12} /> {s.downloadCount}{s.maxDownloads !== null ? ` / ${s.maxDownloads}` : ""} downloads</span>
                    {s.hasPassword ? <span className="inline-flex items-center gap-1"><IconLock size={12} /> Password</span> : null}
                    {s.requireEmail ? <span>Email required</span> : null}
                    <span>{s.expiresAt ? `Expires ${formatDate(s.expiresAt)}` : "No expiry"}</span>
                    {expired ? <Badge tone="danger">Expired</Badge> : null}
                    {s.maxDownloads !== null && s.downloadsRemaining === 0 ? <Badge tone="danger">Cap reached</Badge> : null}
                  </p>
                  {s.maxDownloads !== null ? (
                    <div className="mt-1.5 h-1.5 w-44 overflow-hidden rounded-full bg-bg-hover" role="progressbar" aria-valuenow={s.downloadCount} aria-valuemin={0} aria-valuemax={s.maxDownloads} aria-label="Downloads used">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, Math.round((s.downloadCount / s.maxDownloads) * 100))}%` }} />
                    </div>
                  ) : null}
                  {s.title || s.lastRecipientEmail ? (
                    <p className="mt-1 truncate text-xs text-text-muted">
                      {s.title ? `“${s.title}”` : ""}
                      {s.lastRecipientEmail ? `${s.title ? " · " : ""}Last recipient: ${s.lastRecipientEmail}` : ""}
                    </p>
                  ) : null}
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="secondary" onClick={() => void copyLink(s.url)}><IconCopy size={14} /> Copy</Button>
                  <Button size="sm" variant="dangerGhost" onClick={() => void revoke(s.id)} aria-label="Revoke link"><IconTrash size={14} /></Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
