"use client";

import { useCallback, useEffect, useState } from "react";
import type { CommentDTO } from "@/lib/domain/types";
import { api, qs } from "@/lib/api-client";
import { Avatar, Badge, Button, Textarea, timeAgo } from "./ui/primitives";
import { useToast } from "./Toasts";
import { IconCheck, IconComment, IconTrash } from "./icons";

/** Render @mentions as accent highlights (simulated — no notifications are sent). */
function renderBody(body: string) {
  const parts = body.split(/(@[\p{L}\p{N}_.-]+)/gu);
  return parts.map((part, i) =>
    part.startsWith("@") ? (
      <span key={i} className="rounded bg-accent-soft px-1 font-medium text-accent">{part}</span>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

export function CommentsSection({ fileId, trashed }: { fileId: string; trashed: boolean }) {
  const toast = useToast();
  const [comments, setComments] = useState<CommentDTO[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const load = useCallback(async (cursor?: string) => {
    try {
      const res = await fetch(`/api/files/${fileId}/comments${qs({ limit: 20, cursor })}`, { credentials: "same-origin" });
      const json = (await res.json()) as { ok: boolean; data?: CommentDTO[]; meta?: { nextCursor?: string | null } };
      if (!res.ok || !json.ok) throw new Error("Could not load comments");
      setComments((prev) => (cursor ? [...prev, ...(json.data ?? [])] : (json.data ?? [])));
      setNextCursor(json.meta?.nextCursor ?? null);
    } catch {
      if (!cursor) setComments([]);
    } finally {
      setLoading(false);
    }
  }, [fileId]);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      setComments([]);
      setDraft("");
      setEditingId(null);
      setLoading(true);
      void load();
    }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [fileId, load]);

  const post = async () => {
    const body = draft.trim();
    if (!body) return;
    setBusy(true);
    try {
      const created = await api.post<CommentDTO>(`/api/files/${fileId}/comments`, { body });
      setComments((prev) => [created, ...prev]);
      setDraft("");
      toast("Comment posted");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not post comment", "error");
    } finally { setBusy(false); }
  };

  const toggleResolved = async (c: CommentDTO) => {
    try {
      const updated = await api.patch<CommentDTO>(`/api/files/${fileId}/comments/${c.id}`, { resolved: !c.resolvedAt });
      setComments((prev) => prev.map((x) => (x.id === c.id ? updated : x)));
      toast(updated.resolvedAt ? "Thread resolved" : "Thread reopened");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update thread", "error");
    }
  };

  const saveEdit = async (c: CommentDTO) => {
    const body = editDraft.trim();
    if (!body) return;
    try {
      const updated = await api.patch<CommentDTO>(`/api/files/${fileId}/comments/${c.id}`, { body });
      setComments((prev) => prev.map((x) => (x.id === c.id ? updated : x)));
      setEditingId(null);
      toast("Comment updated");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save comment", "error");
    }
  };

  const remove = async (c: CommentDTO) => {
    try {
      await api.del(`/api/files/${fileId}/comments/${c.id}`);
      setComments((prev) => prev.filter((x) => x.id !== c.id));
      toast("Comment deleted");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not delete comment", "error");
    }
  };

  return (
    <div className="border-t border-border-subtle px-4 py-3">
      <h4 className="mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-wider text-text-muted uppercase">
        <IconComment size={14} /> Comments
        {comments.length > 0 ? <Badge tone="neutral">{comments.length}</Badge> : null}
      </h4>

      {loading ? (
        <p className="text-[13px] text-text-muted">Loading comments…</p>
      ) : comments.length === 0 ? (
        <p className="text-[13px] text-text-muted">No comments yet. Start the discussion below — @mention a teammate by name (simulated, no email is sent).</p>
      ) : (
        <ul className="space-y-3">
          {comments.map((c) => (
            <li key={c.id} className={`flex gap-2.5 ${c.resolvedAt ? "opacity-60" : ""}`}>
              <Avatar name={c.authorName || "?"} size={28} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-[13px]">
                  <span className="font-medium text-text-primary">{c.authorName || "Someone"}</span>
                  {c.isMine ? <Badge tone="accent">You</Badge> : null}
                  {c.resolvedAt ? <Badge tone="success"><IconCheck size={11} /> Resolved</Badge> : null}
                  <span className="text-xs text-text-muted">{timeAgo(c.createdAt)}</span>
                </p>
                {editingId === c.id ? (
                  <div className="mt-1.5">
                    <Textarea value={editDraft} onChange={(e) => setEditDraft(e.target.value)} rows={3} maxLength={1000} aria-label="Edit comment" />
                    <div className="mt-1.5 flex gap-2">
                      <Button size="sm" onClick={() => void saveEdit(c)}>Save</Button>
                      <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-0.5 text-[13px] whitespace-pre-wrap text-text-secondary">{renderBody(c.body)}</p>
                )}
                {!trashed && editingId !== c.id ? (
                  <p className="mt-1 flex flex-wrap items-center gap-1">
                    {c.canResolve ? (
                      <Button size="sm" variant="ghost" className="px-1.5 text-accent" onClick={() => void toggleResolved(c)}>
                        <IconCheck size={13} /> {c.resolvedAt ? "Reopen" : "Resolve"}
                      </Button>
                    ) : null}
                    {c.isMine ? (
                      <Button size="sm" variant="ghost" className="px-1.5" onClick={() => { setEditingId(c.id); setEditDraft(c.body); }}>Edit</Button>
                    ) : null}
                    {c.isMine || c.canResolve ? (
                      <Button size="sm" variant="ghost" className="px-1.5 text-danger" onClick={() => void remove(c)} aria-label="Delete comment">
                        <IconTrash size={13} /> Delete
                      </Button>
                    ) : null}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {nextCursor ? (
        <div className="mt-3 flex justify-center">
          <Button size="sm" variant="secondary" onClick={() => void load(nextCursor)}>Load more comments</Button>
        </div>
      ) : null}

      {!trashed ? (
        <div className="mt-3">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Add a comment… use @name to mention a teammate"
            aria-label="Add a comment"
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void post(); }}
          />
          <div className="mt-1.5 flex items-center justify-between">
            <span className="text-xs text-text-muted">{draft.length}/1000 · Ctrl+Enter to post</span>
            <Button size="sm" loading={busy} disabled={!draft.trim()} onClick={() => void post()}>Post comment</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
