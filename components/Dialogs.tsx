"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FileDTO, FileMemberDTO, ShareDTO } from "@/lib/domain/types";
import { api, qs } from "@/lib/api-client";
import { Avatar, Badge, Button, Input, Modal, Select, Textarea, formatBytes, formatDate } from "./ui/primitives";
import { FileKindIcon } from "./FileIcon";
import { useToast } from "./Toasts";
import { IconCopy, IconDownload, IconEye, IconLink, IconLock, IconTrash, IconUsers, IconX } from "./icons";

export function CreateFolderDialog({ open, onClose, parentId, onCreated }: { open: boolean; onClose: () => void; parentId: string | null; onCreated: () => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { setName(""); setError(""); }, 0);
    return () => clearTimeout(t);
  }, [open ]);
  const submit = async () => {
    if (!name.trim()) { setError("Folder name is required"); return; }
    setBusy(true);
    try {
      await api.post("/api/files", { kind: "folder", name: name.trim(), parentId });
      toast("Folder created");
      onCreated();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create folder");
    } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="New folder">
      <div className="space-y-4">
        <Input label="Folder name" name="folderName" value={name} onChange={(e) => setName(e.target.value)} error={error} placeholder="e.g. Project plans" autoFocus onKeyDown={(e) => { if (e.key === "Enter") void submit(); }} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy} onClick={() => void submit()}>Create folder</Button>
        </div>
      </div>
    </Modal>
  );
}

const KIND_OPTIONS = [
  { value: "doc", label: "Document (.docx simulated)" },
  { value: "sheet", label: "Spreadsheet (.xlsx simulated)" },
  { value: "slides", label: "Presentation (.pptx simulated)" },
  { value: "pdf", label: "PDF (simulated)" },
  { value: "image", label: "Image (simulated)" },
  { value: "video", label: "Video (simulated)" },
  { value: "audio", label: "Audio (simulated)" },
  { value: "archive", label: "Archive (.zip simulated)" },
  { value: "other", label: "Other file" },
] as const;

export function CreateFileDialog({ open, onClose, parentId, onCreated }: { open: boolean; onClose: () => void; parentId: string | null; onCreated: () => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<string>("doc");
  const [sizeKb, setSizeKb] = useState("128");
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { setName(""); setKind("doc"); setSizeKb("128"); setContent(""); setError(""); }, 0);
    return () => clearTimeout(t);
  }, [open ]);
  const submit = async () => {
    if (!name.trim()) { setError("File name is required"); return; }
    const kb = Number(sizeKb);
    if (!Number.isFinite(kb) || kb < 0) { setError("Size must be a non-negative number (KB)"); return; }
    setBusy(true);
    try {
      await api.post("/api/files", { kind, name: name.trim(), parentId, sizeBytes: Math.round(kb * 1024), contentText: content });
      toast("Simulated file created");
      onCreated();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create file");
    } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="New simulated file">
      <div className="space-y-4">
        <p className="rounded-md bg-bg-hover px-3 py-2 text-[13px] text-text-secondary">Boxdrop stores simulated metadata only — no real bytes are uploaded. The text below becomes searchable content.</p>
        <Input label="File name" name="fileName" value={name} onChange={(e) => setName(e.target.value)} error={error} placeholder="e.g. Q3 launch notes" autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Type" name="fileKind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {KIND_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
          <Input label="Size (KB)" name="fileSize" type="number" min="0" value={sizeKb} onChange={(e) => setSizeKb(e.target.value)} />
        </div>
        <Textarea label="Document text (optional, searchable)" name="fileContent" rows={5} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write a few lines that search can find…" />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy} onClick={() => void submit()}>Create file</Button>
        </div>
      </div>
    </Modal>
  );
}

export function RenameDialog({ file, onClose, onDone }: { file: FileDTO | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!file) return;
    const t = setTimeout(() => { setName(file.name); setError(""); }, 0);
    return () => clearTimeout(t);
  }, [file]);
  if (!file) return null;
  const submit = async () => {
    if (!name.trim()) { setError("Name is required"); return; }
    setBusy(true);
    try {
      await api.patch(`/api/files/${file.id}`, { name: name.trim() });
      toast("Renamed");
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Rename failed");
    } finally { setBusy(false); }
  };
  return (
    <Modal open={Boolean(file)} onClose={onClose} title="Rename">
      <div className="space-y-4">
        <Input label="New name" name="renameName" value={name} onChange={(e) => setName(e.target.value)} error={error} autoFocus onKeyDown={(e) => { if (e.key === "Enter") void submit(); }} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy} onClick={() => void submit()}>Rename</Button>
        </div>
      </div>
    </Modal>
  );
}

export function MoveDialog({ file, onClose, onDone }: { file: FileDTO | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [folders, setFolders] = useState<FileDTO[]>([]);
  const [target, setTarget] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      setError("");
      setTarget("");
      void (async () => {
        try {
          const res = await api.get<FileDTO[]>(`/api/files${qs({ view: "recent", limit: 100 })}`);
          if (!cancelled) setFolders(res.filter((f) => f.kind === "folder" && f.id !== file.id));
        } catch { if (!cancelled) setFolders([]); }
      })();
    }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [file]);
  if (!file) return null;
  const submit = async () => {
    setBusy(true);
    try {
      await api.post(`/api/files/${file.id}/move`, { parentId: target === "" ? null : target });
      toast("Moved");
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Move failed");
    } finally { setBusy(false); }
  };
  return (
    <Modal open={Boolean(file)} onClose={onClose} title={`Move "${file.name}"`}>
      <div className="space-y-4">
        <Select label="Destination folder" name="moveTarget" value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">All files (root)</option>
          {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </Select>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy} onClick={() => void submit()}>Move here</Button>
        </div>
      </div>
    </Modal>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel, danger, onConfirm, onClose }: { open: boolean; title: string; message: string; confirmLabel: string; danger?: boolean; onConfirm: () => Promise<void> | void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { await onConfirm(); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-sm text-text-secondary">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={() => void run()}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}

/** Fictional QR-style pattern drawn from the token hash — decorative, not scannable. */
export function FauxQrCode({ seed, size = 112 }: { seed: string; size?: number }) {
  const cells = useMemo(() => {
    let h = 2166136261;
    for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    const rand = () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return ((h >>> 0) % 1000) / 1000; };
    const n = 21;
    const grid: boolean[][] = [];
    for (let y = 0; y < n; y++) {
      const row: boolean[] = [];
      for (let x = 0; x < n; x++) row.push(rand() > 0.52);
      grid.push(row);
    }
    const finder = (fx: number, fy: number) => {
      for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
        const edge = x === 0 || y === 0 || x === 6 || y === 6;
        const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[fy + y][fx + x] = edge || core;
      }
    };
    finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
    return grid;
  }, [seed]);
  const n = cells.length;
  const cell = size / n;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Fictional quick-share code (decorative, not scannable)" className="rounded-md border border-border-subtle bg-white p-1">
      {cells.map((row, y) => row.map((on, x) => on ? <rect key={`${x}-${y}`} x={x * cell} y={y * cell} width={cell} height={cell} fill="#102a43" /> : null))}
    </svg>
  );
}

export function ShareDialog({ file, onClose, onChanged }: { file: FileDTO | null; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [shares, setShares] = useState<ShareDTO[]>([]);
  const [members, setMembers] = useState<FileMemberDTO[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"viewer" | "editor">("viewer");
  const [expiry, setExpiry] = useState("7");
  const [password, setPassword] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [accentColor, setAccentColor] = useState("#0061ff");
  const [logoInitial, setLogoInitial] = useState("");
  const [maxDownloads, setMaxDownloads] = useState("");
  const [requireEmail, setRequireEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (fileId: string) => {
    try {
      const [all, mem] = await Promise.all([
        api.get<ShareDTO[]>("/api/shares"),
        api.get<FileMemberDTO[]>(`/api/files/${fileId}/members`),
      ]);
      setShares(all.filter((s) => s.fileId === fileId));
      setMembers(mem);
    } catch { setShares([]); setMembers([]); }
  }, []);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      setError(""); setEmail(""); setPassword("");
      setTitle(""); setMessage(""); setAccentColor("#0061ff"); setLogoInitial(""); setMaxDownloads(""); setRequireEmail(false);
      void load(file.id);
    }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [file, load]);
  if (!file) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const createLink = async () => {
    setBusy(true);
    setError("");
    try {
      const body: Record<string, unknown> = { fileId: file.id };
      if (expiry !== "never") body.expiresInDays = Number(expiry);
      if (password) body.password = password;
      if (title.trim()) body.title = title.trim();
      if (message.trim()) body.message = message.trim();
      body.accentColor = accentColor;
      if (logoInitial.trim()) body.logoInitial = logoInitial.trim().toUpperCase();
      if (maxDownloads.trim() !== "") {
        const cap = Number(maxDownloads);
        if (!Number.isInteger(cap) || cap < 1) { setError("Download cap must be a whole number of at least 1"); setBusy(false); return; }
        body.maxDownloads = cap;
      }
      if (requireEmail) body.requireEmail = true;
      await api.post("/api/shares", body);
      toast("Share link created");
      setPassword("");
      void load(file.id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create link");
    } finally { setBusy(false); }
  };

  const revoke = async (id: string) => {
    try {
      await api.del(`/api/shares/${id}`);
      toast("Link revoked");
      void load(file.id);
      onChanged();
    } catch (e) { toast(e instanceof Error ? e.message : "Revoke failed", "error"); }
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(`${origin}${url}`);
      toast("Link copied");
    } catch { toast("Copy failed — select the link manually", "error"); }
  };

  const addMember = async () => {
    if (!email.trim()) { setError("Enter an email to share with"); return; }
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/files/${file.id}/members`, { email: email.trim(), role });
      toast(`Shared with ${email.trim()}`);
      setEmail("");
      void load(file.id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not share");
    } finally { setBusy(false); }
  };

  const changeRole = async (userId: string, next: "viewer" | "editor") => {
    try {
      await api.patch(`/api/files/${file.id}/members/${userId}`, { role: next });
      void load(file.id);
      onChanged();
    } catch (e) { toast(e instanceof Error ? e.message : "Role change failed", "error"); }
  };

  const removeMember = async (userId: string) => {
    try {
      await api.del(`/api/files/${file.id}/members/${userId}`);
      toast("Member removed");
      void load(file.id);
      onChanged();
    } catch (e) { toast(e instanceof Error ? e.message : "Remove failed", "error"); }
  };

  return (
    <Modal open={Boolean(file)} onClose={onClose} title={`Share "${file.name}"`} wide>
      <div className="space-y-6">
        <section>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-text-primary"><IconUsers size={16} /> People with access</h3>
          <div className="flex gap-2">
            <div className="flex-1"><Input name="shareEmail" placeholder="name@example.test" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email to share with" /></div>
            <Select name="shareRole" value={role} onChange={(e) => setRole(e.target.value as "viewer" | "editor")} aria-label="Role">
              <option value="viewer">Viewer</option>
              <option value="editor">Editor</option>
            </Select>
            <Button loading={busy} onClick={() => void addMember()}>Share</Button>
          </div>
          {members.length > 0 ? (
            <ul className="mt-3 divide-y divide-border-subtle">
              {members.map((m) => (
                <li key={m.userId} className="flex items-center gap-3 py-2">
                  <Avatar name={m.name || m.email} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-text-primary">{m.name}</span>
                    <span className="block truncate text-xs text-text-muted">{m.email}</span>
                  </span>
                  <Select name={`role-${m.userId}`} value={m.role} onChange={(e) => void changeRole(m.userId, e.target.value as "viewer" | "editor")} aria-label={`Role for ${m.email}`} className="!h-8 w-28">
                    <option value="viewer">Viewer</option>
                    <option value="editor">Editor</option>
                  </Select>
                  <Button size="sm" variant="ghost" onClick={() => void removeMember(m.userId)} aria-label={`Remove ${m.email}`}><IconX size={15} /></Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[13px] text-text-muted">Only you have access right now. Try <span className="font-medium text-text-secondary">maya@example.test</span> (seeded collaborator).</p>
          )}
        </section>

        <section className="border-t border-border-subtle pt-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-text-primary"><IconLink size={16} /> Share links</h3>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Select label="Expires" name="shareExpiry" value={expiry} onChange={(e) => setExpiry(e.target.value)}>
              <option value="1">1 day</option>
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="never">Never</option>
            </Select>
            <Input label="Password (optional, simulated)" name="sharePassword" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Leave blank for open link" />
            <div className="flex items-end"><Button loading={busy} onClick={() => void createLink()}>Create link</Button></div>
          </div>
          <div className="mt-4 rounded-md border border-border-subtle px-3 py-3">
            <p className="mb-2 text-[13px] font-medium text-text-primary">Branding &amp; delivery (optional)</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Display title" name="shareTitle" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Q3 launch assets" />
              <div className="grid grid-cols-[auto_1fr] items-end gap-2">
                <div>
                  <label htmlFor="shareAccent" className="mb-1.5 block text-[13px] font-medium text-text-primary">Accent color</label>
                  <input id="shareAccent" name="shareAccent" type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="h-10 w-12 cursor-pointer rounded-md border border-border-strong bg-bg-panel" />
                </div>
                <Input label="Logo initial (1 char)" name="shareLogoInitial" value={logoInitial} onChange={(e) => setLogoInitial(e.target.value.slice(0, 1))} maxLength={1} placeholder="A" />
              </div>
              <Input label="Max downloads (blank = unlimited)" name="shareMaxDownloads" type="number" min="1" value={maxDownloads} onChange={(e) => setMaxDownloads(e.target.value)} placeholder="Unlimited" />
              <label className="flex items-center gap-2 self-end pb-2 text-[13px] text-text-primary">
                <input type="checkbox" checked={requireEmail} onChange={(e) => setRequireEmail(e.target.checked)} className="h-4 w-4 accent-accent" />
                Require recipient email (simulated — nothing is sent)
              </label>
            </div>
            <Textarea label="Sender message" name="shareMessage" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} rows={2} placeholder="A short note shown on the transfer page…" />
            <div className="mt-2 flex items-center gap-2 rounded-md px-3 py-2" style={{ backgroundColor: `${accentColor}14`, borderLeft: `3px solid ${accentColor}` }}>
              <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-sm font-bold text-white" style={{ backgroundColor: accentColor }}>{logoInitial.trim().toUpperCase() || "B"}</span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-text-primary">{title.trim() || file.name}</span>
                <span className="block truncate text-xs text-text-muted">{message.trim() || "Preview — recipients see your title, message, and accent color."}</span>
              </span>
            </div>
          </div>
          {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : null}
          {shares.length > 0 ? (
            <ul className="mt-3 space-y-3">
              {shares.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-md border border-border-subtle px-3 py-2.5">
                  <FauxQrCode seed={s.token} size={56} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-accent">{origin}{s.url}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                      <span className="inline-flex items-center gap-1"><IconEye size={12} /> {s.viewCount} views</span>
                      <span className="inline-flex items-center gap-1"><IconDownload size={12} /> {s.downloadCount}{s.maxDownloads !== null ? ` / ${s.maxDownloads}` : ""} downloads</span>
                      {s.hasPassword ? <span className="inline-flex items-center gap-1"><IconLock size={12} /> Password</span> : null}
                      {s.requireEmail ? <span>Email required</span> : null}
                      <span>{s.expiresAt ? `Expires ${formatDate(s.expiresAt)}` : "No expiry"}</span>
                      {s.maxDownloads !== null && s.downloadsRemaining === 0 ? <Badge tone="danger">Cap reached</Badge> : null}
                    </p>
                    {s.title ? <p className="mt-0.5 truncate text-xs text-text-secondary">“{s.title}”{s.lastRecipientEmail ? ` · last recipient ${s.lastRecipientEmail}` : ""}</p> : null}
                    <p className="text-[11px] text-text-muted">Quick-share code is a fictional pattern — not scannable.</p>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="secondary" onClick={() => void copyLink(s.url)}><IconCopy size={14} /> Copy</Button>
                    <Button size="sm" variant="dangerGhost" onClick={() => void revoke(s.id)} aria-label="Revoke link"><IconTrash size={14} /></Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[13px] text-text-muted">No links yet for this item.</p>
          )}
        </section>
      </div>
    </Modal>
  );
}

export function NewCollectionDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [kinds, setKinds] = useState<string[]>([]);
  const [maxAge, setMaxAge] = useState("");
  const [minMb, setMinMb] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { setName(""); setKinds([]); setMaxAge(""); setMinMb(""); setError(""); }, 0);
    return () => clearTimeout(t);
  }, [open ]);
  const toggle = (k: string) => setKinds((prev) => prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]);
  const submit = async () => {
    if (!name.trim()) { setError("Collection name is required"); return; }
    setBusy(true);
    try {
      await api.post("/api/collections", {
        name: name.trim(),
        ruleKinds: kinds,
        maxAgeDays: maxAge === "" ? null : Number(maxAge),
        minSizeBytes: minMb === "" ? null : Math.round(Number(minMb) * 1024 * 1024),
      });
      toast("Smart collection created");
      onCreated();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create collection");
    } finally { setBusy(false); }
  };
  const kindChoices = ["doc", "sheet", "slides", "image", "video", "audio", "pdf", "archive"];
  return (
    <Modal open={open} onClose={onClose} title="New smart collection">
      <div className="space-y-4">
        <p className="text-[13px] text-text-secondary">Smart collections auto-group your files by rules — they update live as files change. Nothing is copied.</p>
        <Input label="Collection name" name="collectionName" value={name} onChange={(e) => setName(e.target.value)} error={error} placeholder="e.g. Big recent docs" autoFocus />
        <div>
          <p className="mb-1.5 text-[13px] font-medium text-text-primary">File types (leave all off = any)</p>
          <div className="flex flex-wrap gap-1.5">
            {kindChoices.map((k) => (
              <button key={k} onClick={() => toggle(k)} aria-pressed={kinds.includes(k)} className={`rounded-full border px-3 py-1 text-[13px] transition-colors ${kinds.includes(k) ? "border-accent bg-accent-soft text-accent" : "border-border-strong text-text-secondary hover:bg-bg-hover"}`}>{k}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Modified within (days, optional)" name="collectionAge" type="number" min="0" value={maxAge} onChange={(e) => setMaxAge(e.target.value)} placeholder="Any time" />
          <Input label="At least (MB, optional)" name="collectionSize" type="number" min="0" value={minMb} onChange={(e) => setMinMb(e.target.value)} placeholder="Any size" />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy} onClick={() => void submit()}>Create collection</Button>
        </div>
      </div>
    </Modal>
  );
}

export function FileSummary({ file }: { file: FileDTO }) {
  return (
    <div className="mb-4 flex items-center gap-3 rounded-md bg-bg-hover px-3 py-2.5">
      <FileKindIcon kind={file.kind} size={20} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-text-primary">{file.name}</p>
        <p className="text-xs text-text-muted">{formatBytes(file.sizeBytes)} · {file.myRole === "owner" ? "You own this" : `Shared with you (${file.myRole})`}</p>
      </div>
      <Badge tone="neutral">Simulated</Badge>
    </div>
  );
}
