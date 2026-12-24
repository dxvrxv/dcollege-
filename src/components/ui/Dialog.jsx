'use client';
import { useEffect, useRef } from 'react';

export default function Dialog({ onClose, className, label, backdrop = false, locked = false, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={label}
      onCancel={event => {
        event.preventDefault();
        if (!locked) onClose?.();
      }}
      onClose={() => {
        if (locked) ref.current?.showModal();
        else onClose?.();
      }}
      onClick={event => {
        if (backdrop && !locked && event.target === ref.current) onClose?.();
      }}
    >
      {children}
    </dialog>
  );
}
