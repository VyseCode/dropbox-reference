"use client";

import { useState } from "react";
import type { CollectionDTO, PublicUser, StorageDTO } from "@/lib/domain/types";
import { Avatar, Button, Menu, MenuItem, formatBytes } from "./ui/primitives";
import {
  IconActivity, IconChart, IconClock, IconFolder, IconHome, IconKeyboard, IconLink, IconLogout,
  IconPlus, IconSparkle, IconStar, IconTrash, IconUsers, LogoMark,
} from "./icons";

export type MainView = "home" | "recent" | "starred" | "shared" | "deleted" | "activity" | "insights" | "shares";

interface Props {
  user: PublicUser;
  view: MainView | string;
  onNavigate: (view: MainView) => void;
  onOpenCollection: (id: string) => void;
  collections: CollectionDTO[];
  storage: StorageDTO | null;
  onNewFolder: () => void;
  onNewFile: () => void;
  onNewCollection: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  onLogout: () => void;
  onUpgrade: () => void;
}

function NavItem({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${active ? "bg-accent-soft font-semibold text-accent" : "text-text-secondary hover:bg-bg-hover hover:text-text-primary"}`}
    >
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}

export function Sidebar(p: Props) {
  const [newOpen, setNewOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const pct = p.storage?.percentUsed ?? 0;
  return (
    <div className="flex h-full flex-col bg-bg-rail">
      <div className="flex items-center gap-2.5 px-4 pt-5 pb-4">
        <LogoMark size={30} />
        <span className="text-lg font-bold tracking-tight text-text-primary">Boxdrop</span>
      </div>

      <div className="px-3 pb-3">
        <Menu
          open={newOpen}
          onClose={() => setNewOpen(false)}
          align="left"
          anchor={
            <Button className="w-full justify-start" onClick={() => setNewOpen((v) => !v)} aria-haspopup="menu" aria-expanded={newOpen}>
              <IconPlus size={18} /> New
            </Button>
          }
        >
          <MenuItem onClick={() => { setNewOpen(false); p.onNewFolder(); }}><IconFolder size={16} /> New folder</MenuItem>
          <MenuItem onClick={() => { setNewOpen(false); p.onNewFile(); }}><IconPlus size={16} /> New simulated file</MenuItem>
          <MenuItem onClick={() => { setNewOpen(false); p.onNewCollection(); }}><IconSparkle size={16} /> New smart collection</MenuItem>
        </Menu>
      </div>

      <nav className="bx-scroll flex-1 overflow-y-auto px-3 pb-3" aria-label="Primary">
        <div className="space-y-0.5">
          <NavItem active={p.view === "home"} onClick={() => p.onNavigate("home")} icon={<IconHome size={19} />} label="Home" />
          <NavItem active={p.view === "recent"} onClick={() => p.onNavigate("recent")} icon={<IconClock size={19} />} label="Recent" />
          <NavItem active={p.view === "starred"} onClick={() => p.onNavigate("starred")} icon={<IconStar size={19} />} label="Starred" />
          <NavItem active={p.view === "shared"} onClick={() => p.onNavigate("shared")} icon={<IconUsers size={19} />} label="Shared with me" />
          <NavItem active={p.view === "deleted"} onClick={() => p.onNavigate("deleted")} icon={<IconTrash size={19} />} label="Deleted files" />
        </div>

        <p className="mt-6 mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-text-muted uppercase">Workspace</p>
        <div className="space-y-0.5">
          <NavItem active={p.view === "activity"} onClick={() => p.onNavigate("activity")} icon={<IconActivity size={19} />} label="Activity" />
          <NavItem active={p.view === "shares"} onClick={() => p.onNavigate("shares")} icon={<IconLink size={19} />} label="My share links" />
          <NavItem active={p.view === "insights"} onClick={() => p.onNavigate("insights")} icon={<IconChart size={19} />} label="Space insights" />
        </div>

        <div className="mt-6 mb-1.5 flex items-center justify-between px-3">
          <p className="text-[11px] font-semibold tracking-wider text-text-muted uppercase">Smart collections</p>
          <button aria-label="New smart collection" className="rounded p-0.5 text-text-muted hover:bg-bg-hover hover:text-text-primary" onClick={p.onNewCollection}>
            <IconPlus size={14} />
          </button>
        </div>
        <div className="space-y-0.5">
          {p.collections.length === 0 ? (
            <p className="px-3 py-1 text-[13px] text-text-muted">None yet</p>
          ) : p.collections.map((c) => (
            <NavItem key={c.id} active={p.view === `collection:${c.id}`} onClick={() => p.onOpenCollection(c.id)} icon={<IconSparkle size={18} />} label={`${c.name} (${c.itemCount})`} />
          ))}
        </div>
      </nav>

      <div className="border-t border-border-subtle px-4 py-3">
        {p.storage ? (
          <div>
            <div className="flex items-baseline justify-between text-[13px]">
              <span className="font-medium text-text-primary">{formatBytes(p.storage.usedBytes)} used</span>
              <span className="text-text-muted">{formatBytes(p.storage.quotaBytes)}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg-hover" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Storage used">
              <div className={`h-full rounded-full transition-all ${pct > 90 ? "bg-danger" : pct > 70 ? "bg-warning" : "bg-accent"}`} style={{ width: `${Math.max(2, pct)}%` }} />
            </div>
            <button onClick={p.onUpgrade} className="mt-1.5 text-[13px] font-medium text-accent hover:underline">
              {p.storage.plan === "basic" ? "Upgrade plan (simulated)" : `${p.storage.plan[0].toUpperCase()}${p.storage.plan.slice(1)} plan`}
            </button>
          </div>
        ) : null}
        <Menu
          open={userOpen}
          onClose={() => setUserOpen(false)}
          align="left"
          anchor={
            <button onClick={() => setUserOpen((v) => !v)} aria-haspopup="menu" aria-expanded={userOpen} className="mt-3 flex w-full items-center gap-2.5 rounded-md px-1 py-1.5 text-left transition-colors hover:bg-bg-hover">
              <Avatar name={p.user.name} hue={p.user.avatarHue} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-text-primary">{p.user.name}</span>
                <span className="block truncate text-xs text-text-muted">{p.user.email}</span>
              </span>
            </button>
          }
        >
          <MenuItem onClick={() => { setUserOpen(false); p.onOpenSettings(); }}>Settings</MenuItem>
          <MenuItem onClick={() => { setUserOpen(false); p.onOpenShortcuts(); }}><IconKeyboard size={16} /> Keyboard shortcuts</MenuItem>
          <MenuItem danger onClick={() => { setUserOpen(false); void p.onLogout(); }}><IconLogout size={16} /> Log out</MenuItem>
        </Menu>
      </div>
    </div>
  );
}
