"use client";

import { useEffect, useState } from "react";
import type { PublicUser, StorageDTO } from "@/lib/domain/types";
import { api } from "@/lib/api-client";
import { Avatar, Badge, Button, Input, Modal, Select, Textarea, formatBytes } from "./ui/primitives";
import { useToast } from "./Toasts";
import { IconCheck } from "./icons";

const PLANS = [
  { id: "basic", label: "Basic", quota: "2 GB", price: "Free" },
  { id: "plus", label: "Plus", quota: "2 TB", price: "$11.99/mo (simulated)" },
  { id: "professional", label: "Professional", quota: "3 TB", price: "$19.99/mo (simulated)" },
] as const;

export function SettingsDialog({ open, onClose, user, storage, onUpdated, onUpgrade }: {
  open: boolean;
  onClose: () => void;
  user: PublicUser;
  storage: StorageDTO | null;
  onUpdated: (u: PublicUser) => void;
  onUpgrade: (plan: string) => Promise<void>;
}) {
  const toast = useToast();
  const [tab, setTab] = useState<"profile" | "preferences" | "plan">("profile");
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio);
  const [hue, setHue] = useState(user.avatarHue);
  const [defaultView, setDefaultView] = useState<"list" | "grid">(user.defaultView);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setName(user.name); setBio(user.bio); setHue(user.avatarHue); setDefaultView(user.defaultView);
      setCurrentPassword(""); setNewPassword(""); setError("");
    }, 0);
    return () => clearTimeout(t);
  }, [open, user]);

  const saveProfile = async () => {
    setBusy(true); setError("");
    try {
      const body: Record<string, unknown> = { name: name.trim(), bio: bio.trim(), avatarHue: hue };
      if (newPassword) { body.currentPassword = currentPassword; body.newPassword = newPassword; }
      const updated = await api.patch<PublicUser>("/api/users/me", body);
      onUpdated(updated);
      toast("Profile saved");
      setNewPassword(""); setCurrentPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally { setBusy(false); }
  };

  const savePrefs = async () => {
    setBusy(true); setError("");
    try {
      const updated = await api.patch<PublicUser>("/api/users/me", { defaultView });
      onUpdated(updated);
      toast("Preferences saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally { setBusy(false); }
  };

  const tabs = [
    { id: "profile" as const, label: "Profile" },
    { id: "preferences" as const, label: "Preferences" },
    { id: "plan" as const, label: "Plan & storage" },
  ];

  return (
    <Modal open={open} onClose={onClose} title="Settings" wide>
      <div className="mb-5 flex gap-1 border-b border-border-subtle" role="tablist" aria-label="Settings sections">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.id ? "border-accent text-accent" : "border-transparent text-text-secondary hover:text-text-primary"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {error ? <p role="alert" className="mb-4 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}

      {tab === "profile" ? (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar name={name || user.name} hue={hue} size={56} />
            <div>
              <p className="text-sm font-medium text-text-primary">{user.email}</p>
              <p className="text-[13px] text-text-muted">Signed in with email &amp; password</p>
            </div>
          </div>
          <Input label="Display name" name="settingsName" value={name} onChange={(e) => setName(e.target.value)} />
          <Textarea label="Bio" name="settingsBio" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="A line about you (fictional demo profile)" />
          <div>
            <label htmlFor="settingsHue" className="mb-1.5 block text-[13px] font-medium text-text-primary">Avatar color</label>
            <input id="settingsHue" type="range" min={0} max={360} value={hue} onChange={(e) => setHue(Number(e.target.value))} className="w-full accent-accent" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Current password (to change)" name="currentPassword" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
            <Input label="New password" name="newPassword" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
          </div>
          <div className="flex justify-end"><Button loading={busy} onClick={() => void saveProfile()}>Save profile</Button></div>
        </div>
      ) : null}

      {tab === "preferences" ? (
        <div className="space-y-4">
          <Select label="Default file view" name="defaultView" value={defaultView} onChange={(e) => setDefaultView(e.target.value as "list" | "grid")}>
            <option value="list">List</option>
            <option value="grid">Grid</option>
          </Select>
          <p className="text-[13px] text-text-muted">Your choice is saved to your account and applied on every device.</p>
          <div className="flex justify-end"><Button loading={busy} onClick={() => void savePrefs()}>Save preferences</Button></div>
        </div>
      ) : null}

      {tab === "plan" ? (
        <div className="space-y-4">
          {storage ? (
            <div className="rounded-md bg-bg-hover px-4 py-3">
              <p className="text-sm text-text-primary"><span className="font-semibold">{formatBytes(storage.usedBytes)}</span> of {formatBytes(storage.quotaBytes)} used on the <span className="font-semibold capitalize">{storage.plan}</span> plan ({storage.percentUsed}%)</p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-border-subtle" role="progressbar" aria-valuenow={Math.round(storage.percentUsed)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full bg-accent" style={{ width: `${Math.max(2, storage.percentUsed)}%` }} />
              </div>
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-3">
            {PLANS.map((pl) => {
              const current = storage?.plan === pl.id;
              return (
                <div key={pl.id} className={`rounded-lg border p-4 ${current ? "border-accent bg-accent-soft/40" : "border-border-subtle"}`}>
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-text-primary">{pl.label}</p>
                    {current ? <Badge tone="accent"><IconCheck size={11} /> Current</Badge> : null}
                  </div>
                  <p className="mt-1 text-sm text-text-secondary">{pl.quota}</p>
                  <p className="text-[13px] text-text-muted">{pl.price}</p>
                  {!current ? (
                    <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={() => void onUpgrade(pl.id)}>Upgrade (simulated)</Button>
                  ) : null}
                </div>
              );
            })}
          </div>
          <p className="text-[13px] text-text-muted">Upgrades are simulated — no payment is taken and no card is charged.</p>
        </div>
      ) : null}
    </Modal>
  );
}

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rows: [string, string][] = [
    ["/", "Focus search"],
    ["g", "Toggle list / grid view"],
    ["Esc", "Close dialog, menu, or preview"],
    ["?", "Open this shortcuts help"],
  ];
  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts">
      <ul className="divide-y divide-border-subtle">
        {rows.map(([key, desc]) => (
          <li key={key} className="flex items-center justify-between py-2.5">
            <span className="text-sm text-text-primary">{desc}</span>
            <kbd className="rounded border border-border-strong bg-bg-hover px-2 py-0.5 font-sans text-xs font-medium text-text-secondary">{key}</kbd>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] text-text-muted">Shortcuts are ignored while you are typing in a field.</p>
    </Modal>
  );
}
