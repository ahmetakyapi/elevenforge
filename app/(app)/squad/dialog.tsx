"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import s from "./squad.module.css";

/**
 * Kadro ekranının penceresi. <body>'ye taşınır: bir atadaki transform
 * `position: fixed`in referansını değiştirip pencereyi sayfanın içinde bir
 * yere düşürüyordu. Yerleşik <dialog> değil, çünkü bu pencereler işlemden
 * sonra açık kalır ve <dialog>un üst katmanı bildirimleri örter.
 */
export function Dialog({
  title,
  sub,
  lead,
  onClose,
  children,
}: {
  title: string;
  sub?: ReactNode;
  /** Başlığın solundaki tek görsel (forma). */
  lead?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    document.body.dataset.modalOpen = "true";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab" || !panel.current) return;
      const items = panel.current.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), select, input");
      const [first, last] = [items[0], items[items.length - 1]];
      if (!first) return;
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === panel.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      delete document.body.dataset.modalOpen;
      back?.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div className={s.scrim} onClick={onClose}>
      <div ref={panel} className={s.dialog} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <header className={s.dialogHead}>
          {lead}
          <div>
            <h2>{title}</h2>
            {sub && <p>{sub}</p>}
          </div>
          <button type="button" className={s.close} onClick={onClose} aria-label="Kapat">
            <X size={20} strokeWidth={1.7} aria-hidden />
          </button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  );
}
