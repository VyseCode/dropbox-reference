"use client";

import { use, useState } from "react";
import type { FileDTO } from "@/lib/domain/types";
import { api } from "@/lib/api-client";
import { Badge, Button, Input } from "@/components/ui/primitives";
import { FileKindIcon, kindLabel } from "@/components/FileIcon";
import { useToast } from "@/components/Toasts";
import { IconDownload, IconEye, IconLock, LogoMark } from "@/components/icons";
import { formatBytes, formatDate } from "@/components/ui/primitives";

interface PublicResult {
  file: FileDTO;
  requiresPassword: boolean;
  requiresEmail: boolean;
  downloadCount: number;
  viewCount: number;
  maxDownloads: number | null;
  downloadsRemaining: number | null;
  title: string;
  message: string;
  accentColor: string;
  logoInitial: string;
}

interface DownloadResult {
  file: FileDTO;
  downloadCount: number;
  downloadsRemaining: number | null;
  maxDownloads: number | null;
}

export default function PublicSharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<PublicResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const accent = result?.accentColor || "#0061ff";
  const logoInitial = result?.logoInitial || "";
  const displayTitle = result?.title || result?.file.name || "Boxdrop shared link";

  const load = async (pw?: string, em?: string) => {
    setBusy(true);
    setError("");
    try {
      const body: Record<string, string> = {};
      if (pw) body.password = pw;
      if (em) body.email = em;
      const res = await api.post<PublicResult>(`/api/s/${token}`, body);
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open this link");
    } finally { setBusy(false); }
  };

  const doDownload = async () => {
    setBusy(true);
    setError("");
    try {
      const body: Record<string, string> = {};
      if (password) body.password = password;
      if (email) body.email = email;
      const res = await api.post<DownloadResult>(`/api/shares/${token}/download`, body);
      setDownloaded(true);
      setResult((r) => (r ? { ...r, downloadCount: res.downloadCount, downloadsRemaining: res.downloadsRemaining, maxDownloads: res.maxDownloads } : r));
      toast("Simulated download complete");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Download failed", "error");
    } finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg-app px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          {logoInitial ? (
            <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-lg text-lg font-bold text-white" style={{ backgroundColor: accent }}>{logoInitial}</span>
          ) : (
            <LogoMark size={40} />
          )}
          <h1 className="mt-3 text-xl font-bold text-text-primary">{result ? displayTitle : "Boxdrop shared link"}</h1>
          <p className="mt-1 text-sm text-text-secondary">Someone shared a file with you. Files here are simulated metadata.</p>
        </div>

        <div className="rounded-lg border border-border-subtle bg-bg-panel p-6 shadow-menu">
          {result?.message ? (
            <p className="mb-4 rounded-md px-3 py-2 text-sm text-text-secondary" style={{ backgroundColor: `${accent}14`, borderLeft: `3px solid ${accent}` }}>{result.message}</p>
          ) : null}
          {!result ? (
            <div className="space-y-4">
              <p className="text-sm text-text-secondary">Open the link to preview the shared item. If it is password-protected, enter the password first.</p>
              <Input label="Link password (if required)" name="sharePassword" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Optional" />
              {error ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
              <Button className="w-full" loading={busy} onClick={() => void load(password || undefined)}>
                <IconEye size={16} /> Open shared item
              </Button>
            </div>
          ) : result.requiresPassword ? (
            <div className="space-y-4">
              <p className="flex items-center gap-2 text-sm text-text-secondary"><IconLock size={16} /> This link is password-protected.</p>
              <Input label="Password" name="sharePassword" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              {result.requiresEmail ? (
                <Input label="Your email (required by the sender)" name="shareEmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.test" hint="Recorded as fictional metadata for the sender — nothing is sent to it." />
              ) : null}
              {error ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
              <Button className="w-full" loading={busy} onClick={() => void load(password, result.requiresEmail ? email || undefined : undefined)}>Unlock</Button>
            </div>
          ) : result.requiresEmail ? (
            <div className="space-y-4">
              <p className="text-sm text-text-secondary">The sender asks for your email before this transfer opens. It is stored as fictional metadata only — no email is sent.</p>
              <Input label="Your email" name="shareEmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.test" />
              {error ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
              <Button className="w-full" loading={busy} onClick={() => void load(password || undefined, email || undefined)}>Continue</Button>
            </div>
          ) : (
            <div>
              <div className="flex items-start gap-4">
                <FileKindIcon kind={result.file.kind} size={36} />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-semibold text-text-primary" title={result.file.name}>{result.file.name}</h2>
                  <p className="text-[13px] text-text-muted">
                    {kindLabel(result.file.kind)} · {result.file.kind === "folder" ? "Folder" : formatBytes(result.file.sizeBytes)} · Updated {formatDate(result.file.updatedAt)}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-2">
                    <Badge tone="neutral"><IconEye size={11} /> {result.viewCount} views</Badge>
                    <Badge tone="accent"><IconDownload size={11} /> {result.downloadCount} downloads</Badge>
                    {result.maxDownloads !== null ? <Badge tone="warning">{result.downloadsRemaining ?? 0} of {result.maxDownloads} downloads left</Badge> : null}
                    <Badge>Simulated</Badge>
                  </p>
                </div>
              </div>
              {result.file.contentText ? (
                <pre className="mt-4 max-h-56 overflow-y-auto bx-scroll rounded-md bg-bg-hover p-3 text-[13px] whitespace-pre-wrap text-text-primary">{result.file.contentText}</pre>
              ) : null}
              {error ? <p role="alert" className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
              <Button className="mt-5 w-full" loading={busy} onClick={() => void doDownload()} style={{ backgroundColor: accent }}>
                <IconDownload size={16} /> {downloaded ? "Download again (simulated)" : "Download (simulated)"}
              </Button>
              {downloaded ? <p className="mt-2 text-center text-[13px] text-success">Download recorded — the owner can see the counter go up.</p> : null}
            </div>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-text-muted">Boxdrop is a fictional reference app. No real files are transferred.</p>
      </div>
    </div>
  );
}
