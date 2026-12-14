"use client";

import { useCallback, useEffect, useState } from "react";
import type { ActivityDTO, FileDTO, FileVersionDTO } from "@/lib/domain/types";
import { api, qs } from "@/lib/api-client";
import { Badge, Button, IconButton, Textarea, formatBytes, formatDateTime, timeAgo } from "./ui/primitives";
import { FileKindIcon, kindLabel } from "./FileIcon";
import { CommentsSection } from "./CommentsSection";
import { useToast } from "./Toasts";
import {
  IconActivity, IconCopy, IconHistory, IconLink, IconMove, IconRename, IconRestore,
  IconShare, IconStar, IconStarFilled, IconTrash, IconX,
} from "./icons";

interface Props {
  file: FileDTO | null;
  onClose: () => void;
  onChanged: () => void;
  onShare: (f: FileDTO) => void;
  onRename: (f: FileDTO) => void;
  onMove: (f: FileDTO) => void;
  onCopy: (f: FileDTO) => void;
  onTrash: (f: FileDTO) => void;
  onRestore: (f: FileDTO) => void;
  onDeleteForever: (f: FileDTO) => void;
  onToggleStar: (f: FileDTO) => void;
  isDeletedView: boolean;
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="text-[13px] text-text-muted">{label}</dt>
      <dd className="text-right text-[13px] font-medium text-text-primary">{value}</dd>
    </div>
  );
}

export function PreviewPanel(p: Props) {
  const toast = useToast();
  const [versions, setVersions] = useState<FileVersionDTO[]>([]);
  const [activity, setActivity] = useState<ActivityDTO[]>([]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [showVersions, setShowVersions] = useState(false);

  const loadExtras = useCallback(async (fileId: string) => {
    try {
      const [v, a] = await Promise.all([
        api.get<FileVersionDTO[]>(`/api/files/${fileId}/versions`),
        api.get<ActivityDTO[]>(`/api/activity${qs({ fileId, limit: 20 })}`),
      ]);
      setVersions(v);
      setActivity(a);
    } catch {
      setVersions([]);
      setActivity([]);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      setEditing(false);
      setShowVersions(false);
      if (p.file) {
        setDraft(p.file.contentText ?? "");
        void loadExtras(p.file.id);
      }
    }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [p.file, loadExtras]);

  if (!p.file) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        <p className="text-sm text-text-muted">Select a file to see details, versions, and activity.</p>
      </div>
    );
  }

  const f = p.file;
  const canEdit = f.myRole !== "viewer" && !f.trashedAt;
  const isDocLike = ["doc", "sheet", "slides", "pdf", "other"].includes(f.kind);

  const saveEdit = async () => {
    setSaving(true);
    try {
      await api.patch(`/api/files/${f.id}`, { contentText: draft, sizeBytes: new Blob([draft]).size || f.sizeBytes });
      toast("Saved — previous content kept in version history");
      setEditing(false);
      p.onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const restoreVersion = async (vid: string) => {
    try {
      await api.post(`/api/files/${f.id}/versions/${vid}/restore`);
      toast("Version restored");
      p.onChanged();
      void loadExtras(f.id);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Restore failed", "error");
    }
  };

  return (
    <div className="bx-scroll h-full overflow-y-auto">
      <div className="flex items-start justify-between px-4 pt-4">
        <div className="flex items-center gap-2">
          <Badge tone="neutral">Simulated file</Badge>
          {f.myRole === "viewer" ? <Badge>View only</Badge> : null}
          {f.memberCount > 0 ? <Badge tone="accent"><IconShare size={11} /> Shared</Badge> : null}
        </div>
        <IconButton label="Close preview" onClick={p.onClose}><IconX size={18} /></IconButton>
      </div>

      <div className="flex flex-col items-center px-4 pt-2 pb-4 text-center">
        <FileKindIcon kind={f.kind} size={44} />
        <h3 className="mt-3 max-w-full truncate text-base font-semibold text-text-primary" title={f.name}>{f.name}</h3>
        <p className="text-[13px] text-text-muted">{kindLabel(f.kind)}{f.kind !== "folder" ? ` · ${formatBytes(f.sizeBytes)}` : ""}</p>
      </div>

      <div className="flex flex-wrap justify-center gap-2 px-4 pb-4">
        <Button size="sm" variant="secondary" onClick={() => p.onToggleStar(f)}>
          {f.starred ? <IconStarFilled size={15} /> : <IconStar size={15} />} {f.starred ? "Starred" : "Star"}
        </Button>
        {p.isDeletedView ? (
          <>
            <Button size="sm" variant="secondary" onClick={() => p.onRestore(f)}><IconRestore size={15} /> Restore</Button>
            <Button size="sm" variant="dangerGhost" disabled={f.myRole !== "owner"} onClick={() => p.onDeleteForever(f)}><IconTrash size={15} /> Delete forever</Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="secondary" disabled={!canEdit} onClick={() => p.onShare(f)}><IconShare size={15} /> Share</Button>
            <Button size="sm" variant="secondary" disabled={!canEdit} onClick={() => p.onRename(f)}><IconRename size={15} /> Rename</Button>
            <Button size="sm" variant="secondary" disabled={!canEdit} onClick={() => p.onMove(f)}><IconMove size={15} /> Move</Button>
            <Button size="sm" variant="secondary" disabled={!canEdit} onClick={() => p.onCopy(f)}><IconCopy size={15} /> Copy</Button>
            <Button size="sm" variant="dangerGhost" disabled={!canEdit} onClick={() => p.onTrash(f)}><IconTrash size={15} /> Delete</Button>
          </>
        )}
      </div>

      <div className="border-t border-border-subtle px-4 py-3">
        <h4 className="mb-1 text-[11px] font-semibold tracking-wider text-text-muted uppercase">Details</h4>
        <dl>
          <MetaRow label="Type" value={kindLabel(f.kind)} />
          <MetaRow label="Size" value={f.kind === "folder" ? "—" : formatBytes(f.sizeBytes)} />
          <MetaRow label="Modified" value={formatDateTime(f.updatedAt)} />
          <MetaRow label="Created" value={formatDateTime(f.createdAt)} />
          <MetaRow label="Your access" value={f.myRole === "owner" ? "Owner" : f.myRole === "editor" ? "Editor" : "Viewer"} />
          <MetaRow label="Members" value={String(f.memberCount)} />
          <MetaRow label="Versions" value={String(f.versionCount)} />
          <MetaRow label="Comments" value={String(f.commentCount)} />
        </dl>
      </div>

      {isDocLike && !f.trashedAt ? (
        <div className="border-t border-border-subtle px-4 py-3">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-[11px] font-semibold tracking-wider text-text-muted uppercase">Content preview</h4>
            {canEdit && !editing ? <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button> : null}
          </div>
          {editing ? (
            <div>
              <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={8} aria-label="File content" />
              <div className="mt-2 flex gap-2">
                <Button size="sm" loading={saving} onClick={() => void saveEdit()}>Save new version</Button>
                <Button size="sm" variant="secondary" onClick={() => { setEditing(false); setDraft(f.contentText ?? ""); }}>Cancel</Button>
              </div>
            </div>
          ) : f.contentText ? (
            <pre className="max-h-64 overflow-y-auto bx-scroll rounded-md bg-bg-hover p-3 text-[13px] whitespace-pre-wrap text-text-primary">{f.contentText}</pre>
          ) : (
            <p className="text-[13px] text-text-muted">No text content stored for this simulated file.</p>
          )}
        </div>
      ) : null}

      {f.kind !== "folder" && !f.trashedAt ? (
        <div className="border-t border-border-subtle px-4 py-3">
          <button className="flex w-full items-center justify-between" onClick={() => setShowVersions((v) => !v)} aria-expanded={showVersions}>
            <span className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-text-muted uppercase"><IconHistory size={14} /> Version history</span>
            <span className="text-xs text-accent">{showVersions ? "Hide" : "Show"}</span>
          </button>
          {showVersions ? (
            versions.length === 0 ? (
              <p className="mt-2 text-[13px] text-text-muted">No earlier versions yet. Editing this file saves the previous content here.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {versions.map((v) => (
                  <li key={v.id} className="rounded-md border border-border-subtle px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-text-primary">{formatDateTime(v.createdAt)}</span>
                      <span className="text-xs text-text-muted">{formatBytes(v.sizeBytes)}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-text-muted">{v.note || "Edited"} · by {v.createdByName || "—"}</p>
                    {v.contentText ? <p className="mt-1 line-clamp-2 text-xs text-text-secondary">{v.contentText}</p> : null}
                    <Button size="sm" variant="ghost" className="mt-1 px-0 text-accent" disabled={!canEdit} onClick={() => void restoreVersion(v.id)}>
                      <IconRestore size={13} /> Restore this version
                    </Button>
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </div>
      ) : null}

      <CommentsSection key={f.id} fileId={f.id} trashed={Boolean(f.trashedAt)} />

      <div className="border-t border-border-subtle px-4 py-3 pb-6">
        <h4 className="mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-wider text-text-muted uppercase"><IconActivity size={14} /> Activity</h4>
        {activity.length === 0 ? (
          <p className="text-[13px] text-text-muted">No activity recorded for this item yet.</p>
        ) : (
          <ul className="space-y-2.5">
            {activity.map((a) => (
              <li key={a.id} className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[13px] text-text-primary"><span className="font-medium">{a.actorName || "Someone"}</span> {a.detail || a.type.replace("file.", "").replace(".", " ")}</p>
                  <p className="text-xs text-text-muted">{timeAgo(a.createdAt)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 flex items-center gap-1.5 text-xs text-text-muted"><IconLink size={12} /> Files are simulated metadata — nothing is uploaded.</p>
      </div>
    </div>
  );
}
