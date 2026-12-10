import { useEffect, useId, useRef } from "react";
import type { MouseEvent, ReactNode } from "react";

export interface SheetProps {
  open: boolean;
  onClose(): void;
  title: string;
  children: ReactNode;
}

/** Accessible modal built on a native <dialog>. Escape closes; focus is trapped by the
 *  browser while modal and restored to the opener on close. */
export function Sheet(p: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const openRef = useRef(p.open);
  const titleId = useId();
  openRef.current = p.open;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (p.open && !el.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (typeof el.showModal === "function") el.showModal();
      else el.setAttribute("open", "");
    } else if (!p.open && el.open) {
      if (typeof el.close === "function") el.close();
      else el.removeAttribute("open");
      const back = opener.current;
      opener.current = null;
      if (back && back.isConnected) back.focus();
    }
  }, [p.open]);

  // Escape (the dialog "cancel" then "close" events) reports back to the parent.
  const handleClose = () => {
    const back = opener.current;
    opener.current = null;
    if (back && back.isConnected) back.focus();
    if (openRef.current) p.onClose();
  };

  // A click on the backdrop lands on the dialog element itself.
  const handleClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) p.onClose();
  };

  return (
    <dialog
      ref={ref}
      className="sheet glass"
      aria-labelledby={titleId}
      onClose={handleClose}
      onClick={handleClick}
    >
      <div className="sheet__inner">
        <div className="sheet__head">
          <h2 id={titleId} className="sheet__title">
            {p.title}
          </h2>
          <button type="button" className="btn btn--ghost" onClick={p.onClose}>
            Close
          </button>
        </div>
        {p.children}
      </div>
    </dialog>
  );
}
