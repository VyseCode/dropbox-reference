"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { IconCheck, IconInfo, IconX } from "./icons";

export interface Toast {
  id: number;
  kind: "success" | "error" | "info";
  message: string;
}

const ToastCtx = createContext<(message: string, kind?: Toast["kind"]) => void>(() => {});

export function useToast() {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((message: string, kind: Toast["kind"] = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, kind, message }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-[70] flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} role="status" className="bx-toast-in pointer-events-auto flex w-full items-center gap-2.5 rounded-md bg-toast-bg px-4 py-3 text-sm text-white shadow-modal">
            {t.kind === "success" ? <IconCheck size={16} /> : t.kind === "error" ? <IconX size={16} /> : <IconInfo size={16} />}
            <span className="flex-1">{t.message}</span>
            <button aria-label="Dismiss notification" className="opacity-70 hover:opacity-100" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
              <IconX size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
