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
  downloadCount: number;
  viewCount: number;
}

export default function PublicSharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [result, setResult] = useState<PublicResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const load = async (pw?: string) => {
    setBusy(true);
    setError("");
    try {
      const res = await api.post<PublicResult>(`/api/s/${token}`, pw ? { password: pw } : {});
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open this link");
    } finally { setBusy(false); }
  };

  const doDownload = async () => {
    setBusy(true);
    try {
      const res = await api.post<{ file: FileDTO; downloadCount: number }>(`/api/shares/${token}/download`, password ? { password } : {});
      setDownloaded(true);
      setResult((r) => (r ? { ...r, downloadCount: res.downloadCount } : r));
      toast("Simulated download complete");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Download failed", "error");
    } finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg-app px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <LogoMark size={40} />
          <h1 className="mt-3 text-xl font-bold text-text-primary">Boxdrop shared link</h1>
          <p className="mt-1 text-sm text-text-secondary">Someone shared a file with you. Files here are simulated metadata.</p>
        </div>

        <div className="rounded-lg border border-border-subtle bg-bg-panel p-6 shadow-menu">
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
              {error ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
              <Button className="w-full" loading={busy} onClick={() => void load(password)}>Unlock</Button>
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
                    <Badge>Simulated</Badge>
                  </p>
                </div>
              </div>
              {result.file.contentText ? (
                <pre className="mt-4 max-h-56 overflow-y-auto bx-scroll rounded-md bg-bg-hover p-3 text-[13px] whitespace-pre-wrap text-text-primary">{result.file.contentText}</pre>
              ) : null}
              <Button className="mt-5 w-full" loading={busy} onClick={() => void doDownload()}>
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
