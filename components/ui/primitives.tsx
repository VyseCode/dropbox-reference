"use client";

import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { IconX } from "@/components/icons";

type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "dangerGhost";
type BtnSize = "sm" | "md" | "lg";

const btnBase = "inline-flex items-center justify-center gap-2 font-medium rounded-md transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none select-none";

const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-accent text-white hover:bg-accent-hover shadow-sm",
  secondary: "bg-bg-panel text-text-primary border border-border-strong hover:bg-bg-hover",
  ghost: "text-text-secondary hover:bg-bg-hover hover:text-text-primary",
  danger: "bg-danger text-white hover:opacity-90",
  dangerGhost: "text-danger hover:bg-danger-soft",
};

const btnSizes: Record<BtnSize, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-9 px-4 text-sm",
  lg: "h-11 px-5 text-[15px]",
};

export function Button({ variant = "primary", size = "md", loading, className = "", children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize; loading?: boolean }) {
  return (
    <button className={`${btnBase} ${btnVariants[variant]} ${btnSizes[size]} ${className}`} disabled={loading || props.disabled} {...props}>
      {loading ? <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function IconButton({ label, className = "", children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button aria-label={label} title={label} className={`inline-flex h-9 w-9 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-bg-hover hover:text-text-primary disabled:opacity-40 disabled:pointer-events-none ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Input({ label, hint, error, id, className = "", ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; error?: string }) {
  const inputId = id ?? props.name;
  return (
    <div className="w-full">
      {label ? <label htmlFor={inputId} className="mb-1.5 block text-[13px] font-medium text-text-primary">{label}</label> : null}
      <input
        id={inputId}
        aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
        aria-invalid={error ? true : undefined}
        className={`h-10 w-full rounded-md border bg-bg-panel px-3 text-sm text-text-primary placeholder:text-text-muted transition-colors ${error ? "border-danger" : "border-border-strong hover:border-text-muted"} ${className}`}
        {...props}
      />
      {error ? <p id={`${inputId}-error`} role="alert" className="mt-1 text-[13px] text-danger">{error}</p> : hint ? <p id={`${inputId}-hint`} className="mt-1 text-[13px] text-text-muted">{hint}</p> : null}
    </div>
  );
}

export function Textarea({ label, hint, error, id, className = "", ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; hint?: string; error?: string }) {
  const inputId = id ?? props.name;
  return (
    <div className="w-full">
      {label ? <label htmlFor={inputId} className="mb-1.5 block text-[13px] font-medium text-text-primary">{label}</label> : null}
      <textarea
        id={inputId}
        aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
        aria-invalid={error ? true : undefined}
        className={`w-full rounded-md border bg-bg-panel px-3 py-2 text-sm text-text-primary placeholder:text-text-muted transition-colors ${error ? "border-danger" : "border-border-strong hover:border-text-muted"} ${className}`}
        {...props}
      />
      {error ? <p id={`${inputId}-error`} role="alert" className="mt-1 text-[13px] text-danger">{error}</p> : hint ? <p id={`${inputId}-hint`} className="mt-1 text-[13px] text-text-muted">{hint}</p> : null}
    </div>
  );
}

export function Select({ label, id, className = "", children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const inputId = id ?? props.name;
  return (
    <div className="w-full">
      {label ? <label htmlFor={inputId} className="mb-1.5 block text-[13px] font-medium text-text-primary">{label}</label> : null}
      <select id={inputId} className={`h-10 w-full rounded-md border border-border-strong bg-bg-panel px-3 text-sm text-text-primary ${className}`} {...props}>
        {children}
      </select>
    </div>
  );
}

export function Avatar({ name, hue = 210, size = 32, className = "" }: { name: string; hue?: number; size?: number; className?: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${className}`}
      style={{ width: size, height: size, backgroundColor: `hsl(${hue} 65% 45%)`, fontSize: Math.max(10, size * 0.38) }}
    >
      {initials}
    </span>
  );
}

export function Badge({ children, tone = "neutral", className = "" }: { children: ReactNode; tone?: "neutral" | "accent" | "success" | "warning" | "danger"; className?: string }) {
  const tones: Record<string, string> = {
    neutral: "bg-bg-hover text-text-secondary border-border-subtle",
    accent: "bg-accent-soft text-accent border-transparent",
    success: "bg-emerald-50 text-success border-emerald-100",
    warning: "bg-amber-50 text-warning border-amber-100",
    danger: "bg-danger-soft text-danger border-red-100",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tones[tone]} ${className}`}>{children}</span>;
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input,textarea,select,button")?.focus();
    return () => { document.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close dialog" className="absolute inset-0 bg-overlay" onClick={onClose} />
      <div ref={ref} className={`bx-animate-in relative w-full ${wide ? "max-w-2xl" : "max-w-md"} max-h-[90vh] overflow-y-auto bx-scroll rounded-lg bg-bg-panel shadow-modal`}>
        <div className="sticky top-0 flex items-center justify-between border-b border-border-subtle bg-bg-panel px-5 py-4">
          <h2 className="text-base font-semibold text-text-primary">{title}</h2>
          <IconButton label="Close" onClick={onClose}><IconX size={18} /></IconButton>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function Menu({ open, onClose, anchor, children, align = "right" }: { open: boolean; onClose: () => void; anchor: ReactNode; children: ReactNode; align?: "left" | "right" }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open, onClose]);
  return (
    <div ref={ref} className="relative inline-flex">
      {anchor}
      {open ? (
        <div role="menu" className={`bx-animate-in absolute top-full z-40 mt-1 min-w-[200px] rounded-md border border-border-subtle bg-bg-panel py-1 shadow-menu ${align === "right" ? "right-0" : "left-0"}`}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function MenuItem({ children, onClick, danger, disabled }: { children: ReactNode; onClick?: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors disabled:opacity-40 ${danger ? "text-danger hover:bg-danger-soft" : "text-text-primary hover:bg-bg-hover"}`}
    >
      {children}
    </button>
  );
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-bg-hover text-text-muted">{icon}</div>
      <h3 className="text-base font-semibold text-text-primary">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-sm text-text-secondary">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center" role="alert">
      <p className="text-base font-semibold text-danger">Something went wrong</p>
      <p className="mt-1 max-w-sm text-sm text-text-secondary">{message}</p>
      {onRetry ? <div className="mt-4"><Button variant="secondary" onClick={onRetry}>Try again</Button></div> : null}
    </div>
  );
}

export function SkeletonRows({ count = 6 }: { count?: number }) {
  return (
    <div className="space-y-2 p-4" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="bx-skeleton h-9 w-9 rounded-md" />
          <div className="bx-skeleton h-4 flex-1" />
          <div className="bx-skeleton h-4 w-24" />
          <div className="bx-skeleton h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-border-strong bg-bg-hover px-1.5 py-0.5 font-sans text-[11px] font-medium text-text-secondary">{children}</kbd>;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const v = bytes / Math.pow(1024, i);
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}
