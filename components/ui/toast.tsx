"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type Toast = {
  id: string;
  icon?: ReactNode;
  title?: string;
  body?: string;
  accent?: string;
  duration?: number;
};

type ToastInput = Omit<Toast, "id">;

type ToastContextValue = (t: ToastInput) => void;

const ToastCtx = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback<ToastContextValue>((t) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { id, ...t }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
    }, t.duration ?? 4000);
  }, []);

  // Açık bir <dialog> en üst katmandadır; bildirim arkasında kalmasın diye
  // yığın da popover olarak o katmana, her yeni bildirimde en üste çıkar.
  const stack = useRef<HTMLDivElement>(null);
  const newest = toasts.at(-1)?.id;
  useEffect(() => {
    const el = stack.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (newest) el.showPopover();
  }, [newest]);

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div ref={stack} popover="manual" data-toast-stack className="toast-stack" role="status">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="toast"
          >
            {t.icon && <span aria-hidden style={{ color: t.accent }}>{t.icon}</span>}
            <div>
              {t.title && <b>{t.title}</b>}
              {t.body && <p>{t.body}</p>}
            </div>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used within <ToastProvider>");
  return ctx;
};
