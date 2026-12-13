"use client";

import { useCallback, useEffect, useState } from "react";
import type { FileDTO, InsightsDTO } from "@/lib/domain/types";
import { api } from "@/lib/api-client";
import { Badge, Button, ErrorState, SkeletonRows, formatBytes } from "./ui/primitives";
import { FileKindIcon, kindLabel } from "./FileIcon";
import { IconChart, IconCopy, IconSparkle } from "./icons";

export function InsightsView({ onSelectFile }: { onSelectFile: (f: FileDTO) => void }) {
  const [data, setData] = useState<InsightsDTO | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get<InsightsDTO>("/api/insights");
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load insights");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => { if (!cancelled) void load(); }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [load]);

  if (loading) return <SkeletonRows count={8} />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return null;

  const maxBytes = Math.max(1, ...data.byKind.map((k) => k.bytes));

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-6">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-text-primary"><IconChart size={20} /> Space insights</h2>
        <p className="mt-1 text-sm text-text-secondary">
          {data.fileCount} simulated files · {formatBytes(data.totalBytes)} total. Largest files and likely duplicates, computed live from your metadata.
        </p>
      </div>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-text-primary">Largest files</h3>
        {data.largest.length === 0 ? (
          <p className="text-sm text-text-muted">No files yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-bg-panel">
            {data.largest.map((f) => (
              <li key={f.id}>
                <button onClick={() => onSelectFile(f)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-bg-hover">
                  <FileKindIcon kind={f.kind} size={18} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-text-primary">{f.name}</span>
                    <span className="block text-xs text-text-muted">{kindLabel(f.kind)}</span>
                  </span>
                  <span className="text-sm font-medium text-text-secondary">{formatBytes(f.sizeBytes)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-text-primary"><IconCopy size={16} /> Possible duplicates</h3>
        <p className="mb-2 text-[13px] text-text-muted">Files with the same name and size — a simulated heuristic. Deleting extras is up to you.</p>
        {data.duplicates.length === 0 ? (
          <p className="text-sm text-text-muted">No duplicates found. Nice and tidy.</p>
        ) : (
          <ul className="space-y-2">
            {data.duplicates.map((d) => (
              <li key={`${d.name}-${d.sizeBytes}`} className="flex flex-wrap items-center gap-3 rounded-lg border border-border-subtle bg-bg-panel px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-text-primary">{d.name}</p>
                  <p className="text-xs text-text-muted">{d.count} copies · {formatBytes(d.sizeBytes)} each · {formatBytes(d.totalBytes)} total</p>
                </div>
                <Badge tone="warning">Reclaim {formatBytes(d.sizeBytes * (d.count - 1))}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-text-primary">Usage by type</h3>
        <ul className="space-y-2">
          {data.byKind.map((k) => (
            <li key={k.kind} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-[13px] text-text-secondary">{kindLabel(k.kind as FileDTO["kind"])}</span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-bg-hover">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(3, (k.bytes / maxBytes) * 100)}%` }} />
              </span>
              <span className="w-32 shrink-0 text-right text-[13px] text-text-secondary">{formatBytes(k.bytes)} · {k.count}</span>
            </li>
          ))}
        </ul>
      </section>

      <p className="flex items-center gap-1.5 text-xs text-text-muted"><IconSparkle size={13} /> Insights are computed from simulated metadata — sizes are illustrative, not real bytes.</p>
      <Button variant="secondary" size="sm" onClick={() => void load()}>Refresh insights</Button>
    </div>
  );
}
