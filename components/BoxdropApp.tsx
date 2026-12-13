"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CollectionDTO, FileDTO, PublicUser, StorageDTO } from "@/lib/domain/types";
import { api, qs } from "@/lib/api-client";
import { Sidebar, type MainView } from "./Sidebar";
import { FileBrowser, SearchEmpty, type SortKey } from "./FileBrowser";
import { PreviewPanel } from "./PreviewPanel";
import { ConfirmDialog, CreateFileDialog, CreateFolderDialog, MoveDialog, NewCollectionDialog, RenameDialog, ShareDialog } from "./Dialogs";
import { SettingsDialog, ShortcutsDialog } from "./SettingsDialog";
import { ActivityView } from "./ActivityView";
import { InsightsView } from "./InsightsView";
import { SharesView } from "./SharesView";
import { Button, ErrorState, IconButton, SkeletonRows } from "./ui/primitives";
import { useToast } from "./Toasts";
import { IconChevronRight, IconMenu, IconSearch, IconX } from "./icons";

interface Crumb { id: string; name: string; kind: string }

export function BoxdropApp({ initialUser }: { initialUser: PublicUser }) {
  const toast = useToast();
  const router = useRouter();
  const [user, setUser] = useState<PublicUser>(initialUser);
  const [view, setView] = useState<MainView | string>("home");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [folderName, setFolderName] = useState<string>("All files");
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  const [items, setItems] = useState<FileDTO[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [sort, setSort] = useState<SortKey>("name");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [viewMode, setViewMode] = useState<"list" | "grid">(initialUser.defaultView);
  const [selected, setSelected] = useState<FileDTO | null>(null);
  const [collections, setCollections] = useState<CollectionDTO[]>([]);
  const [storage, setStorage] = useState<StorageDTO | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [folderDialog, setFolderDialog] = useState(false);
  const [fileDialog, setFileDialog] = useState(false);
  const [collectionDialog, setCollectionDialog] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<FileDTO | null>(null);
  const [moveTarget, setMoveTarget] = useState<FileDTO | null>(null);
  const [shareTarget, setShareTarget] = useState<FileDTO | null>(null);
  const [trashTarget, setTrashTarget] = useState<FileDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FileDTO | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const isCollection = view.startsWith("collection:");
  const collectionId = isCollection ? view.slice("collection:".length) : null;
  const isDeletedView = view === "deleted";

  const refreshMeta = useCallback(async () => {
    try {
      const [cols, stor] = await Promise.all([
        api.get<CollectionDTO[]>("/api/collections"),
        api.get<StorageDTO>("/api/storage"),
      ]);
      setCollections(cols);
      setStorage(stor);
    } catch { /* meta is best-effort */ }
  }, []);

  const load = useCallback(async (cursor?: string) => {
    if (cursor) setLoadingMore(true); else setLoading(true);
    setError("");
    try {
      let page: FileDTO[];
      let nc: string | null = null;
      if (collectionId) {
        page = await api.get<FileDTO[]>(`/api/collections/${collectionId}/items${qs({ limit: 100 })}`);
      } else {
        const res = await fetch(`/api/files${qs({
          folderId: view === "home" && !query ? folderId ?? undefined : undefined,
          view: query ? undefined : view === "home" ? "folder" : view === "shared" ? "shared" : view,
          q: query || undefined,
          sort, order, limit: 50, cursor,
        })}`, { credentials: "same-origin" });
        const json = (await res.json()) as { ok: boolean; data?: FileDTO[]; meta?: { nextCursor?: string | null }; error?: { message: string } };
        if (!res.ok || !json.ok) throw new Error(json.error?.message ?? "Could not load files");
        page = json.data ?? [];
        nc = json.meta?.nextCursor ?? null;
      }
      setItems((prev) => (cursor ? [...prev, ...page] : page));
      setNextCursor(nc);
      if (selected) {
        const fresh = page.find((f) => f.id === selected.id) ?? items.find((f) => f.id === selected.id);
        if (fresh) setSelected(fresh);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load files");
    } finally { setLoading(false); setLoadingMore(false); }
  }, [view, folderId, query, sort, order, collectionId, selected, items]);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => { if (!cancelled) void load(); }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [view, folderId, query, sort, order, collectionId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => { if (!cancelled) void refreshMeta(); }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [refreshMeta]);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      if (view === "home" && folderId && !query) {
        void (async () => {
          try {
            const res = await api.get<{ file: FileDTO; path: Crumb[] }>(`/api/files/${folderId}`);
            if (!cancelled) { setCrumbs(res.path); setFolderName(res.file.name); }
          } catch { if (!cancelled) setCrumbs([]); }
        })();
      } else if (view === "home") {
        setCrumbs([]);
        setFolderName("All files");
      }
    }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [view, folderId, query]);

  const navigate = (v: MainView) => {
    setView(v);
    setFolderId(null);
    setQuery("");
    setSearchInput("");
    setSelected(null);
    setPreviewOpen(false);
    setSidebarOpen(false);
  };

  const openFolder = (f: FileDTO) => {
    setView("home");
    setFolderId(f.id);
    setFolderName(f.name);
    setQuery("");
    setSearchInput("");
    setSelected(null);
  };

  const openCollection = (id: string) => {
    setView(`collection:${id}`);
    setSelected(null);
    setPreviewOpen(false);
    setSidebarOpen(false);
  };

  const handleSort = (s: SortKey) => {
    if (sort === s) setOrder((o) => (o === "asc" ? "desc" : "asc"));
    else { setSort(s); setOrder(s === "name" ? "asc" : "desc"); }
  };

  const handleViewMode = async (m: "list" | "grid") => {
    setViewMode(m);
    try {
      const updated = await api.patch<PublicUser>("/api/users/me", { defaultView: m });
      setUser(updated);
    } catch { /* preference is best-effort */ }
  };

  const doSearch = (value: string) => {
    setSearchInput(value);
    const trimmed = value.trim();
    if (trimmed.length >= 2) setQuery(trimmed);
    else if (trimmed.length === 0) setQuery("");
  };

  const refresh = useCallback(() => { void load(); void refreshMeta(); }, [load, refreshMeta]);

  const toggleStar = async (f: FileDTO) => {
    try {
      const updated = await api.patch<FileDTO>(`/api/files/${f.id}`, { starred: !f.starred });
      setItems((prev) => prev.map((x) => (x.id === f.id ? updated : x)));
      if (selected?.id === f.id) setSelected(updated);
      toast(updated.starred ? "Starred" : "Star removed");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update star", "error");
    }
  };

  const doCopy = async (f: FileDTO) => {
    try {
      await api.post(`/api/files/${f.id}/copy`);
      toast("Copy created");
      refresh();
    } catch (e) { toast(e instanceof Error ? e.message : "Copy failed", "error"); }
  };

  const doTrash = async (f: FileDTO) => {
    try {
      await api.del(`/api/files/${f.id}`);
      toast(`"${f.name}" moved to trash`);
      if (selected?.id === f.id) { setSelected(null); setPreviewOpen(false); }
      refresh();
    } catch (e) { toast(e instanceof Error ? e.message : "Delete failed", "error"); }
  };

  const doRestore = async (f: FileDTO) => {
    try {
      await api.post(`/api/files/${f.id}/restore`);
      toast(`"${f.name}" restored`);
      refresh();
    } catch (e) { toast(e instanceof Error ? e.message : "Restore failed", "error"); }
  };

  const doDeleteForever = async (f: FileDTO) => {
    try {
      await api.del(`/api/files/${f.id}?permanent=1`);
      toast(`"${f.name}" deleted forever`);
      if (selected?.id === f.id) { setSelected(null); setPreviewOpen(false); }
      refresh();
    } catch (e) { toast(e instanceof Error ? e.message : "Delete failed", "error"); }
  };

  const doBulk = async (action: "trash" | "restore" | "star" | "unstar" | "move" | "deleteForever", ids: string[], parentId?: string | null) => {
    try {
      const res = await api.post<{ succeeded: string[]; failed: { id: string; message: string }[] }>("/api/files/bulk", { action, ids, parentId: parentId ?? null });
      if (res.failed.length > 0) {
        toast(`${res.succeeded.length} done, ${res.failed.length} failed: ${res.failed[0].message}`, "error");
      } else {
        toast(`${res.succeeded.length} item${res.succeeded.length === 1 ? "" : "s"} updated`);
      }
      if (selected && res.succeeded.includes(selected.id)) { setSelected(null); setPreviewOpen(false); }
      refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Bulk action failed", "error");
    }
  };

  const doUpgrade = async (plan: string) => {
    try {
      const stor = await api.post<StorageDTO>("/api/storage/upgrade", { plan });
      setStorage(stor);
      setUser((u) => ({ ...u, plan: stor.plan }));
      toast(`Upgraded to ${plan} (simulated)`);
    } catch (e) { toast(e instanceof Error ? e.message : "Upgrade failed", "error"); }
  };

  const logout = async () => {
    try { await api.post("/api/auth/logout"); } catch { /* ignore */ }
    router.push("/login");
    router.refresh();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable;
      if (e.key === "/" && !typing) { e.preventDefault(); searchRef.current?.focus(); }
      else if (e.key === "g" && !typing) { void handleViewMode(viewMode === "list" ? "grid" : "list"); }
      else if (e.key === "?" && !typing) { setShortcutsOpen(true); }
      else if (e.key === "Escape") { setPreviewOpen(false); setSidebarOpen(false); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [viewMode]);

  const heading = query
    ? `Search results for "${query}"`
    : view === "home" ? folderName
    : view === "recent" ? "Recent"
    : view === "starred" ? "Starred"
    : view === "shared" ? "Shared with me"
    : view === "deleted" ? "Deleted files"
    : isCollection ? (collections.find((c) => c.id === collectionId)?.name ?? "Smart collection")
    : "Files";

  const emptyCopy: Record<string, [string, string]> = {
    home: ["No files here yet", "Create a folder or a simulated file to get started."],
    recent: ["Nothing recent", "Files you create or edit will show up here."],
    starred: ["No starred files", "Star a file to pin it here for quick access."],
    shared: ["Nothing shared with you", "When someone shares a folder with you, it appears here."],
    deleted: ["Trash is empty", "Deleted files land here first — you can restore them any time."],
  };
  const [emptyTitle, emptyDesc] = query
    ? [`No results for "${query}"`, "Try a different name or a word from inside a document."]
    : emptyCopy[view] ?? emptyCopy.home;

  const sidebar = (
    <Sidebar
      user={user}
      view={view}
      onNavigate={navigate}
      onOpenCollection={openCollection}
      collections={collections}
      storage={storage}
      onNewFolder={() => setFolderDialog(true)}
      onNewFile={() => setFileDialog(true)}
      onNewCollection={() => setCollectionDialog(true)}
      onOpenSettings={() => setSettingsOpen(true)}
      onOpenShortcuts={() => setShortcutsOpen(true)}
      onLogout={logout}
      onUpgrade={() => setSettingsOpen(true)}
    />
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-bg-app">
      {/* Desktop sidebar */}
      <aside className="hidden w-[260px] shrink-0 border-r border-border-subtle lg:block" aria-label="Sidebar">
        {sidebar}
      </aside>
      {/* Mobile drawer */}
      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Close navigation" className="absolute inset-0 bg-overlay" onClick={() => setSidebarOpen(false)} />
          <aside className="bx-animate-in absolute inset-y-0 left-0 w-[280px] border-r border-border-subtle shadow-modal" aria-label="Sidebar">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border-subtle bg-bg-panel px-4">
          <IconButton label="Open navigation" className="lg:hidden" onClick={() => setSidebarOpen(true)}><IconMenu size={20} /></IconButton>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm">
            <button onClick={() => navigate("home")} className="shrink-0 font-medium text-text-secondary hover:text-accent">All files</button>
            {view === "home" && crumbs.map((c) => (
              <span key={c.id} className="flex items-center gap-1">
                <IconChevronRight size={14} className="text-text-muted" />
                <button onClick={() => { setFolderId(c.id); setFolderName(c.name); }} className="max-w-[160px] truncate font-medium text-text-secondary hover:text-accent">{c.name}</button>
              </span>
            ))}
            {view !== "home" && !isCollection ? (
              <span className="flex items-center gap-1">
                <IconChevronRight size={14} className="text-text-muted" />
                <span className="font-medium text-text-primary">{heading}</span>
              </span>
            ) : null}
          </nav>
          <div className="relative mx-auto w-full max-w-[560px] flex-1 px-2">
            <IconSearch size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-text-muted" />
            <input
              ref={searchRef}
              value={searchInput}
              onChange={(e) => doSearch(e.target.value)}
              placeholder="Search Boxdrop by name or content…  ( / )"
              aria-label="Search files"
              className="h-9 w-full rounded-md bg-bg-input pr-8 pl-10 text-sm text-text-primary placeholder:text-text-muted transition-colors hover:bg-bg-hover focus:bg-bg-panel focus:ring-2 focus:ring-accent/40 focus:outline-none"
            />
            {searchInput ? (
              <button aria-label="Clear search" onClick={() => { setSearchInput(""); setQuery(""); }} className="absolute top-1/2 right-3 -translate-y-1/2 text-text-muted hover:text-text-primary">
                <IconX size={15} />
              </button>
            ) : null}
          </div>
          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <Button size="sm" variant="secondary" onClick={() => setFolderDialog(true)}>New folder</Button>
            <Button size="sm" onClick={() => setFileDialog(true)}>New file</Button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <main className="bx-scroll min-w-0 flex-1 overflow-y-auto" aria-label="Files">
            {view === "activity" ? (
              <ActivityView />
            ) : view === "shares" ? (
              <SharesView />
            ) : view === "insights" ? (
              <InsightsView onSelectFile={(f) => { setSelected(f); setPreviewOpen(true); }} />
            ) : (
              <>
                <div className="px-4 pt-4 pb-1">
                  <h1 className="text-xl font-semibold text-text-primary">{heading}</h1>
                  {isCollection ? <p className="mt-0.5 text-[13px] text-text-muted">Smart collection — updates live from your rules.</p> : null}
                  {isDeletedView ? <p className="mt-0.5 text-[13px] text-text-muted">Items here can be restored or deleted forever.</p> : null}
                </div>
                {loading ? (
                  <SkeletonRows count={8} />
                ) : error && items.length === 0 ? (
                  <ErrorState message={error} onRetry={() => void load()} />
                ) : query && items.length === 0 ? (
                  <SearchEmpty query={query} />
                ) : (
                  <FileBrowser
                    items={items}
                    viewMode={viewMode}
                    onViewModeChange={(m) => void handleViewMode(m)}
                    sort={sort}
                    order={order}
                    onSortChange={handleSort}
                    selectedId={selected?.id ?? null}
                    onSelect={(f) => { setSelected(f); setPreviewOpen(true); }}
                    onOpenFolder={openFolder}
                    onRename={setRenameTarget}
                    onMove={setMoveTarget}
                    onCopy={(f) => void doCopy(f)}
                    onShare={setShareTarget}
                    onTrash={setTrashTarget}
                    onRestore={(f) => void doRestore(f)}
                    onDeleteForever={setDeleteTarget}
                    onToggleStar={(f) => void toggleStar(f)}
                    isDeletedView={isDeletedView}
                    emptyTitle={emptyTitle}
                    emptyDescription={emptyDesc}
                    onLoadMore={() => { if (nextCursor) void load(nextCursor); }}
                    hasMore={Boolean(nextCursor)}
                    loadingMore={loadingMore}
                    onBulk={doBulk}
                  />
                )}
              </>
            )}
          </main>

          {/* Desktop preview */}
          <aside className="hidden w-[340px] shrink-0 border-l border-border-subtle bg-bg-panel xl:block" aria-label="Preview">
            <PreviewPanel
              file={selected}
              onClose={() => setSelected(null)}
              onChanged={refresh}
              onShare={setShareTarget}
              onRename={setRenameTarget}
              onMove={setMoveTarget}
              onCopy={(f) => void doCopy(f)}
              onTrash={setTrashTarget}
              onRestore={(f) => void doRestore(f)}
              onDeleteForever={setDeleteTarget}
              onToggleStar={(f) => void toggleStar(f)}
              isDeletedView={isDeletedView}
            />
          </aside>
        </div>
      </div>

      {/* Mobile/tablet preview drawer */}
      {previewOpen && selected ? (
        <div className="fixed inset-0 z-50 xl:hidden">
          <button aria-label="Close preview" className="absolute inset-0 bg-overlay" onClick={() => setPreviewOpen(false)} />
          <aside className="bx-animate-in absolute inset-y-0 right-0 w-full max-w-[380px] bg-bg-panel shadow-modal" aria-label="Preview">
            <PreviewPanel
              file={selected}
              onClose={() => { setPreviewOpen(false); setSelected(null); }}
              onChanged={refresh}
              onShare={setShareTarget}
              onRename={setRenameTarget}
              onMove={setMoveTarget}
              onCopy={(f) => void doCopy(f)}
              onTrash={setTrashTarget}
              onRestore={(f) => void doRestore(f)}
              onDeleteForever={setDeleteTarget}
              onToggleStar={(f) => void toggleStar(f)}
              isDeletedView={isDeletedView}
            />
          </aside>
        </div>
      ) : null}

      <CreateFolderDialog open={folderDialog} onClose={() => setFolderDialog(false)} parentId={view === "home" ? folderId : null} onCreated={refresh} />
      <CreateFileDialog open={fileDialog} onClose={() => setFileDialog(false)} parentId={view === "home" ? folderId : null} onCreated={refresh} />
      <NewCollectionDialog open={collectionDialog} onClose={() => setCollectionDialog(false)} onCreated={refresh} />
      <RenameDialog file={renameTarget} onClose={() => setRenameTarget(null)} onDone={refresh} />
      <MoveDialog file={moveTarget} onClose={() => setMoveTarget(null)} onDone={refresh} />
      <ShareDialog file={shareTarget} onClose={() => setShareTarget(null)} onChanged={refresh} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} user={user} storage={storage} onUpdated={setUser} onUpgrade={doUpgrade} />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <ConfirmDialog
        open={Boolean(trashTarget)}
        title="Move to trash?"
        message={trashTarget ? `"${trashTarget.name}" will move to Deleted files. You can restore it later.` : ""}
        confirmLabel="Move to trash"
        danger
        onClose={() => setTrashTarget(null)}
        onConfirm={async () => { if (trashTarget) await doTrash(trashTarget); setTrashTarget(null); }}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete forever?"
        message={deleteTarget ? `"${deleteTarget.name}" and everything inside it will be permanently deleted. This cannot be undone.` : ""}
        confirmLabel="Delete forever"
        danger
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => { if (deleteTarget) await doDeleteForever(deleteTarget); setDeleteTarget(null); }}
      />
    </div>
  );
}
