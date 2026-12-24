"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import s from "./dialog.module.css";

/**
 * Pano pencereleri için tek kabuk. Yerel <dialog>: en üst katmanda açılır,
 * Escape ile kapanır, odağı içeride tutar ve kapanınca düğmeye geri verir.
 * Önceki üç elle yazılmış katman bunların hiçbirini yapmıyordu.
 */
export function Dialog({
  title,
  sub,
  onClose,
  onBack,
  locked = false,
  children,
}: {
  title: string;
  sub?: ReactNode;
  onClose: () => void;
  /** İki adımlı pencerede önceki adıma döner. */
  onBack?: () => void;
  /** İşlem sürerken kapanmasın. */
  locked?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Düz efektte pencere DOM'dan çıktıktan sonra kapanır, odak düğmeye dönmezdi.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!el.open) el.showModal();
    document.body.dataset.modalOpen = "true";
    return () => {
      delete document.body.dataset.modalOpen;
      el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={s.dialog}
      aria-label={title}
      data-no-reveal
      onCancel={(e) => {
        e.preventDefault();
        if (!locked) onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !locked) onClose();
      }}
    >
      <div className={s.body}>
        <header className={s.head}>
          {onBack && (
            <button type="button" className={s.close} onClick={onBack} disabled={locked} aria-label="Geri">
              <ArrowLeft size={20} strokeWidth={1.7} />
            </button>
          )}
          <div>
            <h2 className={s.title}>{title}</h2>
            {sub && <p className={s.sub}>{sub}</p>}
          </div>
          <button type="button" className={s.close} onClick={onClose} disabled={locked} aria-label="Kapat">
            <X size={18} strokeWidth={1.8} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
