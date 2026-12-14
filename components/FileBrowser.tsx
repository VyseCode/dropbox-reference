"use client";

import { useMemo, useState } from "react";
import type { FileDTO } from "@/lib/domain/types";
import { Badge, Button, EmptyState, IconButton, Menu, MenuItem, formatBytes, formatDate } from "./ui/primitives";
import { FileKindIcon, kindLabel } from "./FileIcon";
import {
  IconChevronDown, IconComment, IconCopy, IconDotsH, IconFolder, IconGrid, IconLink, IconList,
  IconMove, IconRename, IconRestore, IconSearch, IconShare, IconStar, IconStarFilled, IconTrash,
} from "./icons";

export type SortKey = "name" | "date" | "size";

interface Props {
  items: FileDTO[];
  viewMode: "list" | "grid";
  onViewModeChange: (m: "list" | "grid") => void;
  sort: SortKey;
  order: "asc" | "desc";
  onSortChange: (s: SortKey) => void;
  selectedId: string | null;
  onSelect: (f: FileDTO) => void;
  onOpenFolder: (f: FileDTO) => void;
  onRename: (f: FileDTO) => void;
  onMove: (f: FileDTO) => void;
  onCopy: (f: FileDTO) => void;
  onShare: (f: FileDTO) => void;
  onTrash: (f: FileDTO) => void;
  onRestore: (f: FileDTO) => void;
  onDeleteForever: (f: FileDTO) => void;
  onToggleStar: (f: FileDTO) => void;
  isDeletedView: boolean;
  emptyTitle: string;
  emptyDescription: string;
  onLoadMore?: () => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  onBulk?: (action: "trash" | "restore" | "star" | "unstar" | "move" | "deleteForever", ids: string[], parentId?: string | null) => Promise<void>;
}

function RowMenu(p: Props & { file: FileDTO }) {
  const [open, setOpen] = useState(false);
  const f = p.file;
  const close = () => setOpen(false);
  const canEdit = f.myRole !== "viewer";
  return (
    <Menu
      open={open}
      onClose={close}
      anchor={
        <IconButton label={`Actions for ${f.name}`} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
          <IconDotsH size={18} />
        </IconButton>
      }
    >
      {p.isDeletedView ? (
        <>
          <MenuItem onClick={() => { close(); p.onRestore(f); }}><IconRestore size={16} /> Restore</MenuItem>
          <MenuItem danger disabled={f.myRole !== "owner"} onClick={() => { close(); p.onDeleteForever(f); }}><IconTrash size={16} /> Delete forever</MenuItem>
        </>
      ) : (
        <>
          <MenuItem onClick={() => { close(); p.onToggleStar(f); }}>
            {f.starred ? <IconStarFilled size={16} /> : <IconStar size={16} />} {f.starred ? "Remove star" : "Star"}
          </MenuItem>
          <MenuItem disabled={!canEdit} onClick={() => { close(); p.onRename(f); }}><IconRename size={16} /> Rename</MenuItem>
          <MenuItem disabled={!canEdit} onClick={() => { close(); p.onMove(f); }}><IconMove size={16} /> Move</MenuItem>
          <MenuItem disabled={!canEdit} onClick={() => { close(); p.onCopy(f); }}><IconCopy size={16} /> Make a copy</MenuItem>
          <MenuItem disabled={!canEdit} onClick={() => { close(); p.onShare(f); }}><IconShare size={16} /> Share</MenuItem>
          <MenuItem danger disabled={!canEdit} onClick={() => { close(); p.onTrash(f); }}><IconTrash size={16} /> Delete</MenuItem>
        </>
      )}
    </Menu>
  );
}

export function FileBrowser(p: Props) {
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [bulkTarget, setBulkTarget] = useState("");
  const sorted = useMemo(() => p.items, [p.items]);

  const toggleCheck = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const checkedIds = [...checked].filter((id) => sorted.some((f) => f.id === id));
  const allChecked = sorted.length > 0 && checkedIds.length === sorted.length;
  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(sorted.map((f) => f.id)));

  const runBulk = async (action: "trash" | "restore" | "star" | "unstar" | "move" | "deleteForever", parentId?: string | null) => {
    if (!p.onBulk || checkedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await p.onBulk(action, checkedIds, parentId);
      setChecked(new Set());
      setBulkMoveOpen(false);
    } finally {
      setBulkBusy(false);
    }
  };

  const sortHeader = (key: SortKey, label: string, className = "") => (
    <button onClick={() => p.onSortChange(key)} className={`inline-flex items-center gap-1 text-[13px] font-medium ${p.sort === key ? "text-accent" : "text-text-secondary hover:text-text-primary"} ${className}`} aria-label={`Sort by ${label}`}>
      {label}
      {p.sort === key ? <IconChevronDown size={14} className={p.order === "asc" ? "rotate-180" : ""} /> : null}
    </button>
  );

  if (sorted.length === 0) {
    return (
      <EmptyState
        icon={<IconFolder size={28} />}
        title={p.emptyTitle}
        description={p.emptyDescription}
      />
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between px-4 py-2">
        <p className="text-[13px] text-text-muted">{sorted.length} item{sorted.length === 1 ? "" : "s"}{checkedIds.length > 0 ? ` · ${checkedIds.length} selected` : ""}</p>
        <div className="flex items-center gap-1" role="group" aria-label="View mode">
          <IconButton label="List view" onClick={() => p.onViewModeChange("list")} className={p.viewMode === "list" ? "bg-bg-active text-accent" : ""}><IconList size={18} /></IconButton>
          <IconButton label="Grid view" onClick={() => p.onViewModeChange("grid")} className={p.viewMode === "grid" ? "bg-bg-active text-accent" : ""}><IconGrid size={18} /></IconButton>
        </div>
      </div>

      {checkedIds.length > 0 && p.onBulk ? (
        <div className="mx-4 mb-2 flex flex-wrap items-center gap-2 rounded-md border border-accent/30 bg-accent-soft px-3 py-2" role="toolbar" aria-label="Bulk actions">
          <span className="text-[13px] font-medium text-text-primary">{checkedIds.length} selected</span>
          {p.isDeletedView ? (
            <>
              <Button size="sm" variant="secondary" loading={bulkBusy} onClick={() => void runBulk("restore")}><IconRestore size={14} /> Restore</Button>
              <Button size="sm" variant="dangerGhost" loading={bulkBusy} onClick={() => void runBulk("deleteForever")}><IconTrash size={14} /> Delete forever</Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="secondary" loading={bulkBusy} onClick={() => void runBulk("star")}><IconStar size={14} /> Star</Button>
              <Button size="sm" variant="secondary" loading={bulkBusy} onClick={() => void runBulk("unstar")}>Unstar</Button>
              <Button size="sm" variant="secondary" loading={bulkBusy} onClick={() => setBulkMoveOpen((v) => !v)}><IconMove size={14} /> Move</Button>
              <Button size="sm" variant="dangerGhost" loading={bulkBusy} onClick={() => void runBulk("trash")}><IconTrash size={14} /> Delete</Button>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={() => setChecked(new Set())}>Clear</Button>
          {bulkMoveOpen && !p.isDeletedView ? (
            <span className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <select
                aria-label="Bulk move destination"
                value={bulkTarget}
                onChange={(e) => setBulkTarget(e.target.value)}
                className="h-8 rounded-md border border-border-strong bg-bg-panel px-2 text-[13px] text-text-primary"
              >
                <option value="">All files (root)</option>
                {sorted.filter((f) => f.kind === "folder").map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
              <Button size="sm" loading={bulkBusy} onClick={() => void runBulk("move", bulkTarget === "" ? null : bulkTarget)}>Move here</Button>
            </span>
          ) : null}
        </div>
      ) : null}

      {p.viewMode === "list" ? (
        <div role="table" aria-label="Files">
          <div className="grid grid-cols-[32px_1fr_120px_110px_40px] items-center gap-2 border-b border-border-subtle px-4 py-2 max-md:grid-cols-[32px_1fr_40px]">
            <input
              type="checkbox"
              aria-label="Select all items on this page"
              checked={allChecked}
              onChange={toggleAll}
              className="h-4 w-4 accent-accent"
            />
            {sortHeader("name", "Name")}
            <span className="max-md:hidden">{sortHeader("date", "Modified")}</span>
            <span className="max-md:hidden">{sortHeader("size", "Size")}</span>
            <span aria-hidden="true" />
          </div>
          <ul>
            {sorted.map((f) => (
              <li
                key={f.id}
                role="row"
                onClick={() => p.onSelect(f)}
                onDoubleClick={() => { if (f.kind === "folder") p.onOpenFolder(f); }}
                className={`group grid cursor-pointer grid-cols-[32px_1fr_120px_110px_40px] items-center gap-2 border-b border-border-subtle/60 px-4 py-1.5 transition-colors max-md:grid-cols-[32px_1fr_40px] ${p.selectedId === f.id ? "bg-bg-active" : "hover:bg-bg-hover"}`}
              >
                <input
                  type="checkbox"
                  aria-label={`Select ${f.name}`}
                  checked={checked.has(f.id)}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => toggleCheck(f.id)}
                  className="h-4 w-4 accent-accent"
                />
                <span className="flex min-w-0 items-center gap-3">
                  <FileKindIcon kind={f.kind} size={18} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-text-primary">{f.name}</span>
                      {f.memberCount > 0 ? <Badge tone="accent"><IconShare size={11} /> Shared</Badge> : null}
                      {f.commentCount > 0 ? <Badge tone="neutral"><IconComment size={11} /> {f.commentCount}</Badge> : null}
                      {f.myRole === "viewer" ? <Badge>View only</Badge> : null}
                    </span>
                    <span className="block text-xs text-text-muted md:hidden">{formatDate(f.updatedAt)} · {f.kind === "folder" ? "Folder" : formatBytes(f.sizeBytes)}</span>
                  </span>
                </span>
                <span className="text-[13px] text-text-secondary max-md:hidden">{formatDate(f.updatedAt)}</span>
                <span className="text-[13px] text-text-secondary max-md:hidden">{f.kind === "folder" ? "—" : formatBytes(f.sizeBytes)}</span>
                <span className="flex items-center justify-end gap-0.5">
                  <button
                    aria-label={f.starred ? `Unstar ${f.name}` : `Star ${f.name}`}
                    onClick={(e) => { e.stopPropagation(); p.onToggleStar(f); }}
                    className={`rounded p-1 transition-opacity ${f.starred ? "text-star opacity-100" : "text-text-muted opacity-0 group-hover:opacity-100 hover:text-star"}`}
                  >
                    {f.starred ? <IconStarFilled size={16} /> : <IconStar size={16} />}
                  </button>
                  <span onClick={(e) => e.stopPropagation()}><RowMenu {...p} file={f} /></span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3 px-4 pb-4">
          {sorted.map((f) => (
            <div
              key={f.id}
              onClick={() => p.onSelect(f)}
              onDoubleClick={() => { if (f.kind === "folder") p.onOpenFolder(f); }}
              className={`group cursor-pointer rounded-lg border bg-bg-panel p-4 transition-all hover:shadow-menu ${p.selectedId === f.id ? "border-accent ring-1 ring-accent" : "border-border-subtle"}`}
            >
              <div className="flex items-start justify-between">
                <FileKindIcon kind={f.kind} size={28} />
                <span className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                  <button aria-label={f.starred ? `Unstar ${f.name}` : `Star ${f.name}`} onClick={() => p.onToggleStar(f)} className={f.starred ? "text-star" : "text-text-muted opacity-0 group-hover:opacity-100"}>
                    {f.starred ? <IconStarFilled size={16} /> : <IconStar size={16} />}
                  </button>
                  <RowMenu {...p} file={f} />
                </span>
              </div>
              <p className="mt-3 truncate text-sm font-medium text-text-primary" title={f.name}>{f.name}</p>
              <p className="mt-0.5 text-xs text-text-muted">{kindLabel(f.kind)} · {f.kind === "folder" ? formatDate(f.updatedAt) : formatBytes(f.sizeBytes)}</p>
              {f.memberCount > 0 ? <p className="mt-1.5"><Badge tone="accent"><IconLink size={11} /> Shared</Badge></p> : null}
              {f.commentCount > 0 ? <p className="mt-1.5"><Badge tone="neutral"><IconComment size={11} /> {f.commentCount} comment{f.commentCount === 1 ? "" : "s"}</Badge></p> : null}
            </div>
          ))}
        </div>
      )}

      {p.hasMore ? (
        <div className="flex justify-center py-4">
          <Button variant="secondary" loading={p.loadingMore} onClick={p.onLoadMore}>Load more</Button>
        </div>
      ) : null}
    </div>
  );
}

export function SearchEmpty({ query }: { query: string }) {
  return (
    <EmptyState
      icon={<IconSearch size={28} />}
      title={`No results for "${query}"`}
      description="Try a different name or a word from inside a document. Search covers file names and document text."
    />
  );
}
